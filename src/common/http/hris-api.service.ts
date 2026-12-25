
import {
  Injectable,
  HttpException,
  Logger,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';

import axios, { AxiosRequestConfig, AxiosError } from 'axios';

// Trainee External Type
export enum TraineeExternalType {
  INTERNAL = 0,
  EXTERNAL = 1,
  OTHER = 2,
}

@Injectable()
export class HrisApiService {
  private readonly logger = new Logger(HrisApiService.name);

  private readonly baseUrl = process.env.HRIS_API_URL;
  private readonly apiKey = process.env.HRIS_API_KEY;

  async post<T = any>(
    endpoint: string,
    payload: Record<string, any>,
    traineeExternalType: TraineeExternalType = TraineeExternalType.OTHER,
    config?: AxiosRequestConfig,
  ): Promise<T> {

    // Validate environment configuration
    if (!this.baseUrl) {
      throw new InternalServerErrorException(
        'HRIS_API_URL is not configured',
      );
    }

    if (!this.apiKey) {
      this.logger.error('HRIS_API_KEY is missing');

      throw new InternalServerErrorException(
        'HRIS_API_KEY is not configured',
      );
    }

    const url = `${this.baseUrl.replace(/\/$/, '')}/${endpoint.replace(/^\//, '')}`;

    try {
      // Merge payload with TraineeExternalType
      const requestPayload = {
        ...payload,
        TraineeExternalType: traineeExternalType,
      };

      // Request headers
      const headers = {
        ...config?.headers,
        'X-HRIS-Api-Key': this.apiKey,
        'Content-Type': 'application/json',
      };

      this.logger.log(`Calling HRIS API: ${url}`);

      this.logger.debug(
        `HRIS request headers: ${Object.keys(headers).join(', ')}`,
      );

      this.logger.debug(
        `TraineeExternalType: ${traineeExternalType}`,
      );

      const response = await axios.post<T>(
        url,
        requestPayload,
        {
          ...config,
          headers,
          timeout: config?.timeout ?? 30000,
        },
      );

      this.logger.log(
        `HRIS API Success: ${endpoint} - Status: ${response.status}`,
      );

      return response.data;

    } catch (error) {
      const axiosError = error as AxiosError;

      this.logger.error(`HRIS API Error: ${endpoint}`);
      this.logger.error(`URL: ${url}`);
      this.logger.error(
        `Status: ${axiosError.response?.status ?? 'NO RESPONSE'}`,
      );
      this.logger.error(
        `Response: ${JSON.stringify(axiosError.response?.data)}`,
      );
      this.logger.error(`Error: ${axiosError.message}`);

      // HRIS returned an error response
      if (axiosError.response) {
        const responseData = axiosError.response.data;

        throw new HttpException(
          typeof responseData === 'string' ||
            (responseData !== null && typeof responseData === 'object')
            ? responseData
            : String(responseData ?? 'HRIS API Error'),
          axiosError.response.status,
        );
      }

      // Connection timeout / network error
      if (axiosError.request) {
        throw new ServiceUnavailableException(
          'Cannot connect to HRIS API',
        );
      }

      throw new InternalServerErrorException(
        axiosError.message,
      );
    }
  }
}

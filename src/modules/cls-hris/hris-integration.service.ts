import {
  Injectable,
  Logger,
  BadGatewayException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';

import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

import { GetStudentResultDto } from './dto/get-student-result.dto';

@Injectable()
export class HrisIntegrationService {
  private readonly logger = new Logger(
    HrisIntegrationService.name,
  );

  // Sử dụng ENV theo convention hiện tại của project
  private readonly baseUrl = process.env.DOMAIN_CLS_PROD;
  private readonly secretKey = process.env.CLOUDLMS_SECRET_KEY_PROD;

  constructor(
    private readonly httpService: HttpService,
  ) { }

  /**
   * Get student results from CloudLMS
   * Return data directly to HRIS
   * No Database operations
   */
  async getStudentResults(
    dto: GetStudentResultDto,
  ): Promise<any> {

    const params: Record<string, any> = {
      secretKey: this.secretKey,
      id: dto.id,
    };

    // Chỉ truyền startDate nếu có giá trị
    if (dto.startDate) {
      params.startDate = dto.startDate;
    }

    // Chỉ truyền endDate nếu có giá trị
    if (dto.endDate) {
      params.endDate = dto.endDate;
    }

    // 3. Build CLS API URL
    const url =
      `${this.baseUrl}/api/HRM/course/get-student-result`;

    try {
      // 4. Call CLS API
      this.logger.log(
        `Getting student results from CLS. ID: ${dto.id}, ` +
        `Date: ${dto.startDate} - ${dto.endDate}`,
      );


      console.log("================================")
      console.log(url)
      console.log("================================")
      const response = await firstValueFrom(
        this.httpService.get(url, {
          params
          // headers: {
          //   Accept: 'text/plain',
          // },
          // timeout: 30000,
          // responseType: 'text',
        }),
      );

      // 5. Get response data from CLS
      const rawData = response.data;

      // 6. Parse JSON if response is JSON string
      let result: any = rawData;

      if (typeof rawData === 'string') {
        try {
          result = JSON.parse(rawData);
        } catch {
          result = rawData;
        }
      }

      // 7. Log success
      this.logger.log(
        'Successfully retrieved student results from CLS',
      );

      // 8. Return data directly to HRIS
      return result;

    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof InternalServerErrorException
      ) {
        throw error;
      }

      const axiosError = error as AxiosError;

      this.logger.error(
        `Get student results failed: ${axiosError.message}`,
      );

      if (axiosError.response) {
        throw new BadGatewayException(
          'CloudLMS API returned an error',
        );
      }

      if (
        axiosError.code === 'ECONNABORTED' ||
        axiosError.code === 'ETIMEDOUT'
      ) {
        throw new BadGatewayException(
          'CloudLMS API request timeout',
        );
      }

      throw new BadGatewayException(
        'Unable to connect to CloudLMS',
      );
    }
  }
}
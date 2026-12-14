import {
  Injectable,
  Logger,
  BadGatewayException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';

import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

import { GetStudentResultDto } from './dto/get-student-result.dto';

@Injectable()
export class HrisIntegrationService {
  private readonly logger = new Logger(
    HrisIntegrationService.name,
  );

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  async getStudentResults(
    dto: GetStudentResultDto,
  ): Promise<any> {

    // Bước 1: Lấy cấu hình CLS
    const baseUrl = this.configService.get<string>(
      'CLS_API_URL',
    );

    const secretKey = this.configService.get<string>(
      'CLS_SECRET_KEY',
    );

    const timeout = Number(
      this.configService.get<string>(
        'CLS_API_TIMEOUT',
      ) || 30000,
    );

    // Bước 2: Kiểm tra cấu hình
    if (!baseUrl || !secretKey) {
      throw new InternalServerErrorException(
        'CLS configuration is missing',
      );
    }

    // Bước 3: Kiểm tra khoảng thời gian
    if (dto.startDate > dto.endDate) {
      throw new BadRequestException(
        'startDate must be less than or equal to endDate',
      );
    }

    // Bước 4: Khởi tạo URL CLS
    const url =
      `${baseUrl}/api/HRM/course/get-student-result`;

    try {
      // Bước 5: Gọi API CLS
      const response = await firstValueFrom(
        this.httpService.get(url, {
          params: {
            secretKey,
            id: dto.id,
            startDate: dto.startDate,
            endDate: dto.endDate,
          },
          headers: {
            Accept: 'text/plain',
          },
          timeout,
          responseType: 'text',
        }),
      );

      // Bước 6: Nhận dữ liệu CLS
      const rawData = response.data;

      // Bước 7: Parse JSON nếu CLS trả JSON dạng string
      let result: unknown = rawData;

      if (typeof rawData === 'string') {
        try {
          result = JSON.parse(rawData);
        } catch {
          // Không phải JSON thì giữ nguyên dữ liệu gốc
          result = rawData;
        }
      }

      // Bước 8: Ghi log thành công
      this.logger.log(
        `Get student results successfully. Course ID: ${dto.id}`,
      );

      // Bước 9: Trả trực tiếp dữ liệu về HRIS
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
        `CLS API error: ${axiosError.message}`,
      );

      // Bước 10: Xử lý lỗi từ CLS
      if (axiosError.response) {
        throw new BadGatewayException(
          'CLS API returned an error',
        );
      }

      if (
        axiosError.code === 'ECONNABORTED' ||
        axiosError.code === 'ETIMEDOUT'
      ) {
        throw new BadGatewayException(
          'CLS API request timeout',
        );
      }

      throw new BadGatewayException(
        'Unable to connect to CLS API',
      );
    }
  }
}
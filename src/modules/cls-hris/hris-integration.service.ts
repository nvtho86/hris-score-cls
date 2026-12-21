
import {
  Injectable,
  Logger,
  BadGatewayException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

import { GetStudentResultDto } from './dto/get-student-result.dto';
import * as dotenv from 'dotenv';

@Injectable()
export class HrisIntegrationService {
  private readonly logger = new Logger(
    HrisIntegrationService.name,
  );

  // ENV theo convention hiện tại của project
  private readonly baseUrl = process.env.DOMAIN_CLS_PROD;
  private readonly secretKey = process.env.CLOUDLMS_SECRET_KEY_PROD;

  constructor(
    private readonly httpService: HttpService,
  ) {}

  /**
   * Get student results from CloudLMS by Course Code
   *
   * STEP 1: Get course list by Code
   * STEP 2: Find Course ID
   * STEP 3: Get student results by ID
   *
   * Return data directly to HRIS
   * No Database operations
   */
  async getStudentResults(
    dto: GetStudentResultDto,
  ): Promise<any> {
    if (!dto.code || !dto.code.trim()) {
      throw new BadRequestException(
        'Course code is required',
      );
    }

    if (!this.baseUrl || !this.secretKey) {
      this.logger.error(
        'CloudLMS configuration is missing',
      );

      throw new BadGatewayException(
        'CloudLMS configuration is missing',
      );
    }

    const courseCode = dto.code.trim();

    try {
      // =========================================
      // STEP 1: GET COURSE LIST BY CODE
      // =========================================

      const courseListUrl =
        `${this.baseUrl}/api/HRM/course/get-list`;

      this.logger.log(
        `Searching CLS course by Code: ${courseCode}`,
      );

      const courseResponse = await firstValueFrom(
        this.httpService.get(courseListUrl, {
          params: {
            keyword: courseCode,
            secretKey: this.secretKey,
          },
          headers: {
            Accept: 'text/plain',
            "Content-Type": 'application/json',
          },
          timeout: 30000,
        }),
      );

      // Parse response
      const rawCourseData = courseResponse.data;

      let courseData: any = rawCourseData;

      if (typeof rawCourseData === 'string') {
        try {
          courseData = JSON.parse(rawCourseData);
        } catch {
          throw new BadGatewayException(
            'Invalid course list response from CloudLMS',
          );
        }
      }

      // Extract course list
      let courses: any[] = [];

      if (Array.isArray(courseData)) {
        courses = courseData;
      } else if (Array.isArray(courseData?.data)) {
        courses = courseData.data;
      } else if (Array.isArray(courseData?.result)) {
        courses = courseData.result;
      } else if (Array.isArray(courseData?.items)) {
        courses = courseData.items;
      } else if (Array.isArray(courseData?.Data)) {
        courses = courseData.Data;
      }

      if (!courses.length) {
        this.logger.warn(
          `No course found in CLS response. Code: ${courseCode}`,
        );

        throw new NotFoundException(
          `Course not found with code: ${courseCode}`,
        );
      }

      // =========================================
      // STEP 2: FIND COURSE ID BY CODE
      // =========================================

      const course = courses.find((item: any) => {
        const code = String(
          item.code ?? item.Code ?? '',
        ).trim();

        return (
          code.toUpperCase() === courseCode.toUpperCase()
        );
      });

      if (!course) {
        this.logger.warn(
          `Course Code does not match. Code: ${courseCode}`,
        );

        throw new NotFoundException(
          `Course not found with code: ${courseCode}`,
        );
      }

      const courseId = course.id ?? course.ID;

      if (
        courseId === undefined ||
        courseId === null ||
        courseId === ''
      ) {
        this.logger.error(
          `Course ID is missing. Code: ${courseCode}`,
        );

        throw new BadGatewayException(
          'Course ID is missing in CloudLMS response',
        );
      }

      this.logger.log(
        `Found CLS Course. Code: ${courseCode}, ID: ${courseId}`,
      );

      // =========================================
      // STEP 3: GET STUDENT RESULTS BY ID
      // =========================================

      const resultUrl =
        `${this.baseUrl}/api/HRM/course/get-student-result`;

      const params: Record<string, any> = {
        secretKey: this.secretKey,
        id: courseId,
      };

      // Optional startDate
      if (dto.startDate) {
        params.startDate = dto.startDate;
      }

      // Optional endDate
      if (dto.endDate) {
        params.endDate = dto.endDate;
      }

      this.logger.log(
        `Getting student results. Code: ${courseCode}, ` +
        `ID: ${courseId}, Date: ${dto.startDate || 'N/A'} - ${dto.endDate || 'N/A'}`,
      );

      const resultResponse = await firstValueFrom(
        this.httpService.get(resultUrl, {
          params,
          headers: {
            Accept: 'text/plain',
          },
          timeout: 30000,
        }),
      );

      // =========================================
      // STEP 4: PARSE RESULT
      // =========================================

      const rawResult = resultResponse.data;

      let result: any = rawResult;

      if (typeof rawResult === 'string') {
        try {
          result = JSON.parse(rawResult);
        } catch {
          result = rawResult;
        }
      }

      this.logger.log(
        `Successfully retrieved student results. Code: ${courseCode}, ID: ${courseId}`,
      );

      // Return data directly to HRIS
      return result;

    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException ||
        error instanceof BadGatewayException
      ) {
        throw error;
      }

      const axiosError = error as AxiosError;

      this.logger.error(
        `Get student results failed. Code: ${courseCode}. ` +
        `Error: ${axiosError.message}`,
      );

      if (
        axiosError.code === 'ECONNABORTED' ||
        axiosError.code === 'ETIMEDOUT'
      ) {
        throw new BadGatewayException(
          'CloudLMS API request timeout',
        );
      }

      if (axiosError.response) {
        this.logger.error(
          `CloudLMS response status: ${axiosError.response.status}`,
        );

        throw new BadGatewayException(
          'CloudLMS API returned an error',
        );
      }

      throw new BadGatewayException(
        'Unable to connect to CloudLMS',
      );
    }
  }
}

import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { LmsStudentService } from './add.student.service';

@Injectable()
export class LmsCourseService {
  private readonly logger = new Logger(LmsStudentService.name);
  private readonly baseUrl = process.env.DOMAIN_CLS_PROD;
  private readonly secretKey = process.env.CLOUDLMS_SECRET_KEY_PROD;
  constructor(
    private readonly lmsStudentService: LmsStudentService,
  ) { }

  /**
     * 1. Kiểm tra khóa học đã tồn tại trên CLS chưa.
     */
  async findCourseByCode(code: string): Promise<any | null> {
    try {
     
      // API này cần hỗ trợ tìm khóa học theo code.
      const response = await axios.get(
        `${this.baseUrl}/api/HRM/course/get-list`,
        {
          params: {
            keyword: code,
            secretKey: this.secretKey,
          },
          headers: {
            accept: 'text/plain',
          },
          timeout: 30000,
        },
      );

      const courses = response?.data || [];


      // Find course by code
      const course = courses.find(
        (item) =>
          item.code?.trim().toLowerCase() ===
          code.trim().toLowerCase(),
      );

      return course ?? null;

    } catch (error) {
      this.logger.error(
        `Check course failed: ${code}`,
        error.response?.data || error.message,
      );

      // Không được coi lỗi API là khóa học chưa tồn tại.
      throw error;
    }
  }

  /**
   * 2. Tạo khóa học trên CLS.
   */
  async createCourse(payload: any): Promise<any> {
    const clsPayload = {
      secretKey: this.secretKey,
      about: payload.about,
      code: payload.code,
      formOfStudy: payload.formOfStudy,
      name: payload.name,
      tag: payload.tag,
      thumbnail: payload.thumbnail,
      videoUrl: payload.videoUrl,
      credit: payload.credit,
      users: payload.users,
    };

    this.logger.log(
      `Creating course: ${payload.code}`,
    );

    const response = await axios.post(
      `${this.baseUrl}/api/HRM/v5/course/create`,
      clsPayload,
      {
        headers: {
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      },
    );

    return response.data;
  }


  async upsertCourse(payload: any) {
    try {

      const code = payload.code?.trim();

      if (!code) {
        throw new Error('Course code is required');
      }

      // Kiểm tra khóa học đã tồn tại chưa.
      const existingCourse = await this.findCourseByCode(code);

      if (existingCourse) {
        this.logger.warn(
          `Course already exists: ${code}. Skip creating.`,
        );

        return {
          success: true,
          action: 'SKIPPED',
          message: 'Course already exists',
          code,
          course: existingCourse,
        };
      }



      // Chưa tồn tại thì thực hiện tạo mới.
      const response = await this.createCourse({
        ...payload,
        code,
      });

      this.logger.log(`Course created successfully: ${code}`);


      console.log('✅ course Response:', response.data);

      // 2. Get CourseId from CLS response
      const courseId = response.data;
      console.log('✅ course courseId:', courseId);

      if (!courseId) {
        this.logger.warn(
          `Course created but cannot find courseId: ${payload.code}`,
        );

        return response.data;
      }
      // 3. Add users to Course
      const listEmail = payload.users || [];

      if (listEmail.length > 0) {
        const result = await this.lmsStudentService.addUsersToCourse(
          Number(courseId),
          listEmail,
        );

        this.logger.log(
          `✅ Add students to Course ${payload.courseId} | CourseId: ${courseId} | Result: ${result}`,
        );
      } else {
        this.logger.warn(
          `Course ${payload.code} has no students`,
        );
      }

      // 4. Return result
      return {
        ...response.data,
        courseId,
      };




    } catch (error) {
      console.error(
        '❌ LMS Error:',
        error.response?.data || error.message,
      );

      throw error;
    }
  }
}
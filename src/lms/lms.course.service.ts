import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { LmsStudentService } from './add.student.service';

@Injectable()
export class LmsCourseService {
  private readonly logger = new Logger(LmsStudentService.name);
  private readonly baseUrl = process.env.DOMAIN_CLS_TEST;
  private readonly secretKey = process.env.CLOUDLMS_SECRET_KEY;
  constructor(
    private readonly lmsStudentService: LmsStudentService,
  ) { }

  /**
     * 1. Kiểm tra khóa học đã tồn tại trên CLS chưa.
     */
  async findCourseByCode(code: string): Promise<any | null> {
    try {
      // TODO: Thay bằng API thực tế của CLS
      // API này cần hỗ trợ tìm khóa học theo code.
      const response = await axios.get(
        `${this.baseUrl}/api/HRM/course/get-list`,
        {
          params: {
            secretKey: this.secretKey,
            code,
          },
          timeout: 30000,
        },
      );

      const courses = response.data?.Result || [];

      return courses.find(
        (course: any) =>
          course.Code?.trim().toLowerCase() ===
          code.trim().toLowerCase(),
      ) || null;

    } catch (error) {
      this.logger.error(
        `Check course failed: ${code}`,
        error.response?.data || error.message,
      );

      // Không được coi lỗi API là khóa học chưa tồn tại.
      throw error;
    }
  }

  async upsertCourse(payload: any) {
    try {

      const clsPayload = {
        secretKey: process.env.CLOUDLMS_SECRET_KEY,
        about: payload.about,
        code: payload.code,
        formOfStudy: payload.formOfStudy,
        name: payload.name,
        tag: payload.tag,
        thumbnail: payload.thumbnail,
        // topicId: payload.topicId,
        videoUrl: payload.videoUrl,
        credit: payload.credit,
        users: payload.users
      };

      console.log(
        '➡️ Course Request:',
        JSON.stringify(clsPayload, null, 2),
      );

      // 1. Create Course on CLS
      const response = await axios.post(
        'https://eapiv4.cloudlms.top/api/HRM/v5/course/create',
        clsPayload,
        {
          headers: {
            'Content-Type': 'application/json',
          },
          timeout: 30000,
        },
      );

      console.log('✅ course Response:', response.data);

      // 2. Get CourseId from CLS response
      const courseId = response.data?.data;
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
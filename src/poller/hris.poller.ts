import { Injectable, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { KafkaProducer } from '../kafka/kafka.producer';
import { hrisDb } from '../database/hris.db';
import { v4 as uuid } from 'uuid';
import { HrisApiService ,TraineeExternalType} from '../common/http/hris-api.service';
// import { LmsTopicService } from '../common/http/lms.topic.service';
import axios from 'axios';
const payload = {
  TraineeExternalType
};

@Injectable()
export class HrisPoller implements OnModuleInit {
  async onModuleInit() {
    await hrisDb.connect();
  }

  constructor(
    private readonly producer: KafkaProducer,
    private readonly hrisApiService: HrisApiService,
    // private readonly lmsTopicService: LmsTopicService,
  ) { }


  // @Cron('*/30 * 18 * * *') // chạy 30s 1 lần
  // async poll() {
    // const result = await hrisDb.request().query(`
    //   SELECT * FROM employees_sync
    //   WHERE updated_at > DATEADD(second, -30, GETDATE()) 
    // `);

    // for (const emp of result.recordset) {
    //   await this.producer.emit('hris.employee.updated', {
    //     event_id: uuid(),
    //     event_type: 'EMPLOYEE_UPDATED',
    //     source: 'HRIS',
    //     tenant_id: 'tenant_01',
    //     occurred_at: new Date().toISOString(),
    //     payload: emp,
    //   });
    // }
  // }

  // @Cron('*/30 * 18 * * *') // chạy 30s 1 lần , @Cron('0 5 18 * * *') // chạy lúc 18h 1 lần mỗi ngày
  // async pollStaff() {
    // const result = await hrisDb.request().query(`
    //   SELECT * FROM Staff
    //   WHERE ModifiedDate > DATEADD(second, -30, GETDATE())
    // `);
    // // WHERE ModifiedDate >= DATEADD(day, -1, GETDATE()) chạy lúc 18h mỗi ngày

    // for (const emp of result.recordset) {
    //   await this.producer.emit('hris.staff.updated', {
    //     event_id: uuid(),
    //     event_type: 'STAFF_UPDATED',
    //     source: 'HRIS',
    //     tenant_id: 'tenant_02',
    //     occurred_at: new Date().toISOString(),
    //     payload: emp,
    //   });
    // }
  // }

  // @Cron('*/30 * * * * *') // chạy 30s 1 lần , 
  // @Cron('0 5 18 * * *') // chạy lúc 18h 1 lần mỗi ngày
  // async pollUserScore() {
  //   const result = await hrisDb.request().query(`
  //     SELECT * FROM Staff
  //     WHERE ModifiedDate > DATEADD(second, -30, GETDATE()) ;
  //   `);
  //   // WHERE ModifiedDate >= DATEADD(day, -1, GETDATE()) chạy lúc 18h mỗi ngày
  //   // AND EndDate IS NULL and EndDate >= '2025-01-01'
  //   const users = result.recordset;

  //   if (!users.length) {
  //     console.log('[HRIS] No users to sync');
  //     return;
  //   }

  //   await this.producer.emit('hris.user.updated', {
  //     event_id: uuid(),
  //     event_type: 'USER_UPDATED',
  //     source: 'HRIS',
  //     tenant_id: 'tenant_02',
  //     occurred_at: new Date().toISOString(),
  //     payload: users,
  //   });
  // }


 
  // @Cron('*/30 * * * * *') // chạy 30s 1 lần , 
  @Cron('0 5 18 * * *') // chạy lúc 18h 1 lần mỗi ngày
  async pollRouteCLS() {

    console.log('[HRIS] Start polling training routes...');

    // 1. Lấy danh sách Route từ HRIS
    const response = await this.hrisApiService.post(
      '/WebApi/api/Ext/GetListTraineeExternal',
      payload,
      TraineeExternalType.INTERNAL,
    );

    const data = response?.Result || [];

    if (!Array.isArray(data) || data.length === 0) {
      // this.logger.log('[HRIS] No route to sync');
      return;
    }

    // 2. Mapping dữ liệu HRIS
    const routes = data
      .filter((item: any) => item.SubjectCourseCode)
      .map((item: any) => ({
        Code: String(item.SubjectCourseCode).trim(),
        Name: item.SubjectCourseName || '',
        TopicName: '',
        StartDate: '',
        EndDate: '',
      }));

    // 3. Remove duplicate Code từ HRIS
    const uniqueRoutes = [
      ...new Map(
        routes.map((item) => [
          item.Code.toUpperCase(),
          item,
        ]),
      ).values(),
    ];

    // 4. Lấy danh sách Route hiện tại từ CLS
    const clsResponse = await axios.get(
      `${process.env.DOMAIN_CLS_PROD}/api/Hrm/training-route/list`,
      {
        params: {
          SecretKey: process.env.CLOUDLMS_SECRET_KEY_PROD,
        },
        timeout: 30000,
      },
    );

    // CLS response: data.pageLists[]
    const clsRoutes =
      clsResponse.data?.data?.pageLists ||
      clsResponse.data?.pageLists;

    // Không cho phép tiếp tục nếu API CLS trả dữ liệu không hợp lệ
    if (!Array.isArray(clsRoutes)) {
      throw new Error(
        'Invalid CLS training-route/list response',
      );
    }

    // 5. Tạo Set Code đã tồn tại trên CLS
    const existingCodes = new Set(
      clsRoutes
        .filter((item: any) => item.code)
        .map((item: any) =>
          String(item.code).trim().toUpperCase(),
        ),
    );

    // 6. Chỉ lấy Route chưa tồn tại trên CLS
    const newRoutes = uniqueRoutes.filter(
      (item) =>
        !existingCodes.has(item.Code.toUpperCase()),
    );

    // 7. Log kết quả kiểm tra
    // this.logger.log(
    //   `[ROUTE] HRIS: ${uniqueRoutes.length} | ` +
    //   `CLS existing: ${existingCodes.size} | ` +
    //   `New: ${newRoutes.length}`,
    // );

    // 8. Không có dữ liệu mới thì bỏ qua
    if (newRoutes.length === 0) {
      // this.logger.log(
      //   '[ROUTE] All routes already exist in CLS. Skip sync.',
      // );
      return;
    }

    // 9. Publish Kafka chỉ những Route chưa tồn tại
    await this.producer.emit('hris.route.updated', {
      event_id: uuid(),
      event_type: 'ROUTE_UPDATED',
      source: 'HRIS',
      tenant_id: 'tenant_02',
      occurred_at: new Date().toISOString(),
      payload: newRoutes,
    });
  }

  // Sync data user HRIS->CLS
  // @Cron('*/30 * * * * *')
  @Cron('0 5 18 * * *') // chạy lúc 18h 1 lần mỗi ngày
  async pollUserCLS() {
    const typeId = 2; // Thay bằng TypeId thực tế trên CLS

    // 1. Call API HRIS
    const response = await this.hrisApiService.post(
       '/WebApi/api/Ext/GetListTraineeExternal',
        payload,
        TraineeExternalType.INTERNAL,
    );

    // 2. Lấy danh sách dữ liệu HRIS
    const users = response?.Result || [];

    if (!users.length) {
      console.log('[HRIS] No users to sync');
      return;
    }

    // await this.producer.emit('hris.user.updated', {
    //   event_id: uuid(),
    //   event_type: 'USER_UPDATED',
    //   source: 'HRIS',
    //   tenant_id: 'tenant_02',
    //   occurred_at: new Date().toISOString(),
    //   payload: users,
    // });
  }

  // @Cron('0 5 18 * * *') // chạy lúc 18h 1 lần mỗi ngày
  @Cron('*/30 * * * * *') // chạy 30s 1 lần , 
  async pollCourse() {

    // 1. Call API HRIS
    const response = await this.hrisApiService.post(
      '/WebApi/api/Ext/GetListTraineeExternal',
      payload,
      TraineeExternalType.INTERNAL,
    );

    // 2. Lấy danh sách dữ liệu HRIS
    const data = response?.Result || [];

    if (!Array.isArray(data) || data.length === 0) {
      // this.logger.warn('[SYNC] HRIS không có dữ liệu');
      return;
    }

    // 3. Group dữ liệu theo ClassCode
    const courseMap = new Map<string, any>();

    data.forEach((item: any) => {
      const classCode = item.ClassCode?.trim();

      if (!classCode) return;

      const normalizedCode = classCode.toLowerCase();

      // 4. Khởi tạo khóa học nếu chưa tồn tại
      if (!courseMap.has(normalizedCode)) {
        courseMap.set(normalizedCode, {
          about: item.ClassName || item.About || '',
          code: classCode,
          formOfStudy: Number(item.TrainFormType) || 0,
          name: item.ClassName || '',
          tag: item.Tag || '',
          thumbnail: item.Thumbnail || '',
          videoUrl: item.VideoUrl || '',
          credit: item.Credit ?? 0,
          users: [],
        });
      }

      // 5. Gom danh sách học viên theo khóa học
      const course = courseMap.get(normalizedCode);

      if (item.Email) {
        const email = item.Email.trim().toLowerCase();

        // Tránh thêm trùng Email
        if (email && !course.users.includes(email)) {
          course.users.push(email);
        }
      }
    });

    // 6. Convert Map thành Array
    const uniqueCourses = Array.from(courseMap.values());

    // 7. Emit Kafka Event
    if (uniqueCourses.length > 0) {
      await this.producer.emit('hris.course.updated', {
        event_id: uuid(),
        event_type: 'COURSE_UPDATED',
        source: 'HRIS',
        tenant_id: 'tenant_02',
        occurred_at: new Date().toISOString(),
        payload: uniqueCourses,
      });
    }
  }

  

  // @Cron('*/30 * * * * *')
  // async poll() {
  //   const rows = await db.find({
  //     sync_status: 'PENDING',
  //   });

  //   for (const row of rows) {
  //     await kafka.emit('hris.employee.updated', buildEvent(row));

  //     await db.markSynced(row.id);
  //   }
  // }

}

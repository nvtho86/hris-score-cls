import { Injectable, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { KafkaProducer } from '../kafka/kafka.producer';
import { hrisDb } from '../database/hris.db';
import { v4 as uuid } from 'uuid';
import { HrisApiService ,TraineeExternalType} from '../common/http/hris-api.service';
import { LmsTopicService } from '../common/http/lms.topic.service';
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
    private readonly lmsTopicService: LmsTopicService,
  ) { }


  @Cron('*/30 * 18 * * *') // chạy 30s 1 lần
  async poll() {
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
  }

  @Cron('*/30 * 18 * * *') // chạy 30s 1 lần , @Cron('0 5 18 * * *') // chạy lúc 18h 1 lần mỗi ngày
  async pollStaff() {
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
  }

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

  // Sync data user HRIS->CLS
  @Cron('*/30 * * * * *')
  // @Cron('0 5 18 * * *') // chạy lúc 18h 1 lần mỗi ngày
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

    await this.producer.emit('hris.user.updated', {
      event_id: uuid(),
      event_type: 'USER_UPDATED',
      source: 'HRIS',
      tenant_id: 'tenant_02',
      occurred_at: new Date().toISOString(),
      payload: users,
    });
  }

  // @Cron('*/60 * * * * *') // chạy 30s 1 lần , 
  @Cron('0 5 18 * * *') // chạy lúc 18h 1 lần mỗi ngày
  async pollCourse() {


    const typeId = 2; // Thay bằng TypeId thực tế trên CLS

    // 1. Call API HRIS
    const response = await this.hrisApiService.post(
      '/WebApi/api/Ext/GetListTraineeExternal',
      payload,
        TraineeExternalType.INTERNAL,
    );

    // 2. Lấy danh sách dữ liệu HRIS
    const data = response?.Result || [];

    // 3. Lấy danh sách Topic từ CLS
    const topicResponse = await this.lmsTopicService.getCommonTopic(
      typeId,
      'name_asc',
    );

    // 4. Tạo Map Topic theo tên
    const topics = topicResponse?.Result || [];

    console.log('===============topics===============')
    console.log(topicResponse)
    console.log('===============topics===============')
    const normalizeName = (value: string): string =>
      (value || '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase();

    const topicMap = new Map<string, number>();

    topics.forEach((topic: any) => {
      const name = normalizeName(topic.Name);

      if (name && topic.Id != null) {
        topicMap.set(name, Number(topic.Id));
      }
    });
    

    // 5. Mapping và grouping dữ liệu theo ClassCode
    const courseMap = new Map<string, any>();

    data.forEach((item: any) => {
      const classCode = item.ClassCode?.trim();

      if (!classCode) return;

      // Đối chiếu SubjectModuleName HRIS với Topic CLS
      const subjectModuleName = normalizeName(item.SubjectModuleName);

      const matchedTopicId = topicMap.get(subjectModuleName);

     

      // Khởi tạo khóa học nếu chưa tồn tại
      if (!courseMap.has(classCode)) {
        courseMap.set(classCode, {
          about: item.ClassName || item.About || '',
          code: classCode,
          formOfStudy: Number(item.TrainFormType) || 0,
          name: item.ClassName || '',
          tag: item.Tag || '',
          thumbnail: item.Thumbnail || '',

          // Ưu tiên TopicId tìm được từ CLS
          // topicId: matchedTopicId ?? item.TopicId ?? 0,

          videoUrl: item.VideoUrl || '',
          credit: item.Credit ?? 0,
          users: [],
        });
      }

      // 6. Gom danh sách học viên theo khóa học
      const course = courseMap.get(classCode);

      if (item.Email) {
        const email = item.Email.trim().toLowerCase();

        // Tránh thêm trùng email trong cùng khóa học
        if (!course.users.includes(email)) {
          course.users.push(email);
        }
      }
    });

    // 7. Convert Map thành Array
    const uniqueCourses = Array.from(courseMap.values());

    // 8. Emit Kafka Event
    await this.producer.emit('hris.course.updated', {
      event_id: uuid(),
      event_type: 'COURSE_UPDATED',
      source: 'HRIS',
      tenant_id: 'tenant_02',
      occurred_at: new Date().toISOString(),
      payload: uniqueCourses,
    });

  }

  // @Cron('*/30 * * * * *') // chạy 30s 1 lần , 
  @Cron('0 5 18 * * *') // chạy lúc 18h 1 lần mỗi ngày

  async pollRouteCLS() {

    // 1. Call API HRIS
    const response = await this.hrisApiService.post(
      '/DataApi/api/Ext/GetListTraineeExternal',
      payload,
      TraineeExternalType.INTERNAL,
    );


    const data = response.data.Result || [];

    // 2. Mapping data
    const routes = data.map((item: any) => ({
      Code: item.SubjectCourseCode,
      Name: item.SubjectCourseName,
      TopicName: '',
      StartDate: '',
      EndDate: '',
    }));


    // 3. Remove duplicate routes by ClassCode
    const uniqueRoutes = [
      ...new Map(routes.map(item => [item.Code, item])).values(),
    ];

    // const routes = [{
    //   Code: 'LT_03',
    //   Name: 'Sống tốt mỗi ngày cũng tôi',
    //   TopicName: '',
    //   StartDate: '2021-08-31 12:00:00.0000000',
    //   EndDate: '2027-08-31 12:00:00.0000000',
    // }]

    if (!uniqueRoutes.length) {
      console.log('[HRIS] No users to sync');
      return;
    }

    await this.producer.emit('hris.route.updated', {
      event_id: uuid(),
      event_type: 'ROUTE_UPDATED',
      source: 'HRIS',
      tenant_id: 'tenant_02',
      occurred_at: new Date().toISOString(),
      payload: uniqueRoutes,
    });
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

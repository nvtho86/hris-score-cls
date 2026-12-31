import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class ClsApiService {
  constructor(
    private readonly httpService: HttpService,
  ) {}

  async getTrainingResult() {
    const response = await firstValueFrom(
      this.httpService.get(
        process.env.DOMAIN_HRIS_CLS+'/api/HRM/course/get-list?secretKey='+process.env.HRIS_CLS_SECRET_KEY,
      ),
    );

    return response.data;
  }

  async getTrainingStudentResult() {
    const response = await firstValueFrom(
      this.httpService.get(
        process.env.DOMAIN_HRIS_CLS+'/api/HRM/course/get-student-result?id=65536&secretKey='+process.env.HRIS_CLS_SECRET_KEY,
      ),
    );

    return response.data;
  }
}
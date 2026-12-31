import axios from 'axios';
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class LmsCouresListService {
  private readonly logger = new Logger(LmsCouresListService.name);

  private readonly baseUrl = process.env.DOMAIN_HRIS_CLS;
  private readonly secretKey = process.env.HRIS_CLS_SECRET_KEY;

  /**
   * Get Common Course by TypeId
   *
   */
  async getCommonCourseList(
  ): Promise<any> {
    try {
      const response = await axios.get(
        `${this.baseUrl}/api/HRM/course/get-list`,
        {
          params: {
            secretKey: this.secretKey,
            
          },
          headers: {
            Accept: 'text/plain',
          },
          timeout: 30000,
        },
      );

     
    
      return response.data;

    } catch (error) {
      this.logger.error(
        `Get Common Course failed`,
        error.response?.data || error.message,
      );

      throw error;
    }
  }
}
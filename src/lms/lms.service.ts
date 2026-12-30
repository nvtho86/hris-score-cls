import { Injectable } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class LmsService {
  private readonly baseUrl = process.env.DOMAIN_CLS_PROD;
  private readonly secretKey = process.env.CLOUDLMS_SECRET_KEY_PROD;


  private getFirstName(fullName: string): string {
    if (!fullName) return '';
    const arr = fullName.trim().split(/\s+/);
    return arr[arr.length - 1];
  }

  private getLastName(fullName: string): string {
    if (!fullName) return '';
    const arr = fullName.trim().split(/\s+/);
    arr.pop();
    return arr.join(' ');
  }
  private getUsernameFromEmail(email: string): string {
    if (!email) return '';
    const atIndex = email.indexOf('@');
    return atIndex > -1
      ? email.substring(0, atIndex)
      : email;
  }
  private buildOrg(payload: any) {
    const branch = payload.Branch?.trim().toUpperCase();
    const department = payload.Department?.trim().toUpperCase();
    const team = payload.Team?.trim().toUpperCase();

    const orgCode = [branch, department, team]
      .filter((x): x is string => !!x)
      .join('_');

    const parentOrgCode = team
      ? [branch, department]
        .filter((x): x is string => !!x)
        .join('_')
      : branch;

    return {
      orgName: team || department,
      titleName: payload.JobTitle || '',
      orgCode,
      parentOrgCode,
    };
  }

  /**
     * 1. Kiểm tra employee đã tồn tại trên CLS chưa.
     */
   async findEmployeeByEmail(email: string): Promise<any | null> {
    try {
     
      // API này cần hỗ trợ tìm khóa học theo code.
      const response = await axios.get(
        `${this.baseUrl}/api/hrm/user/get-list-information`,
        {
          params: {
            keyword: email,
            secretKey: this.secretKey,
          },
          headers: {
            accept: 'text/plain',
          },
          timeout: 30000,
        },
      );

      const Employees = response?.data?.data?.pageLists || [];

      // Find Employee by email
      const Employee = Employees.find(
        (item) =>
          item.email?.trim().toLowerCase() ===
          email.trim().toLowerCase(),
      );
      return Employee ?? null;

    } catch (error) {
      console.log(error)

      // Không được coi lỗi API là khóa học chưa tồn tại.
      throw error;
    }
  }
 
  async upsertUser(payload: any) {
    try {
     
      const org = this.buildOrg(payload);
      const clsPayload = {
        // secretKey: '4ad8g95ba4b98ac37a1c71a74sa9a67a', // moi truong prod 
        SecretKey: this.secretKey, //'6ec8g95hs4b98ac54a1c71a74sa9e45d', // moi truong test 
        datas: [
          {
            email: payload.Email,
            firstName: payload.FirstName,
            lastName:payload.LastName,
            code: payload.EmployeeCode,
            userName: payload.UserName,
            gender: payload.Gender=="Nam"? true: false,
            phoneNumber: payload.Phone || '',
            userType: 'Học viên',
            isAssignEmployee: true,
            isAssignTraining: true,
            orgs: [
              {
                orgName: payload.Department == 'BOD' ? 'BOD' : org.orgCode,
                parentOrgName: payload.Department == 'BOD' ? 'BOD' : org.parentOrgCode,
                titleName: org.titleName,
              },
            ],
            groups: ['ONBOARDING'], // Onboarding
            statusId: payload.EmployeeExternalStatus=="Nghỉ việc"?5:2, // 1: Đang chờ duyệt, 2 Hoạt động, 3 Không hoạt động, 4 Đã xóa, 5 Đã nghỉ
            // createdDate: new Date().toISOString(),
          },
        ],
      };

      console.log(
        '➡️ User LMS Request:',
        JSON.stringify(clsPayload, null, 2),
      );
      // Kiểm tra Employee đã tồn tại chưa.
      const existingEmployee = await this.findEmployeeByEmail(payload.Email);
    
      // Case 1: Chưa tồn tại -> Thêm mới
      // Case 2: Đã tồn tại, HRIS báo nghỉ việc, CLS vẫn đang hoạt động -> Update
      if (
        !existingEmployee ||
        (
          payload.EmployeeExternalStatus === 'Nghỉ việc' &&
          existingEmployee.statusId === 2
        )
      ) {
        const response = await axios.post(
          `${this.baseUrl}/api/HRM/user/add-list`,
          clsPayload,
        );
      
        console.log('✅ LMS Response:', response.data);
      
        return response.data;
      }
      
    } catch (error) {
      console.error(
        '❌ LMS Error:',
        error.response?.data || error.message,
      );

      throw error;
    }
  }
}
import { Injectable } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class LmsService {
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
 
  async upsertUser(payload: any) {
    try {
     
      const org = this.buildOrg(payload);
      const clsPayload = {
        // secretKey: '4ad8g95ba4b98ac37a1c71a74sa9a67a', // moi truong prod 
        SecretKey: '6ec8g95hs4b98ac54a1c71a74sa9e45d', // moi truong test 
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
            isAssignCourse: true,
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

      const response = await axios.post(
        'https://eapiv4.cloudlms.top/api/HRM/user/add-list',
        clsPayload,
      );

      console.log('✅ LMS Response:', response.data);

      return response.data;
    } catch (error) {
      console.error(
        '❌ LMS Error:',
        error.response?.data || error.message,
      );

      throw error;
    }
  }
}
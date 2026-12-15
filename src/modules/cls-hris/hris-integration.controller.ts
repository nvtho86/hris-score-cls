import {
  Controller,
  Get,
  Query,
} from '@nestjs/common';

import { HrisIntegrationService } from './hris-integration.service';
import { GetStudentResultDto } from './dto/get-student-result.dto';

@Controller('cls-hris')
export class HrisIntegrationController {

  constructor(
    private readonly hrisIntegrationService: HrisIntegrationService,
  ) {}

  @Get('student-results')
  async getStudentResults(
    @Query() dto: GetStudentResultDto,
  ) {
    return this.hrisIntegrationService.getStudentResults(dto);
  }
}

import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';

import { HrisIntegrationController } from './hris-integration.controller';
import { HrisIntegrationService } from './hris-integration.service';

@Module({
  imports: [
    HttpModule,
  ],
  controllers: [
    HrisIntegrationController,
  ],
  providers: [
    HrisIntegrationService,
  ],
  exports: [
    HrisIntegrationService,
  ],
})
export class HrisIntegrationModule {}
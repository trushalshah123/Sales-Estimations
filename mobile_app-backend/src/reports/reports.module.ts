import { Module } from '@nestjs/common';
import { AdditionalWorkController } from './additional-work.controller.js';
import { AdditionalWorkService } from './additional-work.service.js';
import { ReportPdfService } from './report-pdf.service.js';
import { DefectsController, MaterialRequestsController } from './requests.controller.js';
import { DefectsService, MaterialRequestsService } from './requests.service.js';
import { QualityController } from './quality.controller.js';
import { QualityService } from './quality.service.js';
import { ReportsAccess } from './reports.shared.js';
import { WorkReportsController } from './work-reports.controller.js';
import { WorkReportsService } from './work-reports.service.js';

/** M3: work reports, material requests, defects, additional work, quality control. */
@Module({
  controllers: [WorkReportsController, MaterialRequestsController, DefectsController, AdditionalWorkController, QualityController],
  providers: [
    ReportsAccess,
    ReportPdfService,
    WorkReportsService,
    MaterialRequestsService,
    DefectsService,
    AdditionalWorkService,
    QualityService,
  ],
})
export class ReportsModule {}

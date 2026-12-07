import { Module } from '@nestjs/common';
import { AbsencesController } from './absences.controller.js';
import { AbsencesService } from './absences.service.js';
import { CorrectionsService } from './corrections.service.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import { SheetService } from './sheet.service.js';
import { TimeController } from './time.controller.js';
import { TimeService } from './time.service.js';

@Module({
  controllers: [TimeController, AbsencesController, DashboardController],
  providers: [TimeService, CorrectionsService, SheetService, AbsencesService, DashboardService],
})
export class TimeModule {}

import { Controller, Get, Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { CommsModule } from './comms/comms.module.js';
import { Public } from './core/auth.js';
import { CoreModule } from './core/core.module.js';
import { FieldOpsModule } from './field-ops/field-ops.module.js';
import { FilesModule } from './files/files.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { TimeModule } from './time/time.module.js';

@Controller()
class HealthController {
  @Public()
  @Get('health')
  health() {
    return { ok: true, serverTime: new Date().toISOString() };
  }
}

@Module({
  imports: [CoreModule, AuthModule, FilesModule, FieldOpsModule, TimeModule, ReportsModule, CommsModule],
  controllers: [HealthController],
})
export class AppModule {}

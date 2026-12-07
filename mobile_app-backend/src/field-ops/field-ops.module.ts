import { Module } from '@nestjs/common';
import { ChecklistsController } from './checklists.controller.js';
import { ChecklistsService } from './checklists.service.js';
import { JobsController } from './jobs.controller.js';
import { JobsService } from './jobs.service.js';
import { ProjectsController } from './projects.controller.js';
import { ProjectsService } from './projects.service.js';
import { ResourcesController } from './resources.controller.js';
import { ResourcesService } from './resources.service.js';

/** M1 Field operations: jobs, projects, loading checklists, tasks, materials, equipment, planning. */
@Module({
  controllers: [JobsController, ProjectsController, ChecklistsController, ResourcesController],
  providers: [JobsService, ProjectsService, ChecklistsService, ResourcesService],
  exports: [ChecklistsService],
})
export class FieldOpsModule {}

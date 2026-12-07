import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import type { z } from 'zod';
import { BACKOFFICE_ROLES, CurrentUser, Roles, type AuthUser } from '../core/auth.js';
import { equipmentPatchSchema, ResourcesService, taskPatchSchema } from './resources.service.js';

@Controller()
export class ResourcesController {
  constructor(private readonly resources: ResourcesService) {}

  @Roles(...BACKOFFICE_ROLES)
  @Get('tasks')
  tasks(@Query('status') status?: string, @Query('type') type?: string) {
    return this.resources.listTasks(status, type);
  }

  @Roles(...BACKOFFICE_ROLES)
  @Patch('tasks/:id')
  updateTask(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: taskPatchSchema }) body: z.infer<typeof taskPatchSchema>) {
    return this.resources.updateTask(user, id, body.status);
  }

  @Get('materials')
  materials() {
    return this.resources.materials();
  }

  @Get('equipment')
  equipment() {
    return this.resources.equipment();
  }

  @Roles('OPERATIONAL_MANAGER')
  @Patch('equipment/:id')
  updateEquipment(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: equipmentPatchSchema }) body: z.infer<typeof equipmentPatchSchema>) {
    return this.resources.updateEquipment(user, id, body.status);
  }

  @Roles(...BACKOFFICE_ROLES)
  @Get('planning/upcoming')
  upcoming() {
    return this.resources.upcoming();
  }
}

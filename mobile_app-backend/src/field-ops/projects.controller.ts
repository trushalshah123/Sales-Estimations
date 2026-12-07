import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { BACKOFFICE_ROLES, CurrentUser, Roles, type AuthUser } from '../core/auth.js';
import {
  checklistItemPatchSchema,
  checklistItemSchema,
  equipmentNeedSchema,
  materialNeedSchema,
  ProjectsService,
} from './projects.service.js';

@Controller()
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get('projects')
  list(@CurrentUser() user: AuthUser, @Query('status') status?: string) {
    return this.projects.list(user, status);
  }

  @Get('projects/:id')
  detail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projects.detail(user, id);
  }

  @Roles(...BACKOFFICE_ROLES)
  @Get('projects/:id/checklist-items')
  listItems(@Param('id') id: string) {
    return this.projects.listChecklistItems(id);
  }

  @Roles('OPERATIONAL_MANAGER')
  @Post('projects/:id/checklist-items')
  createItem(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: checklistItemSchema }) body: z.infer<typeof checklistItemSchema>) {
    return this.projects.createChecklistItem(user, id, body);
  }

  @Roles('OPERATIONAL_MANAGER')
  @Patch('checklist-items/:id')
  updateItem(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: checklistItemPatchSchema }) body: z.infer<typeof checklistItemPatchSchema>) {
    return this.projects.updateChecklistItem(user, id, body);
  }

  @Roles('OPERATIONAL_MANAGER')
  @Delete('checklist-items/:id')
  deleteItem(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projects.deleteChecklistItem(user, id);
  }

  @Roles('OPERATIONAL_MANAGER')
  @Post('projects/:id/material-needs')
  addMaterialNeed(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: materialNeedSchema }) body: z.infer<typeof materialNeedSchema>) {
    return this.projects.addMaterialNeed(user, id, body);
  }

  @Roles('OPERATIONAL_MANAGER')
  @Delete('material-needs/:id')
  removeMaterialNeed(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projects.removeMaterialNeed(user, id);
  }

  @Roles('OPERATIONAL_MANAGER')
  @Post('projects/:id/equipment-needs')
  addEquipmentNeed(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: equipmentNeedSchema }) body: z.infer<typeof equipmentNeedSchema>) {
    return this.projects.addEquipmentNeed(user, id, body);
  }

  @Roles('OPERATIONAL_MANAGER')
  @Delete('equipment-needs/:id')
  removeEquipmentNeed(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projects.removeEquipmentNeed(user, id);
  }
}

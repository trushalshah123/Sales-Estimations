import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { BACKOFFICE_ROLES, CurrentUser, FIELD_ROLES, Roles, type AuthUser } from '../core/auth.js';
import {
  DefectsService,
  MaterialRequestsService,
  createDefectSchema,
  createMaterialRequestSchema,
  defectQuerySchema,
  materialQuerySchema,
  patchDefectSchema,
  patchMaterialRequestSchema,
} from './requests.service.js';

@Controller('material-requests')
export class MaterialRequestsController {
  constructor(private readonly service: MaterialRequestsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: materialQuerySchema }) q: z.infer<typeof materialQuerySchema>) {
    return this.service.list(user, q);
  }

  @Roles(...FIELD_ROLES)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createMaterialRequestSchema }) body: z.infer<typeof createMaterialRequestSchema>) {
    return this.service.create(user, body);
  }

  @Roles('OFFICE_STAFF', 'OPERATIONAL_MANAGER')
  @Patch(':id')
  patch(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: patchMaterialRequestSchema }) body: z.infer<typeof patchMaterialRequestSchema>) {
    return this.service.setStatus(id, user, body.status);
  }
}

@Controller('defects')
export class DefectsController {
  constructor(private readonly service: DefectsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: defectQuerySchema }) q: z.infer<typeof defectQuerySchema>) {
    return this.service.list(user, q);
  }

  @Roles(...FIELD_ROLES)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createDefectSchema }) body: z.infer<typeof createDefectSchema>) {
    return this.service.create(user, body);
  }

  @Roles(...BACKOFFICE_ROLES)
  @Patch(':id')
  patch(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body({ schema: patchDefectSchema }) body: z.infer<typeof patchDefectSchema>) {
    return this.service.setStatus(id, user, body.status);
  }
}

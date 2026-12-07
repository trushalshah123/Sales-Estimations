import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { z } from 'zod';
import { CurrentUser, FIELD_ROLES, Roles, type AuthUser } from '../core/auth.js';
import { AssistantService, askSchema, transcribeSchema } from './assistant.service.js';

@Roles(...FIELD_ROLES)
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Post('ask')
  ask(@CurrentUser() user: AuthUser, @Body({ schema: askSchema }) body: z.infer<typeof askSchema>) {
    return this.assistant.ask(user, body);
  }

  @Post('transcribe')
  transcribe(@CurrentUser() user: AuthUser, @Body({ schema: transcribeSchema }) body: z.infer<typeof transcribeSchema>) {
    return this.assistant.transcribe(user, body.hint);
  }

  @Post('actions/:id/confirm')
  confirm(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.assistant.confirm(user, id);
  }

  @Post('actions/:id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.assistant.cancel(user, id);
  }

  @Get('history')
  history(@CurrentUser() user: AuthUser) {
    return this.assistant.history(user);
  }
}

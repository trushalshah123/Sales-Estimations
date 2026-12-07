import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { z } from 'zod';
import { BACKOFFICE_ROLES, CurrentUser, Roles, type AuthUser } from '../core/auth.js';
import { MessagesService, createThreadSchema, postMessageSchema, translateSchema } from './messages.service.js';

@Controller()
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get('threads')
  threads(@CurrentUser() user: AuthUser) {
    return this.messages.listThreads(user);
  }

  @Get('threads/:id/messages')
  list(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.messages.listMessages(user, id);
  }

  @Roles(...BACKOFFICE_ROLES, 'TEAM_LEADER')
  @Post('threads')
  create(@CurrentUser() user: AuthUser, @Body({ schema: createThreadSchema }) body: z.infer<typeof createThreadSchema>) {
    return this.messages.createThread(user, body);
  }

  @Post('threads/:id/messages')
  post(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: postMessageSchema }) body: z.infer<typeof postMessageSchema>) {
    return this.messages.post(user, id, body);
  }

  @Post('messages/:id/translate')
  translate(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body({ schema: translateSchema }) body: z.infer<typeof translateSchema>) {
    return this.messages.translate(user, id, body.target);
  }

  @Get('notifications')
  notifications(@CurrentUser() user: AuthUser) {
    return this.messages.notifications(user);
  }

  @Get('notifications/unread-count')
  unread(@CurrentUser() user: AuthUser) {
    return this.messages.unreadCount(user);
  }

  @Post('notifications/read-all')
  readAll(@CurrentUser() user: AuthUser) {
    return this.messages.markAllRead(user);
  }

  @Post('notifications/:id/read')
  read(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.messages.markRead(user, id);
  }
}

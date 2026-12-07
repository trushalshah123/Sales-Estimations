import { Global, Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthGuard } from './auth.js';
import {
  AI_PROVIDER,
  ERP_GATEWAY,
  MockAiProvider,
  MockErpGateway,
  MockPushProvider,
  MockSpeechToText,
  MockTranslator,
  PUSH_PROVIDER,
  SPEECH_TO_TEXT,
  TRANSLATOR,
} from './integrations/index.js';
import { PrismaService } from './prisma.service.js';
import { AuditService, DemoClock, HoursService, Notifier, NumberService } from './services.js';
import { DecimalInterceptor } from './util.js';

/**
 * Infrastructure shared by every feature module. Integration tokens are bound to mocks in the POC;
 * swap `useClass` for the real GrünERP / OpenAI / push providers in production.
 */
@Global()
@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET ?? 'local-dev-secret-mobile-app-poc',
      signOptions: { expiresIn: '7d' },
    }),
  ],
  providers: [
    PrismaService,
    AuditService,
    Notifier,
    NumberService,
    HoursService,
    DemoClock,
    { provide: ERP_GATEWAY, useClass: MockErpGateway },
    { provide: AI_PROVIDER, useClass: MockAiProvider },
    { provide: SPEECH_TO_TEXT, useClass: MockSpeechToText },
    { provide: TRANSLATOR, useClass: MockTranslator },
    { provide: PUSH_PROVIDER, useClass: MockPushProvider },
    AuthGuard,
    { provide: APP_GUARD, useExisting: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: DecimalInterceptor },
  ],
  exports: [
    PrismaService,
    AuditService,
    Notifier,
    NumberService,
    HoursService,
    ERP_GATEWAY,
    AI_PROVIDER,
    SPEECH_TO_TEXT,
    TRANSLATOR,
    PUSH_PROVIDER,
    AuthGuard,
  ],
})
export class CoreModule {}

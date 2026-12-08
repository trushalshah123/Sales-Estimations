import 'dotenv/config';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: true });
  const origins = (process.env.WEB_ORIGIN ?? 'http://localhost:9003').split(',').map((s) => s.trim());

  app.set('trust proxy', true);
  app.useBodyParser('json', { limit: '10mb' });
  app.enableCors({ origin: origins, credentials: true });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new StandardSchemaValidationPipe());

  const uploads = resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads');
  mkdirSync(uploads, { recursive: true });
  app.useStaticAssets(uploads, { prefix: '/uploads/' });
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 9002);
  await app.listen(port);
  console.log(`GrünERP Field API on http://localhost:${port}/api`);
}
await bootstrap();

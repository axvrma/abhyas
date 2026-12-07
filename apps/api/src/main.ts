import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { AppModule } from './app.module.js';

async function bootstrap() {
  mkdirSync(resolve(process.env.DATA_DIR || './data'), { recursive: true });
  mkdirSync(resolve(process.env.UPLOADS_DIR || './data/uploads'), { recursive: true });
  mkdirSync(resolve(process.env.BACKUP_DIR || './backups'), { recursive: true });

  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  const expressApp = app.getHttpAdapter().getInstance();
  if (process.env.TRUST_PROXY === 'true') {
    expressApp.set('trust proxy', 1);
  }

  const isHttps =
    process.env.COOKIE_SECURE === 'true' ||
    (process.env.APP_ORIGIN ?? '').startsWith('https://');

  app.use(cookieParser());
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'blob:'],
          workerSrc: ["'self'", 'blob:'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://i.ytimg.com'],
          frameSrc: ["'self'", 'https://www.youtube.com', 'https://www.youtube-nocookie.com'],
          connectSrc: ["'self'"],
          upgradeInsecureRequests: isHttps ? [] : null,
        },
      },
      hsts: isHttps ? undefined : false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  if (process.env.NODE_ENV !== 'production') {
    app.enableCors({
      origin: [process.env.APP_ORIGIN || 'http://localhost:4200', 'http://localhost:8080'],
      credentials: true,
    });
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Abhyas API')
    .setDescription('Personal Engineering Mastery OS — DSA & Senior Interview Preparation API')
    .setVersion('1.0.0')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  app.enableShutdownHooks();

  const port = Number(process.env.PORT || 8080);
  await app.listen(port, '0.0.0.0');
  Logger.log(`Abhyas server listening on http://0.0.0.0:${port}`, 'Bootstrap');
}

bootstrap();

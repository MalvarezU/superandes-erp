import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  app.enableShutdownHooks();
  const configPort = app.get(ConfigService).get<number>('BACKEND_PORT');
  const port = Number(process.env.PORT) || configPort || 3001;
  await app.listen(port, '0.0.0.0');
}

void bootstrap();

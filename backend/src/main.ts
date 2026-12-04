import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

async function bootstrap() {
  console.log('BOOTSTRAP: PORT=', process.env.PORT, 'BACKEND_PORT=', process.env.BACKEND_PORT);
  console.log('BOOTSTRAP: DATABASE_URL=', (process.env.DATABASE_URL || '').replace(/:[^@]*@/, ':***@'));
  try {
    const app = await NestFactory.create<NestExpressApplication>(AppModule);
    configureApp(app);
    app.enableShutdownHooks();
    const configPort = app.get(ConfigService).get<number>('BACKEND_PORT');
    const port = Number(process.env.PORT) || configPort || 3001;
    console.log('BOOTSTRAP: listening on port', port);
    await app.listen(port, '0.0.0.0');
    console.log('BOOTSTRAP: app listening');
  } catch (e) {
    console.error('BOOTSTRAP ERROR:', e);
    process.exit(1);
  }
}

void bootstrap();

import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const origins = config
    .getOrThrow<string>('CORS_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.setGlobalPrefix('api/v1', { exclude: ['health'] });
  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  const documentConfig = new DocumentBuilder()
    .setTitle('SuperAndes ERP API')
    .setDescription('Backend MVP for the SuperAndes supermarket ERP')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const documentFactory = () => {
    const document = SwaggerModule.createDocument(app, documentConfig);
    document.paths['/api'] = {
      get: {
        summary: 'OpenAPI documentation',
        responses: { '200': { description: 'Swagger UI' } },
      },
    };
    return document;
  };

  SwaggerModule.setup('api', app, documentFactory, { useGlobalPrefix: false });
}

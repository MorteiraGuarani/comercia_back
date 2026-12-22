import './instrument';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SentryGlobalFilter } from '@sentry/nestjs/setup';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { configurarSwagger } from './common/utils/swagger';
import { configurarCuerpoHttp } from './common/utils/cuerpo-http';
import { ErrorPrismaFilter } from './common/filters/error-prisma.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Al actualizar el contenedor termina lo que está en curso (marcas, pedidos a
  // SAP) antes de cerrar. El tope lo pone stop_grace_period en el compose.
  app.enableShutdownHooks(['SIGTERM', 'SIGINT'], { useProcessExit: true });
  const configService = app.get(ConfigService);
  const corsOrigins = configService.getOrThrow<string[]>('app.corsOrigins');
  const cookieSecret = configService.get<string>('app.cookieSecret');

  // IP real del cliente detrás de Caddy u otro proxy (opcional, ver ENV.md).
  app.set('trust proxy', configService.get('security.trustProxy') ?? false);

  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(compression());
  app.use(cookieParser(cookieSecret));
  configurarCuerpoHttp(app);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // El de Sentry va primero (atrapa todo y reporta los 500); el de Prisma
  // sigue resolviendo sus errores como antes.
  const adaptador = app.get(HttpAdapterHost).httpAdapter;
  app.useGlobalFilters(
    new SentryGlobalFilter(adaptador),
    new ErrorPrismaFilter(adaptador),
  );

  configurarSwagger(app);

  await app.listen(configService.getOrThrow<number>('app.port'));
}
void bootstrap();

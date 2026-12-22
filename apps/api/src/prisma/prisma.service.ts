import {
  Injectable,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnApplicationShutdown
{
  constructor(configService: ConfigService) {
    const adapter = new PrismaPg(
      configService.getOrThrow<string>('database.url'),
    );

    super({
      adapter,
      log:
        configService.get<string>('app.env') === 'development'
          ? ['query', 'warn', 'error']
          : ['warn', 'error'],
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  // Después de cerrar el servidor HTTP: lo que está en curso todavía usa la base.
  async onApplicationShutdown() {
    await this.$disconnect();
  }
}

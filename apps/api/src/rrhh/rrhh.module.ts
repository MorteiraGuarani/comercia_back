import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlataformaModule } from '../plataforma/plataforma.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditoriaRrhhController } from './auditoria-rrhh.controller';
import { AuditoriaRrhhService } from './auditoria-rrhh.service';

@Module({
  imports: [PrismaModule, AuthModule, PlataformaModule],
  controllers: [AuditoriaRrhhController],
  providers: [AuditoriaRrhhService],
})
export class RrhhModule {}

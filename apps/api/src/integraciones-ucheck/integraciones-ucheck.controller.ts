import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { AgendaUcheckDto } from './dto/agenda-ucheck.dto';
import { PlanificacionUcheckDto } from './dto/planificacion-ucheck.dto';
import { IntegracionesUcheckService } from './integraciones-ucheck.service';
import { UcheckIntegracionGuard } from './ucheck-integracion.guard';
import { SeguimientoUcheckDto } from './dto/seguimiento-ucheck.dto';
import { Throttle } from '@nestjs/throttler';

// Autenticación servidor-a-servidor. Este controlador nunca acepta el JWT móvil.
@Controller('integraciones/ucheck')
@UseGuards(UcheckIntegracionGuard)
export class IntegracionesUcheckController {
  constructor(private readonly servicio: IntegracionesUcheckService) {}

  @Get('salud')
  salud() {
    return { ok: true, servicio: 'comercia-ucheck' };
  }

  @Get('agenda')
  agenda(@Query() query: AgendaUcheckDto) {
    return this.servicio.agenda(query);
  }

  @Get('planificacion')
  planificacion(@Query() query: PlanificacionUcheckDto) {
    return this.servicio.planificacion(query);
  }

  // La flota comparte la IP del backend de Ucheck; se mantiene un límite por ruta.
  @Throttle({ default: { ttl: 60000, limit: 6000 } })
  @Post('seguimiento')
  seguimiento(@Body() dto: SeguimientoUcheckDto) {
    return this.servicio.registrarSeguimiento(dto);
  }
}

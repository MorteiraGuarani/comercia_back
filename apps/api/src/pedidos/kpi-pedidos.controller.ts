import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { RequestConUsuario } from '../auth/interfaces/request-con-usuario.interface';
import { AccesoPlataformaService } from '../plataforma/acceso-plataforma.service';
import { ObjetivosPedidosDto } from './dto/pedido.dto';
import { PedidosService } from './pedidos.service';

// Fuera de PedidosController: el jefe ve el KPI de su cadena sin tener Pedidos.
@ApiTags('Pedidos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sesión requerida' })
@ApiForbiddenResponse({ description: 'Sin la página KPI Pedidos' })
@Controller('kpi-pedidos')
@UseGuards(JwtAuthGuard)
export class KpiPedidosController {
  constructor(
    private readonly servicio: PedidosService,
    private readonly plataforma: AccesoPlataformaService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'KPI Pedidos: objetivos del mes en SAP por línea, propios y de su cadena con Pedidos, con el avance general',
  })
  @ApiServiceUnavailableResponse({ description: 'SAP no respondió' })
  async objetivos(
    @Req() req: RequestConUsuario,
    @Query() query: ObjetivosPedidosDto,
  ) {
    await this.plataforma.exigirAccesoAlgunaPaginaEnModulos(
      req.usuarioId,
      ['mi-jornada', 'gestion-campo'],
      ['kpi-pedidos'],
    );
    return this.servicio.objetivos(req.usuarioId, query);
  }
}

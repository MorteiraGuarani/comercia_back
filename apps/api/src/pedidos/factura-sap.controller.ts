import { Body, Controller, Param, ParseIntPipe, Patch } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { MarcarFacturaSapDto } from './dto/pedido.dto';
import { PedidosService } from './pedidos.service';

// Público a pedido del usuario: SAP avisa sin login ni token que facturó una orden.
@ApiTags('Integración SAP')
@Controller('integraciones/sap/empresas/:empresaId/documentos')
export class FacturaSapController {
  constructor(private readonly servicio: PedidosService) {}

  // SAP puede facturar en tanda desde una sola IP; el límite general es por IP.
  @Throttle({ default: { ttl: 60000, limit: 6000 } })
  @Patch(':docEntry/factura-sap')
  @ApiOperation({
    summary:
      'Marca factura_sap de la orden con ese DocEntry; con todas sus órdenes facturadas el pedido pasa a Facturado',
  })
  @ApiOkResponse({
    description: 'Documento actualizado',
    schema: {
      example: {
        ok: true,
        docEntry: 1234,
        facturaSap: true,
        pedido: { id: 56, numero: 'PV-56', estado: 'FACTURADO' },
      },
    },
  })
  @ApiNotFoundResponse({ description: 'Documento no encontrado' })
  marcar(
    @Param('empresaId', ParseIntPipe) empresaId: number,
    @Param('docEntry', ParseIntPipe) docEntry: number,
    @Body() dto: MarcarFacturaSapDto,
  ) {
    return this.servicio.marcarFacturaSap(empresaId, docEntry, dto.facturaSap);
  }
}

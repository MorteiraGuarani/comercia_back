import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { RequestConUsuario } from '../auth/interfaces/request-con-usuario.interface';
import {
  ListarAuditoriaRrhhDto,
  OpcionesAuditoriaRrhhDto,
  PersonasAuditoriaRrhhDto,
} from './dto/auditoria-rrhh.dto';
import { AuditoriaRrhhService } from './auditoria-rrhh.service';

@ApiTags('recursos humanos')
@Controller('rrhh/auditoria')
@UseGuards(JwtAuthGuard)
export class AuditoriaRrhhController {
  constructor(private readonly servicio: AuditoriaRrhhService) {}

  @Get()
  @ApiOperation({
    summary: 'Auditoría de Recursos humanos',
    description:
      'Cambios del backoffice sobre personas de la empresa: asignar, quitar, cambiar el local principal o traspasar locales; crear, modificar o eliminar horarios; altas y cambios de usuarios (rol, superior…); y cambios de locales, tareas, categorías y la empresa. Muestra quién lo hizo y con qué rol, cuándo, y el antes y el después, sin credenciales. Se filtra por fecha (desde incluido, hasta excluido), entidad y acción. La persona afectada se filtra por una o más personas (`personaIds`, separadas por coma), por su equipo (`equipoId`: integrantes y roles que lo gestionan) o por su rol actual (`rolId`). Quien hizo el cambio se filtra por `autorId` y `autorRolId`, y además hay texto libre en `buscar`. Del más reciente al más antiguo, paginado (7 por defecto, máximo 50). Acceso: superadmin (cualquier empresa, `empresaId`), Admin TI y quien tiene la página Recursos humanos · Auditoría (rol RRHH), solo de su empresa; el resto recibe 403.',
  })
  listar(@Req() req: RequestConUsuario, @Query() q: ListarAuditoriaRrhhDto) {
    return this.servicio.listar(req.usuarioId, q);
  }

  @Get('opciones')
  @ApiOperation({
    summary: 'Opciones de los filtros de la auditoría de RRHH',
    description:
      'Entidades que se pueden filtrar y, al superadmin, las empresas. Mismo acceso que GET /rrhh/auditoria.',
  })
  opciones(
    @Req() req: RequestConUsuario,
    @Query() q: OpcionesAuditoriaRrhhDto,
  ) {
    return this.servicio.opciones(req.usuarioId, q.empresaId);
  }

  @Get('personas')
  @ApiOperation({
    summary: 'Personas para el filtro de la auditoría de RRHH',
    description:
      'Personas de la empresa, también las inactivas, para el selector de persona afectada: `{ id, nombre, descripcion }`, donde la descripción es el rol y la marca de inactiva. Se busca por nombre, apellido o legajo en `buscar`, y deben coincidir todas las palabras. Paginado: 7 por defecto, máximo 50. Mismo acceso que GET /rrhh/auditoria.',
  })
  personas(
    @Req() req: RequestConUsuario,
    @Query() q: PersonasAuditoriaRrhhDto,
  ) {
    return this.servicio.personas(req.usuarioId, q);
  }
}

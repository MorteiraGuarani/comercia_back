import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginacionDto } from '../../common/utils/paginacion';
import {
  ACCIONES_AUDITORIA,
  ENTIDADES_AUDITORIA_RRHH,
} from '../../common/utils/auditoria';
import type {
  AccionAuditoria,
  EntidadAuditoriaRrhh,
} from '../../common/interfaces/auditoria.interface';

export class OpcionesAuditoriaRrhhDto {
  /** Solo superadmin: empresa a auditar; por defecto, la propia. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  empresaId?: number;
}

export class PersonasAuditoriaRrhhDto extends PaginacionDto {
  /** Solo superadmin: empresa a auditar; por defecto, la propia. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  empresaId?: number;

  /** Nombre, apellido o legajo (todas las palabras). */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  buscar?: string;
}

export class ListarAuditoriaRrhhDto extends PaginacionDto {
  /** Solo superadmin: empresa a auditar; por defecto, la propia. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  empresaId?: number;

  @ApiPropertyOptional({
    description: 'Desde este instante (ISO 8601, incluido)',
    example: '2026-12-01T03:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  desde?: string;

  @ApiPropertyOptional({
    description: 'Hasta este instante (ISO 8601, excluido)',
    example: '2026-12-05T03:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  hasta?: string;

  @ApiPropertyOptional({ enum: ENTIDADES_AUDITORIA_RRHH })
  @IsOptional()
  @IsIn(ENTIDADES_AUDITORIA_RRHH)
  entidad?: EntidadAuditoriaRrhh;

  @ApiPropertyOptional({ enum: ACCIONES_AUDITORIA })
  @IsOptional()
  @IsIn(ACCIONES_AUDITORIA)
  accion?: AccionAuditoria;

  @ApiPropertyOptional({
    type: [Number],
    description:
      'Personas afectadas (el usuario editado, el titular de la asignación o del horario): ids separados por coma o repetidos',
    example: [12, 40],
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    (Array.isArray(value) ? value : String(value).split(','))
      .map((v) => String(v).trim())
      .filter(Boolean)
      .map(Number),
  )
  @IsArray()
  @ArrayMaxSize(200)
  @IsInt({ each: true })
  @Min(1, { each: true })
  personaIds?: number[];

  /** Equipo de la persona afectada: integrantes (rol del equipo) y roles que lo gestionan. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  equipoId?: number;

  /** Rol actual de la persona afectada. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  rolId?: number;

  /** Quién hizo el cambio. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  autorId?: number;

  /** Rol actual de quien hizo el cambio. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  autorRolId?: number;

  @ApiPropertyOptional({
    description:
      'Texto libre: registro (persona, local o código), quién lo hizo o id',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  buscar?: string;
}

import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  DestinatarioTareaCampo,
  EstadoTareaCampo,
  FrecuenciaCampo,
} from '../../../generated/prisma/client';
import { PaginacionDto } from '../../common/utils/paginacion';
import { MAX_INT4 } from '../../common/utils/numeros';
import type { ResultadoRegistroMarcacion } from '../interfaces/registro-marcacion.interface';
import { RESULTADOS_REGISTRO_MARCACION } from '../utils/registro-marcacion';

export class ConsultaCampoDto extends PaginacionDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  override limit?: number = undefined;

  /** CardCode del socio de negocio (tbl_ocrd). */
  @IsOptional()
  @IsString()
  @Length(1, 50)
  localId?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_INT4)
  usuarioId?: number;
  @IsOptional() @IsString() @MaxLength(120) buscar?: string;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  // Los filtros de campo usan fechas de calendario (YYYY-MM-DD), no
  // timestamps. `strict: true` rechaza algunos valores date-only según la
  // versión de class-validator y termina duplicando el mensaje de Matches.
  @IsDateString({ strict: false })
  fecha?: string;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: false })
  fechaInicio?: string;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: false })
  fechaFin?: string;
}

/** Pestaña Locales del superadmin: empresa elegida, búsqueda y paginación. */
export class ConsultaLocalesEmpresaDto extends ConsultaCampoDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_INT4)
  empresaId!: number;
}

/** Registro de marcaciones del superadmin: paginado y filtrable por resultado. */
export class ConsultaRegistroMarcacionesDto extends PaginacionDto {
  @IsOptional()
  @IsIn(RESULTADOS_REGISTRO_MARCACION)
  resultado?: ResultadoRegistroMarcacion;
}

function fechaHastaCalendario(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value !== 'string') return null;
  const texto = value.trim();
  if (!texto) return null;
  const dia = texto.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : texto;
}

export class VigenciaCampoDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: false })
  fechaDesde!: string;
  @Transform(({ value }: { value: unknown }) => fechaHastaCalendario(value))
  @IsOptional()
  @ValidateIf((_, value) => value != null && value !== '')
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: false })
  fechaHasta?: string | null;
}

export class HorarioCampoDto extends VigenciaCampoDto {
  @IsEnum(FrecuenciaCampo) frecuencia!: FrecuenciaCampo;
  @IsInt() @Min(1) @Max(52) intervalo = 1;
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  diasSemana: number[] = [];
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(31)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(31, { each: true })
  diasMes: number[] = [];
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) entrada!: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) salida!: string;
}

export class AsignacionCampoDto extends VigenciaCampoDto {
  @IsInt() @Min(1) @Max(MAX_INT4) usuarioId!: number;
}

export class BackupCampoDto extends AsignacionCampoDto {
  @IsString() @MinLength(2) @MaxLength(250) motivo!: string;
}

export class TareaCampoDto extends VigenciaCampoDto {
  @IsOptional() @IsInt() @Min(1) @Max(MAX_INT4) versionEsperada?: number;
  @IsOptional()
  @IsEnum(DestinatarioTareaCampo)
  destinatario?: DestinatarioTareaCampo;
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nombre!: string;
  @IsString() @MaxLength(1000) descripcion = '';
  @IsBoolean() todosLocales = true;
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @Length(1, 50, { each: true })
  localIds: string[] = [];
  @IsBoolean() activo = true;
  @IsBoolean() requiereFotos = false;
  @IsBoolean() fotosObligatorias = false;
  /** 2 = antes y después; 1 = una sola foto. */
  @IsInt() @IsIn([1, 2]) cantidadFotos = 2;
  @IsOptional() @IsString() @MaxLength(60) categoria?: string;
  @IsOptional() @IsBoolean() esObligatoria?: boolean;
  @IsOptional() @IsEnum(EstadoTareaCampo) estado?: EstadoTareaCampo;
}

export class MarcaCampoDto {
  @IsNumber() @Min(-90) @Max(90) latitud!: number;
  @IsNumber() @Min(-180) @Max(180) longitud!: number;
  @IsNumber() @Min(0) @Max(5000) precisionMetros!: number;
  @IsDateString() capturadaEn!: string;
  @IsString() @MaxLength(250) nota = '';
}

export class EntradaCampoDto extends MarcaCampoDto {
  @IsInt() @Min(1) @Max(MAX_INT4) asignacionId!: number;
  @IsOptional() @IsInt() @Min(1) @Max(MAX_INT4) horarioId?: number;
}

/** GPS del navegador: respaldo cuando el teléfono no mandó su ubicación. */
export class UbicacionNavegadorDto {
  @IsNumber() @Min(-90) @Max(90) latitud!: number;
  @IsNumber() @Min(-180) @Max(180) longitud!: number;
  @IsNumber() @Min(0) @Max(5000) precisionMetros!: number;
  @IsDateString() capturadaEn!: string;
}

export class MarcaRepositorCampoDto {
  @IsString() @MaxLength(250) nota = '';
  /** Sin ella, Ucheck espera la lectura del teléfono en ese momento. */
  @IsOptional()
  @ValidateNested()
  @Type(() => UbicacionNavegadorDto)
  ubicacion?: UbicacionNavegadorDto;
}

/** Marca que la web guardó en el navegador porque no había conexión con Ucheck. */
export class MarcaSinConexionCampoDto {
  @IsIn(['ENTRADA', 'SALIDA']) tipo!: 'ENTRADA' | 'SALIDA';
  @IsInt() @Min(1) @Max(MAX_INT4) asignacionId!: number;
  @IsOptional() @IsInt() @Min(1) @Max(MAX_INT4) horarioId?: number;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) fecha!: string;
  /** Hora real en que se tocó Iniciar o Finalizar. */
  @IsDateString() tomadaEn!: string;
  @ValidateNested()
  @Type(() => UbicacionNavegadorDto)
  ubicacion!: UbicacionNavegadorDto;
  @IsString() @MaxLength(250) nota = '';
}

export class EntradaRepositorCampoDto extends MarcaRepositorCampoDto {
  @IsInt() @Min(1) @Max(MAX_INT4) asignacionId!: number;
  @IsOptional() @IsInt() @Min(1) @Max(MAX_INT4) horarioId?: number;
}

import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PaginacionDto } from '../../common/utils/paginacion';

/** Turnos planificados de un día para el presentismo de Ucheck; pagina por persona. */
export class PlanificacionUcheckDto extends PaginacionDto {
  /** Nombre de la empresa, igual que el de Ucheck (sin distinguir mayúsculas ni tildes). */
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  empresa!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fecha!: string;
}

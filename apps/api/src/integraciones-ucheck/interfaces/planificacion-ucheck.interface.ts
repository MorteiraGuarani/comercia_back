import type { ReglaHorario } from '../../campo/interfaces/calendario.interface';

export interface HorarioPlan extends ReglaHorario {
  id: number;
  equipoCampoId: number;
  destinatario: string;
}

/** Asignación vigente en el día con lo necesario para resolver sus turnos. */
export interface AsignacionPlan {
  id: number;
  usuarioId: number;
  /** Titular: define el equipo y los horarios de la asignación. */
  usuario: {
    rol: {
      equipoCampo: { id: number; tipo: string; activo: boolean } | null;
    } | null;
  };
  /** Backups activos que cubren el día (de cualquier persona). */
  backups: { usuarioId: number }[];
  horarios: HorarioPlan[];
  local: { CardCode: string; CardName: string | null; horarios: HorarioPlan[] };
}

export interface TurnoPlanificado {
  asignacionId: number;
  esBackup: boolean;
  /** id es el CardCode de OCRD. */
  local: { id: string; nombre: string };
  horarioId: number;
  entrada: string;
  salida: string;
}

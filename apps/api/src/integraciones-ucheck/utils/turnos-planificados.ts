import { ocurreHorario } from '../../campo/utils/calendario';
import { localResumen } from '../../campo/utils/local-ocrd';
import type {
  AsignacionPlan,
  TurnoPlanificado,
} from '../interfaces/planificacion-ucheck.interface';

/**
 * Turnos que la persona tiene que cumplir el día, con la regla de su agenda
 * (condicionAgenda): sus asignaciones salvo las que cubre un backup ese día y
 * las que cubre como backup en su equipo. Cada asignación usa los horarios
 * propios del equipo y, si no tiene, los del local.
 */
export function turnosPlanificados(
  usuario: { id: number; equipo: { id: number; tipo: string } },
  asignaciones: AsignacionPlan[],
  fecha: Date,
): TurnoPlanificado[] {
  const { equipo } = usuario;
  const turnos: TurnoPlanificado[] = [];
  for (const a of asignaciones) {
    const equipoTitular = a.usuario.rol?.equipoCampo;
    if (
      !equipoTitular?.activo ||
      equipoTitular.tipo === 'AMBOS' ||
      equipoTitular.id !== equipo.id
    )
      continue;
    const esBackup = a.backups.some((b) => b.usuarioId === usuario.id);
    if (!esBackup && (a.usuarioId !== usuario.id || a.backups.length)) continue;
    const propios = a.horarios.filter(
      (h) => h.equipoCampoId === equipo.id && h.destinatario === equipo.tipo,
    );
    const horarios = propios.length
      ? propios
      : a.local.horarios.filter((h) => h.equipoCampoId === equipo.id);
    for (const h of horarios)
      if (ocurreHorario(h, fecha))
        turnos.push({
          asignacionId: a.id,
          esBackup,
          local: localResumen(a.local),
          horarioId: h.id,
          entrada: h.entrada,
          salida: h.salida,
        });
  }
  return turnos.sort(
    (x, y) =>
      x.entrada.localeCompare(y.entrada) || x.local.id.localeCompare(y.local.id),
  );
}

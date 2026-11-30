import type {
  AsignacionPlan,
  HorarioPlan,
} from '../interfaces/planificacion-ucheck.interface';
import { turnosPlanificados } from './turnos-planificados';

const lunes = new Date('2026-11-30T00:00:00.000Z');
const equipo = { id: 3, tipo: 'REPOSITOR', activo: true };
const horario = (
  id: number,
  extra: Partial<HorarioPlan> = {},
): HorarioPlan => ({
  id,
  equipoCampoId: 3,
  destinatario: 'REPOSITOR',
  frecuencia: 'SEMANAL',
  intervalo: 1,
  diasSemana: [1, 2, 3, 4, 5],
  diasMes: [],
  fechaDesde: new Date('2026-01-01T00:00:00.000Z'),
  fechaHasta: null,
  entrada: '08:00',
  salida: '12:00',
  ...extra,
});
const asignacion = (
  id: number,
  extra: Partial<AsignacionPlan> = {},
): AsignacionPlan => ({
  id,
  usuarioId: 7,
  usuario: { rol: { equipoCampo: equipo } },
  backups: [],
  horarios: [],
  local: { CardCode: `C${id}`, CardName: `Local ${id}`, horarios: [horario(100 + id)] },
  ...extra,
});

describe('turnosPlanificados', () => {
  it('usa los horarios del local del equipo y respeta los días del horario', () => {
    const turnos = turnosPlanificados({ id: 7, equipo }, [
      asignacion(1),
      asignacion(2, {
        local: {
          CardCode: 'C2',
          CardName: null,
          horarios: [
            horario(201, { diasSemana: [6] }),
            horario(202, { equipoCampoId: 9 }),
          ],
        },
      }),
    ], lunes);
    expect(turnos).toEqual([
      {
        asignacionId: 1,
        esBackup: false,
        local: { id: 'C1', nombre: 'Local 1' },
        horarioId: 101,
        entrada: '08:00',
        salida: '12:00',
      },
    ]);
  });

  it('los horarios propios de la asignación reemplazan a los del local', () => {
    const turnos = turnosPlanificados(
      { id: 7, equipo },
      [asignacion(1, { horarios: [horario(50, { entrada: '13:00', salida: '17:00' })] })],
      lunes,
    );
    expect(turnos.map((t) => t.horarioId)).toEqual([50]);
  });

  it('con un backup que cubre el día, el turno es del backup y no del titular', () => {
    const cubierta = [asignacion(1, { backups: [{ usuarioId: 8 }] })];
    expect(turnosPlanificados({ id: 7, equipo }, cubierta, lunes)).toEqual([]);
    expect(turnosPlanificados({ id: 8, equipo }, cubierta, lunes)).toMatchObject([
      { asignacionId: 1, esBackup: true, horarioId: 101 },
    ]);
  });

  it('no planifica asignaciones de otro equipo ni con el equipo del titular inactivo', () => {
    const otro = { id: 9, tipo: 'IMPULSADOR', activo: true };
    expect(
      turnosPlanificados({ id: 8, equipo: otro }, [asignacion(1, { backups: [{ usuarioId: 8 }] })], lunes),
    ).toEqual([]);
    expect(
      turnosPlanificados(
        { id: 7, equipo },
        [asignacion(1, { usuario: { rol: { equipoCampo: { ...equipo, activo: false } } } })],
        lunes,
      ),
    ).toEqual([]);
  });
});

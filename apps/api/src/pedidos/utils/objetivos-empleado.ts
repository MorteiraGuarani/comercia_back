import type {
  FilaObjetivoEmpleado,
  ObjetivosEmpleado,
} from '../interfaces/objetivos-empleado.interface';

const monto = (v: string | number | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const porcentaje = (venta: number, objetivo: number) =>
  objetivo > 0 ? Math.round((venta / objetivo) * 100) : null;

/** Legajo como lo recibe el SP: solo dígitos, sin ceros a la izquierda. */
export function legajoSap(legajo: string | null | undefined): string | null {
  const l = legajo?.trim().replace(/^0+/, '') ?? '';
  return /^\d+$/.test(l) ? l : null;
}

/**
 * Líneas del SP sumadas por métrica (un legajo o varios) y avance general
 * (total vendido sobre total objetivo).
 */
export function aObjetivosEmpleado(
  periodo: string,
  filas: FilaObjetivoEmpleado[],
  personas: number,
): ObjetivosEmpleado {
  const porMetrica = new Map<string, { objetivo: number; venta: number }>();
  for (const f of filas) {
    const metrica = f.METRICA?.trim() || 'Sin línea';
    const l = porMetrica.get(metrica) ?? { objetivo: 0, venta: 0 };
    l.objetivo += monto(f.VALOR_OBJETIVO);
    l.venta += monto(f.VALOR_VENTA);
    porMetrica.set(metrica, l);
  }
  const lineas = [...porMetrica].map(([metrica, l]) => ({
    metrica,
    ...l,
    avance: porcentaje(l.venta, l.objetivo),
  }));
  const objetivo = lineas.reduce((s, l) => s + l.objetivo, 0);
  const venta = lineas.reduce((s, l) => s + l.venta, 0);
  return {
    periodo,
    personas,
    objetivo,
    venta,
    avance: porcentaje(venta, objetivo),
    lineas,
  };
}

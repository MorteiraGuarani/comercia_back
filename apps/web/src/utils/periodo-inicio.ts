import type { PeriodoFiltro } from "@/types/periodo-filtro";
import { agregarDiasIso, textoRangoFechas } from "./fechas";

/** Rangos compartidos por Inicio, Mi Ruta, Presentismo y Tareas. */
export function periodosDesdeHoy(hoy: string): PeriodoFiltro[] {
  const ayer = agregarDiasIso(hoy, -1);
  const primerDiaMes = `${hoy.slice(0, 7)}-01`;
  return [
    { clave: "hoy", etiqueta: "Hoy", fecha: hoy, fechaInicio: hoy, fechaFin: hoy },
    { clave: "ayer", etiqueta: "Ayer", fecha: ayer, fechaInicio: ayer, fechaFin: ayer },
    { clave: "ultimos_7", etiqueta: "7 días", fechaInicio: agregarDiasIso(hoy, -6), fechaFin: hoy },
    { clave: "este_mes", etiqueta: "Mes", fechaInicio: primerDiaMes, fechaFin: hoy },
  ];
}

/** Inventarios y Pedidos: Ayer, Hoy y Semana (los últimos 7 días). */
export function periodosInventario(hoy: string): PeriodoFiltro[] {
  const [h, a, semana] = periodosDesdeHoy(hoy);
  return [a, h, { ...semana, etiqueta: "Semana" }];
}

/** Pedidos: solo Ayer y Hoy; el resto, con el calendario. */
export function periodosPedidos(hoy: string): PeriodoFiltro[] {
  const [h, a] = periodosDesdeHoy(hoy);
  return [a, h];
}

/**
 * Período de un rango que llega por la URL (las tarjetas de Inicio): el preset
 * con esos días si existe, si no un rango propio. null si las fechas no sirven.
 */
export function periodoDeRango(
  desde: string | null,
  hasta: string | null,
  hoy: string,
): PeriodoFiltro | null {
  const dia = /^\d{4}-\d{2}-\d{2}$/;
  if (!desde || !hasta || !dia.test(desde) || !dia.test(hasta) || desde > hasta) return null;
  return (
    periodosDesdeHoy(hoy).find((p) => p.fechaInicio === desde && p.fechaFin === hasta) ?? {
      clave: desde === hasta ? "personalizado" : "rango",
      etiqueta: textoRangoFechas(desde, hasta),
      fecha: desde === hasta ? desde : undefined,
      fechaInicio: desde,
      fechaFin: hasta,
    }
  );
}

export function periodoInicioHoy(hoy: string): PeriodoFiltro {
  return periodosDesdeHoy(hoy)[0];
}

/** Días que abarca el período (la semana y el mes, hasta hoy). */
export function rangoPeriodoInicio(
  periodo: PeriodoFiltro,
  hoy: string,
): { desde: string; hasta: string } {
  const actual = periodosDesdeHoy(hoy).find((p) => p.clave === periodo.clave) ?? periodo;
  return {
    desde: actual.fechaInicio ?? actual.fecha ?? hoy,
    hasta: actual.fechaFin ?? actual.fecha ?? hoy,
  };
}

/** Parámetros de fecha para la API: un día o un rango. */
export function consultaPeriodoInicio(periodo: PeriodoFiltro, hoy: string): string {
  const { desde, hasta } = rangoPeriodoInicio(periodo, hoy);
  return desde === hasta ? `fecha=${desde}` : `fechaInicio=${desde}&fechaFin=${hasta}`;
}

/** "hoy", "ayer", "los últimos 7 días", "este mes": para armar frases. */
export function cuandoPeriodoInicio(periodo: PeriodoFiltro): string {
  const etiquetas: Record<string, string> = {
    hoy: "hoy", ayer: "ayer", ultimos_7: "los últimos 7 días", este_mes: "este mes",
  };
  return etiquetas[periodo.clave] ?? "en el período seleccionado";
}

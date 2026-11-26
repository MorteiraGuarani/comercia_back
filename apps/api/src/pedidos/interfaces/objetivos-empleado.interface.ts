/** Fila de FG_PROD.SP_OBJETIVOS_POR_EMPLEADO (montos como texto decimal). */
export interface FilaObjetivoEmpleado {
  COD_EMPLEADO: number | string;
  METRICA: string | null;
  VALOR_OBJETIVO: string | number | null;
  VALOR_VENTA: string | number | null;
  AVANCE?: string | null;
  PERIODO?: string | null;
  ESTADO?: string | null;
}

export interface LineaObjetivo {
  metrica: string;
  objetivo: number;
  venta: number;
  /** venta / objetivo en porcentaje entero; null sin objetivo. */
  avance: number | null;
}

/** Objetivos del mes para Inicio: del vendedor, o sumados de su cadena. */
export interface ObjetivosEmpleado {
  /** MM/AA, como lo recibe el SP. */
  periodo: string;
  /** Legajos consultados: él y su cadena con Pedidos habilitado. */
  personas: number;
  objetivo: number;
  venta: number;
  /** Avance general: total vendido sobre total objetivo, en porcentaje entero. */
  avance: number | null;
  lineas: LineaObjetivo[];
}

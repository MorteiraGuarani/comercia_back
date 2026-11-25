/** Avance de ventas del período para Inicio: pedidos de él y su cadena, clientes de su jornada. */
export interface ResumenPedidos {
  pedidos: number;
  /** Suma de los totales en guaraníes. */
  monto: number;
  /** Clientes de su jornada con al menos un pedido en el período. */
  clientesConPedido: number;
  /** Locales de su jornada (agenda de Itinerario) en el período. */
  clientesJornada: number;
}

/** Fila del detalle de la tarjeta Clientes: sin pedido, pedidos y monto quedan en 0. */
export interface ClienteResumenPedidos {
  cardCode: string;
  nombre: string;
  pedidos: number;
  monto: number;
  /** Último pedido del período (ISO); null si no pidió. */
  ultimo: string | null;
}

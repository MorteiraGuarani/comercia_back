import type { EstadoPedido } from "@/types/pedido";
import type { ModuloMenu } from "@/types/plataforma";

/** Id fijo de la pestaña «Otros» (lo que no tiene pestaña propia en Categorías). */
export const LINEA_OTROS = "resto";

export const ESTADOS_PEDIDO: { id: EstadoPedido; nombre: string }[] = [
  { id: "CARGADO", nombre: "Guardado" },
  { id: "MIGRADO", nombre: "Migrado" },
  { id: "FACTURADO", nombre: "Facturado" },
  { id: "ENTREGADO", nombre: "Entregado" },
];

// shortcut: usuarios de prueba fijos en código, espejo de la API; pasar a Acceso por empresa al habilitar Pedidos.
const USUARIOS_PRUEBA_PEDIDOS = new Set(["giselle.romero", "falmiron"]);

/** Pedidos en pruebas: Admin TI y los usuarios de prueba (la API decide igual). */
export function puedeUsarPedidos(u: { esAdminTi: boolean; nombreLogin: string }): boolean {
  return u.esAdminTi || USUARIOS_PRUEBA_PEDIDOS.has(u.nombreLogin.toLowerCase());
}

/** KPI Pedidos: página de permiso (sin pantalla) de Mi jornada o Gestión de campo. */
export const PAGINA_KPI_PEDIDOS = "kpi-pedidos";

export function tieneKpiPedidos(modulos: ModuloMenu[]): boolean {
  return modulos.some(
    (m) =>
      (m.ruta === "mi-jornada" || m.ruta === "gestion-campo") &&
      m.paginas.some((p) => p.ruta === PAGINA_KPI_PEDIDOS),
  );
}

/** Clave del pedido en curso guardado en el dispositivo (uno por usuario). */
export const claveBorradorPedido = (usuarioId: number) => `pedido-borrador:${usuarioId}`;

/** Mes de objetivos de SAP (MM/AA) de una fecha AAAA-MM-DD. */
export const periodoObjetivos = (fecha: string) => `${fecha.slice(5, 7)}/${fecha.slice(2, 4)}`;

/** "noviembre 2026" de un período MM/AA. */
export function mesDePeriodo(periodo: string): string {
  const [mes, anio] = periodo.split("/");
  return new Date(2000 + Number(anio), Number(mes) - 1, 1).toLocaleDateString("es-PY", { month: "long", year: "numeric" });
}

/** "noviembre" de un período MM/AA. */
export function nombreMesPeriodo(periodo: string): string {
  return new Date(2000, Number(periodo.slice(0, 2)) - 1, 1).toLocaleDateString("es-PY", { month: "long" });
}

/** Monto corto para tarjetas: "Gs. 213,6M"; menos de un millón, completo. */
export function guaraniesCorto(valor: number): string {
  if (Math.abs(valor) < 1_000_000) return guaranies(valor);
  return `Gs. ${(valor / 1_000_000).toLocaleString("es-PY", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}M`;
}

/**
 * Posiciones (en % del ancho) de una barra de objetivo: la escala llega al 100 % o
 * al avance si lo supera, así la meta queda marcada y lo excedido se ve aparte.
 */
export function escalaObjetivo(avance: number | null) {
  const valor = Math.max(0, avance ?? 0);
  const tope = Math.max(100, valor);
  return { meta: (100 / tope) * 100, lleno: (valor / tope) * 100 };
}

export function guaranies(valor: number): string {
  return `Gs. ${Math.round(valor).toLocaleString("es-PY")}`;
}
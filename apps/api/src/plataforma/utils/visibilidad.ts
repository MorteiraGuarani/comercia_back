// Visibilidad por rol de la plataforma modular.
// Regla única (misma para menú y para autorización de datos):
// rolIds vacío = visible para TODOS los roles; si no, el rol del usuario
// debe estar incluido. Un usuario sin rol solo ve lo que es para todos.
// Admin TI no usa los módulos, salvo los que se le activen de esta lista.
export const MODULOS_ADMIN_TI = new Set(['inventarios']);

export function rolVe(rolIds: number[], rolId: number | null): boolean {
  return rolIds.length === 0 || (rolId !== null && rolIds.includes(rolId));
}

/** Asignación de una página en una empresa (la de su módulo y la propia). */
export interface PaginaEnEmpresa {
  todasLasPaginas: boolean;
  rolesModulo: number[];
  /** null: la página no está habilitada para la empresa. */
  rolesPagina: number[] | null;
}

/** Misma regla que exigirAccesoPagina, para una página que puede estar en varios módulos. */
export function rolVePagina(
  paginas: PaginaEnEmpresa[],
  rolId: number | null,
): boolean {
  return paginas.some(
    (p) =>
      rolVe(p.rolesModulo, rolId) &&
      (p.todasLasPaginas ||
        (p.rolesPagina !== null && rolVe(p.rolesPagina, rolId))),
  );
}

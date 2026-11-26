import { rolVe, rolVePagina } from './visibilidad';

describe('rolVePagina', () => {
  // Pedidos en Mi jornada: módulo para 7 y 9, página solo para 7.
  const pedidos = { todasLasPaginas: false, rolesModulo: [7, 9], rolesPagina: [7] };

  it('exige el módulo y la página para el rol', () => {
    expect(rolVePagina([pedidos], 7)).toBe(true);
    expect(rolVePagina([pedidos], 9)).toBe(false);
    expect(rolVePagina([pedidos], 13)).toBe(false);
  });

  it('una página sin habilitar en la empresa no la ve nadie, salvo con todas las páginas', () => {
    const sinPagina = { ...pedidos, rolesPagina: null };
    expect(rolVePagina([sinPagina], 7)).toBe(false);
    expect(rolVePagina([{ ...sinPagina, todasLasPaginas: true }], 9)).toBe(true);
  });

  it('alcanza con uno de los módulos donde está la página', () => {
    const gestion = { todasLasPaginas: false, rolesModulo: [13], rolesPagina: [] };
    expect(rolVePagina([pedidos, gestion], 13)).toBe(true);
    expect(rolVePagina([], 7)).toBe(false);
  });
});

describe('rolVe', () => {
  it('rolIds vacío = visible para todos los roles', () => {
    expect(rolVe([], 5)).toBe(true);
    expect(rolVe([], null)).toBe(true);
  });

  it('rol incluido en la lista ve', () => {
    expect(rolVe([5, 7], 5)).toBe(true);
    expect(rolVe([5, 7], 7)).toBe(true);
  });

  it('rol NO incluido no ve (fail-closed)', () => {
    expect(rolVe([5, 7], 1)).toBe(false);
  });

  it('usuario sin rol no ve una lista restringida', () => {
    expect(rolVe([5, 7], null)).toBe(false);
  });
});

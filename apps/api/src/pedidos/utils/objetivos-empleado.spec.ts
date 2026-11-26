import { aObjetivosEmpleado, legajoSap } from './objetivos-empleado';

describe('objetivos del vendedor', () => {
  const fila = (
    METRICA: string,
    objetivo: string,
    venta: string,
    COD_EMPLEADO = 1262,
  ) => ({
    COD_EMPLEADO,
    METRICA,
    VALOR_OBJETIVO: objetivo,
    VALOR_VENTA: venta,
  });

  it('suma las líneas del SP y calcula el avance general sobre los totales', () => {
    const r = aObjetivosEmpleado(
      '10/26',
      [
        fila('EMBUTIDOS', '474039431.000000', '432274262.000000'),
        fila('HAMBURGUESAS', '807761074.000000', '866587929.000000'),
        fila('PAPAS', '37984259.000000', '40620667.000000'),
        fila('SNACK Y MULTIC.', '902206513.000000', '70633525.000000'),
      ],
      1,
    );
    expect(r.lineas.map((l) => l.avance)).toEqual([91, 107, 107, 8]);
    expect(r).toMatchObject({
      periodo: '10/26',
      personas: 1,
      objetivo: 2221991277,
      venta: 1410116383,
      avance: 63,
    });
    expect(aObjetivosEmpleado('11/26', [], 0).avance).toBeNull();
  });

  it('con varios legajos suma cada métrica del equipo', () => {
    const r = aObjetivosEmpleado(
      '10/26',
      [
        fila('PAPAS', '5063147', '0', 2851),
        fila('PAPAS', '3329202', '8474268', 5381),
        fila('EMBUTIDOS', '40309793', '76595842', 5381),
      ],
      2,
    );
    expect(r.lineas).toEqual([
      { metrica: 'PAPAS', objetivo: 8392349, venta: 8474268, avance: 101 },
      { metrica: 'EMBUTIDOS', objetivo: 40309793, venta: 76595842, avance: 190 },
    ]);
  });

  it('manda al SP el legajo sin ceros y descarta lo que no son dígitos', () => {
    expect(legajoSap(' 00002851 ')).toBe('2851');
    expect(legajoSap('12,34')).toBeNull();
    expect(legajoSap(null)).toBeNull();
  });
});

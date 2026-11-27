import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service';
import { activosAnd } from '../common/utils/productos-activos';
import { PedidosService } from './pedidos.service';
import type { ServiceLayerService } from './service-layer.service';
import type { PedidoDetalle } from './interfaces/pedido.interface';
import { aCreditoCliente } from './utils/credito-cliente';
import { armarLineas, lineaDeGrupo, whereLinea } from './utils/lineas-pedido';

// campo_categoria como la deja la migración: tres pestañas propias (Modo I).
const CATEGORIAS = [
  { id: 1, nombre_categoria: 'Hamburguesas', ItemGroupCode: 144, Modo: 'I' },
  { id: 2, nombre_categoria: 'Embutidos', ItemGroupCode: 145, Modo: 'I' },
  { id: 3, nombre_categoria: 'Pollo', ItemGroupCode: 241, Modo: 'I' },
];
const LINEAS = armarLineas(CATEGORIAS);
const categoriaCampo = () => ({
  findMany: jest.fn().mockResolvedValue(CATEGORIAS),
});

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

const sinServiceLayer = {
  crearOrden: jest.fn(),
} as unknown as ServiceLayerService;

describe('lineas de pedido', () => {
  it('arma una pestaña por categoría Modo I, en orden, y Otros al final', () => {
    expect(
      armarLineas([
        ...CATEGORIAS,
        // G va en Otros; un grupo repetido o sin grupo no suma pestaña.
        { id: 4, nombre_categoria: 'Papas', ItemGroupCode: 143, Modo: 'G' },
        { id: 5, nombre_categoria: 'Repetida', ItemGroupCode: 144, Modo: 'I' },
        {
          id: 6,
          nombre_categoria: 'Sin grupo',
          ItemGroupCode: null,
          Modo: 'I',
        },
      ]).map((l) => l.nombre),
    ).toEqual(['Hamburguesas', 'Embutidos', 'Pollo', 'Otros']);
    expect(armarLineas([])).toEqual([
      { id: 'resto', nombre: 'Otros', grupo: null },
    ]);
  });

  it('ubica cada grupo de OITM en su pestaña y el resto en Otros', () => {
    expect(lineaDeGrupo(LINEAS, 144)).toBe('1');
    expect(lineaDeGrupo(LINEAS, 241)).toBe('3');
    expect(lineaDeGrupo(LINEAS, 143)).toBe('resto');
    expect(lineaDeGrupo(LINEAS, null)).toBe('resto');
    expect(whereLinea(LINEAS, '2')).toEqual({ itmsgrpcode: 145 });
    expect(whereLinea(LINEAS, 'resto')).toEqual({
      OR: [{ itmsgrpcode: null }, { itmsgrpcode: { notIn: [144, 145, 241] } }],
    });
    expect(() => whereLinea(LINEAS, 'hamburguesas')).toThrow(
      'Línea de productos inválida',
    );
  });
});

describe('PedidosService.copiar', () => {
  const prisma = {
    usuario: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue({
        empresaId: 2,
        nombreLogin: 'vendedor',
        celular: '+595991188620',
        ERP_Sucursal: 3,
        ERP_CanalVenta: '2',
        ERP_CodigoAlmacen: null,
        ERP_CodUsuarioSap: '220',
      }),
    },
    socioNegocio: {
      findFirst: jest.fn().mockResolvedValue({
        CardCode: 'C0001',
        CardName: 'Despensa Don Tito',
        ListNum: 3,
      }),
    },
    categoriaCampo: categoriaCampo(),
    producto: {
      findMany: jest.fn().mockResolvedValue([
        {
          itemcode: 'H1',
          itemname: 'Hamburguesa clásica',
          itmsgrpcode: 144,
          almacen: null,
        },
      ]),
    },
    productoPrecio: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ itemcode: 'H1', price: '3890.000000' }]),
    },
    almacen: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const servicio = new PedidosService(
    prisma as unknown as PrismaService,
    { get: () => undefined } as unknown as ConfigService,
    sinServiceLayer,
  );

  it('suma repetidos, usa el precio de hoy y separa lo que ya no se vende', async () => {
    const copia = await servicio.copiar(7, {
      cardCode: 'C0001',
      lineas: [
        { itemCode: 'H1', cantidad: 2 },
        { itemCode: 'H1', cantidad: 1.6 },
        { itemCode: 'VIEJO', cantidad: 1 },
      ],
    });
    expect(copia.items).toEqual([
      {
        itemCode: 'H1',
        nombre: 'Hamburguesa clásica',
        linea: '1',
        cantidad: 4,
        precio: 3890,
        almacen: null,
      },
    ]);
    expect(copia.noDisponibles).toEqual(['VIEJO']);
    // Activos en SAP y del canal del usuario (U_beas_vg); el almacén no filtra.
    expect(prisma.producto.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          itemcode: { in: ['H1', 'VIEJO'] },
          tipo: '2',
          AND: activosAnd,
        },
      }),
    );
    // Solo un cliente de su cartera (tbl_ocrd.SlpCode = Código Vendedor).
    expect(prisma.socioNegocio.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- matcher de jest
        where: expect.objectContaining({
          CardCode: 'C0001',
          SlpCode: { in: [220] },
        }),
      }),
    );
  });
});

describe('PedidosService con organigrama', () => {
  // Jefe (7, sin código ni canal) → supervisor (8, 220, canal 1) → repositor (9, 330, canal 2).
  const usuario = {
    findUnique: jest.fn().mockResolvedValue({
      id: 7,
      empresaId: 2,
      nombreLogin: 'jefe',
      celular: null,
      ERP_Sucursal: null,
      ERP_CanalVenta: null,
      ERP_CodUsuarioSap: null,
    }),
    findMany: jest.fn(
      ({ where }: { where: { superiorId?: { in: number[] } } }) => {
        const nivel = where.superiorId?.in[0];
        if (nivel === 7) return Promise.resolve([{ id: 8 }]);
        if (nivel === 8) return Promise.resolve([{ id: 9 }]);
        if (nivel !== undefined) return Promise.resolve([]);
        return Promise.resolve([
          {
            id: 8,
            ERP_CodUsuarioSap: '220',
            ERP_CanalVenta: '1',
            ERP_Sucursal: 3,
          },
          {
            id: 9,
            ERP_CodUsuarioSap: '330',
            ERP_CanalVenta: '2',
            ERP_Sucursal: 3,
          },
        ]);
      },
    ),
  };
  const prisma = {
    usuario,
    socioNegocio: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue({
        SlpCode: 330,
        CardCode: 'C0002',
        CardName: 'Almacén del repositor',
        ListNum: 3,
      }),
    },
    categoriaCampo: categoriaCampo(),
    producto: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
    },
    productoPrecio: { findMany: jest.fn().mockResolvedValue([]) },
    almacen: { findMany: jest.fn().mockResolvedValue([]) },
    // Locales de su jornada en el período (agenda de Itinerario).
    $queryRaw: jest
      .fn()
      .mockResolvedValue([
        { CardCode: 'C0001' },
        { CardCode: 'C0002' },
        { CardCode: 'C0003' },
      ]),
    pedido: {
      aggregate: jest
        .fn()
        .mockResolvedValue({ _count: 3, _sum: { total: '150000.000000' } }),
      groupBy: jest
        .fn()
        .mockResolvedValue([{ cardCode: 'C0001' }, { cardCode: 'C0002' }]),
    },
  };
  const servicio = new PedidosService(
    prisma as unknown as PrismaService,
    { get: () => undefined } as unknown as ConfigService,
    sinServiceLayer,
  );

  it('resume los pedidos del período de toda su cadena y los clientes de su jornada', async () => {
    await expect(
      servicio.resumen(7, { desde: '2026-11-01', hasta: '2026-11-25' }),
    ).resolves.toEqual({
      pedidos: 3,
      monto: 150000,
      clientesConPedido: 2,
      clientesJornada: 3,
    });
    const where = {
      empresaId: 2,
      usuarioId: { in: [7, 8, 9] },
      // Días de Asunción (UTC-3), el último incluido.
      createdAt: {
        gte: new Date('2026-11-01T03:00:00Z'),
        lt: new Date('2026-11-26T03:00:00Z'),
      },
    };
    expect(prisma.pedido.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({ where }),
    );
    // Clientes: solo los locales de su jornada (agenda de Itinerario).
    expect(prisma.pedido.groupBy).toHaveBeenCalledWith({
      by: ['cardCode'],
      where: { ...where, cardCode: { in: ['C0001', 'C0002', 'C0003'] } },
    });
  });

  it('detalla los clientes de su jornada con pedido (el más reciente primero) y sin pedido', async () => {
    const periodo = { desde: '2026-11-01', hasta: '2026-11-25' };
    const grupo = (cardCode: string, nombre: string, dia: string) => ({
      cardCode,
      _count: { _all: 2 },
      _sum: { total: '5000.000000' },
      _max: { createdAt: new Date(`${dia}T12:00:00Z`), clienteNombre: nombre },
    });
    prisma.pedido.groupBy.mockResolvedValueOnce([
      grupo('C0001', 'Viejo', '2026-11-20'),
      grupo('C0002', 'Nuevo', '2026-11-24'),
    ]);
    const con = await servicio.clientesResumen(7, { ...periodo, con: 'si' });
    expect(con.total).toBe(2);
    expect(con.items[0]).toEqual({
      cardCode: 'C0002',
      nombre: 'Nuevo',
      pedidos: 2,
      monto: 5000,
      ultimo: '2026-11-24T12:00:00.000Z',
    });

    prisma.pedido.groupBy.mockResolvedValueOnce([
      grupo('C0002', 'Nuevo', '2026-11-24'),
    ]);
    prisma.socioNegocio.findMany.mockResolvedValueOnce([
      { CardCode: 'C0001', CardName: 'Sin pedido' },
      { CardCode: 'C0003', CardName: 'Otro sin pedido' },
    ]);
    const sin = await servicio.clientesResumen(7, { ...periodo, con: 'no' });
    expect(sin.total).toBe(2);
    expect(sin.items[0]).toEqual({
      cardCode: 'C0001',
      nombre: 'Sin pedido',
      pedidos: 0,
      monto: 0,
      ultimo: null,
    });
    expect(prisma.socioNegocio.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { empresaId: 2, CardCode: { in: ['C0001', 'C0003'] } },
      }),
    );
  });

  it('ve los clientes de toda su cadena y los artículos del canal del vendedor del cliente', async () => {
    await servicio.clientes(7, {});
    expect(prisma.socioNegocio.count).toHaveBeenCalledWith({
      where: { empresaId: 2, CardType: 'C', SlpCode: { in: [220, 330] } },
    });
    await servicio.productos(7, { cardCode: 'C0002', linea: '1' });
    // El cliente es del repositor (330): canal 2 y almacenes de su sucursal.
    expect(prisma.producto.count).toHaveBeenCalledWith({
      where: {
        AND: expect.arrayContaining([{ tipo: '2' }]) as unknown,
      },
    });
    expect(prisma.almacen.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { empresaId: 2, Location: 3, GlobalLocationNumber: '2' },
      }),
    );
  });
});

describe('PedidosService.crear', () => {
  beforeEach(() =>
    jest.useFakeTimers().setSystemTime(new Date('2026-11-03T10:00:00-03:00')),
  );
  afterEach(() => jest.useRealTimers());

  function preparar(sapApiUrl?: string) {
    const tx = {
      usuario: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue({
          empresaId: 2,
          nombreLogin: 'vendedor',
          celular: '+595991188620',
          ERP_Sucursal: 3,
          ERP_CanalVenta: '2',
          ERP_CodigoAlmacen: null,
        }),
      },
      almacen: {
        findMany: jest.fn().mockResolvedValue([
          {
            WarehouseCode: 'ITG-HAM',
            WarehouseName: 'Hamburguesas',
            AddressName2: 'ITAUGUA',
            Location: 3,
            GlobalLocationNumber: '2',
          },
        ]),
      },
      categoriaCampo: categoriaCampo(),
      campoDocumento: {
        create: jest.fn().mockResolvedValue({ id: 41 }),
        update: jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({}),
      },
      socioNegocio: {
        findFirst: jest.fn().mockResolvedValue({
          CardCode: 'C0001',
          CardName: 'Despensa Don Tito',
          ListNum: 3,
          GroupNum: 5,
        }),
      },
      producto: {
        count: jest.fn().mockResolvedValue(2),
        findMany: jest.fn().mockResolvedValue([
          {
            itemcode: 'H1',
            itemname: 'Hamburguesa clásica',
            itmsgrpcode: 144,
            almacen: 'ITG-HAM',
          },
          {
            itemcode: 'X9',
            itemname: 'Papas bastón',
            itmsgrpcode: 300,
            almacen: 'ITG-HAM',
          },
        ]),
      },
      productoPrecio: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ itemcode: 'H1', price: '3890.000000' }]),
      },
      pedido: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({
          id: 12,
          cardCode: 'C0001',
          clienteNombre: 'Despensa Don Tito',
          fechaEntrega: new Date('2026-11-04T00:00:00.000Z'),
          estado: 'CARGADO',
          total: '38900',
          docNumSap: null,
          createdAt: new Date('2026-11-03T13:00:00.000Z'),
          _count: { lineas: 2 },
          documentos: [],
        }),
      },
    };
    const prisma = {
      ...tx,
      $transaction: (f: (cliente: typeof tx) => unknown) => f(tx),
    };
    const servicio = new PedidosService(
      prisma as unknown as PrismaService,
      { get: () => sapApiUrl } as unknown as ConfigService,
      sinServiceLayer,
    );
    const dto = {
      cardCode: 'C0001',
      fechaEntrega: '2026-11-04',
      lineas: [
        { itemCode: 'H1', cantidad: 10 },
        { itemCode: 'X9', cantidad: 2 },
      ],
    };
    return { prisma, servicio, dto };
  }

  it('toma el precio de la lista del cliente y guarda el pedido en CARGADO', async () => {
    const { prisma, servicio, dto } = preparar();
    const pedido = await servicio.crear(7, dto);
    expect(prisma.productoPrecio.findMany).toHaveBeenCalledWith({
      where: { empresaId: 2, pricelist: 3, itemcode: { in: ['H1', 'X9'] } },
      select: { itemcode: true, price: true },
    });
    expect(prisma.pedido.create.mock.calls[0][0]).toMatchObject({
      data: {
        empresaId: 2,
        usuarioId: 7,
        cardCode: 'C0001',
        listaPrecios: 3,
        condicionPago: 5,
        total: 38900,
        lineas: {
          create: [
            {
              itemCode: 'H1',
              linea: '1',
              precio: 3890,
              total: 38900,
            },
            { itemCode: 'X9', linea: 'resto', precio: null, total: null },
          ],
        },
      },
    });
    expect(pedido).toMatchObject({ numero: 'PV-12', total: 38900 });
  });

  it('el buscador muestra los activos de su canal y dice de qué almacén sale cada uno', async () => {
    const { prisma, servicio } = preparar();
    prisma.almacen.findMany.mockResolvedValue([
      {
        WarehouseCode: 'ITG-HAM',
        WarehouseName: 'Hamburguesas',
        AddressName2: 'ITAUGUA',
        Location: 3,
        GlobalLocationNumber: '2',
      },
      {
        WarehouseCode: 'ITG-EMB',
        WarehouseName: 'Embutidos',
        AddressName2: 'ITAUGUA',
        Location: 3,
        GlobalLocationNumber: '2',
      },
    ]);
    prisma.producto.findMany.mockResolvedValue([
      { itemcode: 'H1', itemname: 'Hamburguesa', almacen: 'ITG-HAM' },
      { itemcode: 'PV14', itemname: 'Besito', almacen: null },
    ]);
    const { items } = await servicio.productos(7, {
      cardCode: 'C0001',
      linea: '2',
    });
    expect(prisma.producto.count).toHaveBeenCalledWith({
      where: {
        AND: [
          ...activosAnd,
          // Solo los que tienen precio en la lista del cliente.
          { itemcode: { in: ['H1'] } },
          { tipo: '2' },
          whereLinea(LINEAS, '2'),
        ],
      },
    });
    expect(items.map((p) => p.almacen)).toEqual(['ITG-HAM', null]);
  });

  it('a un cliente inactivo o congelado en SAP no le carga pedido', async () => {
    for (const estado of [{ validFor: 'N' }, { frozenFor: 'Y' }]) {
      const { prisma, servicio, dto } = preparar();
      prisma.socioNegocio.findFirst.mockResolvedValue({
        CardCode: 'C0001',
        CardName: 'Cliente',
        ListNum: 13,
        validFor: 'Y',
        frozenFor: 'N',
        ...estado,
      });
      await expect(servicio.crear(7, dto)).rejects.toThrow(
        'El cliente está inactivo en SAP',
      );
      expect(prisma.pedido.create).not.toHaveBeenCalled();
    }
  });

  it('guarda el documento de SAP con su id en U_beas_version', async () => {
    const { prisma, servicio, dto } = preparar();
    const { documentos } = await servicio.crear(7, dto);
    expect(prisma.campoDocumento.create).toHaveBeenCalledTimes(1);
    expect(prisma.campoDocumento.update.mock.calls[0][0]).toEqual({
      where: { id: 41 },
      data: { U_beas_version: 'C|595991188620|20261103100000|41' },
    });
    expect(documentos).toEqual([
      expect.objectContaining({
        id: 41,
        enviadoSap: false,
        sap: expect.objectContaining({
          NumAtCard: 'ITAUGUA',
          U_par: 'Hamburguesas',
          Series: null,
          U_beas_version: 'C|595991188620|20261103100000|41',
        }) as unknown,
      }),
    ]);
  });

  it('una sincronización repetida devuelve el pedido ya guardado', async () => {
    const { prisma, servicio, dto } = preparar();
    prisma.pedido.findFirst.mockResolvedValue({
      id: 12,
      cardCode: 'C0001',
      clienteNombre: 'Despensa Don Tito',
      fechaEntrega: new Date('2026-11-04T00:00:00.000Z'),
      estado: 'CARGADO',
      total: '38900',
      docNumSap: null,
      createdAt: new Date('2026-11-03T13:00:00.000Z'),
      _count: { lineas: 0 },
      observaciones: '',
      lineas: [],
      documentos: [],
    });
    const operacionId = '6f1c1c4e-0d6b-4a3e-9a55-111111111111';
    const pedido = await servicio.crear(7, { ...dto, operacionId });
    expect(prisma.pedido.findFirst.mock.calls[0]).toMatchObject([
      { where: { usuarioId: 7, operacionId } },
    ]);
    expect(pedido.numero).toBe('PV-12');
    expect(prisma.pedido.create).not.toHaveBeenCalled();
  });

  it('no guarda el pedido de un cliente inhabilitado en SAP', async () => {
    const { prisma, servicio, dto } = preparar('http://sap.test');
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 201,
      text: () =>
        Promise.resolve(
          JSON.stringify([
            {
              Estado: 'INHABILITADO',
              MotivoInhabilitado:
                'Factura pendiente con 12 dias desde su vencimiento',
              CantidadFacturasPendientes: 1,
              MontoTotalPendiente: 'Gs. 90.000',
              FechaFacturaInhabilitante: '22/10/2026',
            },
          ]),
        ),
    } as unknown as Response);
    await expect(servicio.crear(7, dto)).rejects.toThrow(
      'El cliente está inhabilitado en SAP: Factura pendiente con 12 dias desde su vencimiento',
    );
    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://sap.test/execute/procedure',
    );
    expect(prisma.pedido.create).not.toHaveBeenCalled();
    fetchMock.mockRestore();
  });

  it('no guarda con entrega para hoy ni con productos que no están activos', async () => {
    const { prisma, servicio, dto } = preparar();
    await expect(
      servicio.crear(7, { ...dto, fechaEntrega: '2026-11-03' }),
    ).rejects.toThrow('La entrega tiene que ser desde mañana');
    prisma.producto.findMany.mockResolvedValue([
      { itemcode: 'H1', itemname: 'Hamburguesa clásica', itmsgrpcode: 144 },
    ]);
    await expect(servicio.crear(7, dto)).rejects.toThrow(
      'Productos no disponibles: X9',
    );
    expect(prisma.pedido.create).not.toHaveBeenCalled();
  });
});

describe('PedidosService.enviarDocumento', () => {
  function preparar(cambios: object = {}) {
    const fila = {
      id: 41,
      enviadoSap: false,
      DocNum: null,
      empresaId: 2,
      pedidoId: 12,
      DocDate: new Date('2026-11-03T00:00:00.000Z'),
      DocDueDate: new Date('2026-11-05T00:00:00.000Z'),
      DocRate: '1',
      CardCode: 'C1',
      lineas: [
        { LineNum: 0, ItemCode: 'H1', Quantity: 1, WarehouseCode: 'ITG-HAM' },
      ],
      ...cambios,
    };
    const tx = {
      campoDocumento: {
        findFirst: jest.fn(({ where }: { where: { id: number } }) =>
          Promise.resolve({ ...fila, id: where.id }),
        ),
        update: jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({}),
        count: jest.fn().mockResolvedValue(0),
      },
      empresa: {
        findUnique: jest.fn().mockResolvedValue({
          sapEsquema: 'FG_DESARROLLO',
          sapUsuario: 'comercia',
          sapContrasenia: 'clave',
        }),
      },
      pedido: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({}),
      },
      pedidoLinea: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ itemCode: 'H1', nombre: 'Hamburguesa' }]),
      },
    };
    const prisma = {
      ...tx,
      pedido: { ...tx.pedido, findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: (f: (cliente: typeof tx) => unknown) => f(tx),
    };
    const crearOrden = jest
      .fn<Promise<unknown>, [unknown, Record<string, unknown>]>()
      .mockResolvedValue({ DocEntry: 9, DocNum: 700 });
    const crearOrdenes = jest
      .fn<Promise<unknown>, [unknown, Record<string, unknown>[]]>()
      .mockImplementation((_c, ordenes) =>
        Promise.resolve(
          ordenes.map((_o, i) => ({ DocEntry: 9 + i, DocNum: 700 + i })),
        ),
      );
    const servicio = new PedidosService(
      prisma as unknown as PrismaService,
      { get: () => undefined } as unknown as ConfigService,
      { crearOrden, crearOrdenes } as unknown as ServiceLayerService,
    );
    return { tx, crearOrden, crearOrdenes, servicio };
  }

  const pedidoCon = (...ids: number[]) =>
    ({
      id: 12,
      documentos: ids.map((id) => ({ id, enviadoSap: false })),
    }) as unknown as PedidoDetalle;
  const enviarPedido = (s: PedidosService, p: PedidoDetalle) =>
    (
      s as unknown as {
        enviarPedido: (u: number, p: PedidoDetalle) => Promise<PedidoDetalle>;
      }
    ).enviarPedido(7, p);

  it('manda las órdenes del pedido juntas en un $batch con un solo login', async () => {
    const { tx, crearOrden, crearOrdenes, servicio } = preparar();
    const p = await enviarPedido(servicio, pedidoCon(41, 42, 43));
    expect(crearOrden).not.toHaveBeenCalled();
    expect(crearOrdenes).toHaveBeenCalledTimes(1);
    expect(crearOrdenes.mock.calls[0][0]).toEqual({
      esquema: 'FG_DESARROLLO',
      usuario: 'comercia',
      contrasenia: 'clave',
    });
    expect(crearOrdenes.mock.calls[0][1]).toHaveLength(3);
    // Cada documento queda con el DocNum y el DocEntry de su posición en el lote.
    expect(tx.campoDocumento.update.mock.calls.map(([a]) => a)).toEqual([
      {
        where: { id: 41 },
        data: { enviadoSap: true, DocNum: 700, DocEntry: 9 },
      },
      {
        where: { id: 42 },
        data: { enviadoSap: true, DocNum: 701, DocEntry: 10 },
      },
      {
        where: { id: 43 },
        data: { enviadoSap: true, DocNum: 702, DocEntry: 11 },
      },
    ]);
    expect(tx.pedido.update).toHaveBeenCalledWith({
      where: { id: 12 },
      data: { estado: 'MIGRADO' },
    });
    expect(p.documentos.every((d) => !d.errorSap)).toBe(true);
  });

  it('si SAP rechaza el lote, no queda ninguna enviada y todas tienen el motivo', async () => {
    const { tx, crearOrdenes, servicio } = preparar();
    crearOrdenes.mockRejectedValue(new Error('SAP: Invalid item'));
    const p = await enviarPedido(servicio, pedidoCon(41, 42));
    expect(tx.campoDocumento.update).not.toHaveBeenCalled();
    expect(p.documentos.map((d) => d.errorSap)).toEqual([
      'SAP: Invalid item',
      'SAP: Invalid item',
    ]);
  });

  it('con una sola orden usa el envío suelto', async () => {
    const { crearOrden, crearOrdenes, servicio } = preparar();
    await enviarPedido(servicio, pedidoCon(41));
    expect(crearOrden).toHaveBeenCalledTimes(1);
    expect(crearOrdenes).not.toHaveBeenCalled();
  });

  it('usa los datos de la empresa y lo marca enviado con su número', async () => {
    const { tx, crearOrden, servicio } = preparar();
    await expect(servicio.enviarDocumento(7, 41)).resolves.toMatchObject({
      enviadoSap: true,
      docNum: 700,
    });
    expect(tx.campoDocumento.findFirst.mock.calls[0]).toMatchObject([
      { where: { id: 41, usuarioId: 7 } },
    ]);
    expect(crearOrden.mock.calls[0][0]).toEqual({
      esquema: 'FG_DESARROLLO',
      usuario: 'comercia',
      contrasenia: 'clave',
    });
    expect(crearOrden.mock.calls[0][1]).not.toHaveProperty('DocNum');
    expect(crearOrden.mock.calls[0][1]).not.toHaveProperty('pedidoId');
    expect(tx.campoDocumento.update.mock.calls[0][0]).toEqual({
      where: { id: 41 },
      data: { enviadoSap: true, DocNum: 700, DocEntry: 9 },
    });
    expect(tx.pedido.update.mock.calls[0][0]).toEqual({
      where: { id: 12 },
      data: { estado: 'MIGRADO' },
    });
  });

  it('si SAP falla sigue sin enviar', async () => {
    const { tx, crearOrden, servicio } = preparar();
    crearOrden.mockRejectedValue(new Error('SAP: Invalid item'));
    await expect(servicio.enviarDocumento(7, 41)).rejects.toThrow(
      'SAP: Invalid item',
    );
    expect(tx.campoDocumento.update).not.toHaveBeenCalled();
  });

  it('no reenvía uno enviado ni manda líneas sin almacén', async () => {
    const enviado = preparar({ enviadoSap: true, DocNum: 700 });
    await expect(
      enviado.servicio.enviarDocumento(7, 41),
    ).resolves.toMatchObject({ docNum: 700 });
    expect(enviado.crearOrden).not.toHaveBeenCalled();
    const sinAlmacen = preparar({
      lineas: [{ LineNum: 0, ItemCode: 'H1', Quantity: 1, WarehouseCode: '' }],
    });
    await expect(sinAlmacen.servicio.enviarDocumento(7, 41)).rejects.toThrow(
      'Productos sin almacén: H1 (Hamburguesa)',
    );
    expect(sinAlmacen.crearOrden).not.toHaveBeenCalled();
  });
});

describe('PedidosService.eliminar', () => {
  function preparar(borrados: number, existentes: number) {
    const pedido = {
      deleteMany: jest
        .fn<Promise<unknown>, [unknown]>()
        .mockResolvedValue({ count: borrados }),
      count: jest.fn().mockResolvedValue(existentes),
    };
    const servicio = new PedidosService(
      { pedido } as unknown as PrismaService,
      { get: () => undefined } as unknown as ConfigService,
      sinServiceLayer,
    );
    return { pedido, servicio };
  }

  it('borra solo si es propio y no llegó a SAP', async () => {
    const { pedido, servicio } = preparar(1, 1);
    await servicio.eliminar(7, 12);
    expect(pedido.deleteMany.mock.calls[0][0]).toEqual({
      where: {
        id: 12,
        usuarioId: 7,
        estado: 'CARGADO',
        docNumSap: null,
        documentos: { none: { enviadoSap: true } },
      },
    });
  });

  it('rechaza el enviado y no revela el ajeno', async () => {
    await expect(preparar(0, 1).servicio.eliminar(7, 12)).rejects.toThrow(
      'Un pedido enviado a SAP no se puede eliminar',
    );
    await expect(preparar(0, 0).servicio.eliminar(7, 12)).rejects.toThrow(
      'Pedido no encontrado',
    );
  });
});

describe('PedidosService.editarDocumento', () => {
  beforeEach(() =>
    jest.useFakeTimers().setSystemTime(new Date('2026-11-03T10:00:00-03:00')),
  );
  afterEach(() => jest.useRealTimers());

  function preparar(enviadoSap = false) {
    const tx = {
      campoDocumento: {
        findFirst: jest.fn().mockResolvedValue({
          pedidoId: 12,
          enviadoSap,
          Comments: 'Migrado por Comercia el 03/11/2026 10:00\nViejo',
          lineas: [
            { ItemCode: 'H1', WarehouseCode: 'ITG-HAM' },
            { ItemCode: 'H2', WarehouseCode: 'ITG-HAM' },
          ],
        }),
        update: jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({
          id: 41,
          enviadoSap: false,
          DocDate: new Date('2026-11-03T00:00:00.000Z'),
          DocDueDate: new Date('2026-11-05T00:00:00.000Z'),
          DocRate: '1',
          lineas: [],
        }),
      },
      campoDocumentoLinea: { deleteMany: jest.fn().mockResolvedValue({}) },
      pedidoLinea: {
        deleteMany: jest
          .fn<Promise<unknown>, [unknown]>()
          .mockResolvedValue({}),
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 5, itemCode: 'H1', precio: '100' }]),
        update: jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({}),
        aggregate: jest.fn().mockResolvedValue({ _sum: { total: 300 } }),
      },
      pedido: {
        update: jest.fn<Promise<unknown>, [unknown]>().mockResolvedValue({}),
      },
    };
    const prisma = {
      ...tx,
      $transaction: (f: (cliente: typeof tx) => unknown) => f(tx),
    };
    const servicio = new PedidosService(
      prisma as unknown as PrismaService,
      { get: () => undefined } as unknown as ConfigService,
      sinServiceLayer,
    );
    return { tx, servicio };
  }

  const dto = {
    DocDueDate: '2026-11-05',
    Comments: ' Cambio ',
    lineas: [{ ItemCode: 'H1', Quantity: 3 }],
  };

  it('quita lo que no viene, renumera y mantiene el total del pedido', async () => {
    const { tx, servicio } = preparar();
    await servicio.editarDocumento(7, 41, dto);
    expect(tx.campoDocumento.findFirst.mock.calls[0]).toMatchObject([
      { where: { id: 41, usuarioId: 7 } },
    ]);
    expect(tx.campoDocumento.update.mock.calls[0][0]).toMatchObject({
      data: {
        Comments: 'Migrado por Comercia el 03/11/2026 10:00\nCambio',
        lineas: {
          create: [
            {
              LineNum: 0,
              ItemCode: 'H1',
              Quantity: 3,
              WarehouseCode: 'ITG-HAM',
            },
          ],
        },
      },
    });
    expect(tx.pedidoLinea.deleteMany.mock.calls[0][0]).toEqual({
      where: { pedidoId: 12, itemCode: { in: ['H2'] } },
    });
    expect(tx.pedidoLinea.update.mock.calls[0][0]).toEqual({
      where: { id: 5 },
      data: { cantidad: 3, total: 300 },
    });
    expect(tx.pedido.update.mock.calls[0][0]).toEqual({
      where: { id: 12 },
      data: { total: 300 },
    });
  });

  it('no edita uno ya enviado ni agrega productos ajenos', async () => {
    await expect(
      preparar(true).servicio.editarDocumento(7, 41, dto),
    ).rejects.toThrow('El documento ya se envió a SAP');
    await expect(
      preparar().servicio.editarDocumento(7, 41, {
        ...dto,
        lineas: [{ ItemCode: 'Z9', Quantity: 1 }],
      }),
    ).rejects.toThrow('Los productos no corresponden a este documento');
  });
});

describe('PedidosService facturas de SAP', () => {
  const factura = {
    DocEntry: 501,
    DocNum: 18311,
    Fecha: '02/10/2026',
    MontoTotal: 'GS 191.780',
  };
  const linea = {
    'ID Articulo': 'H1',
    'Nombre Articulo': 'Hamburguesa clásica ',
    'Precio Unitario': 'GS 3.890',
    Cantidad: 12,
    'Precio Total': 'GS 46.680',
    Almacen: '01',
  };
  const sap = (filas: unknown) =>
    ({
      ok: true,
      status: 201,
      text: () => Promise.resolve(JSON.stringify(filas)),
    }) as unknown as Response;

  function preparar() {
    const prisma = {
      usuario: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue({ empresaId: 2 }),
      },
      socioNegocio: {
        findFirst: jest.fn().mockResolvedValue({ CardCode: 'C0001' }),
      },
    };
    const servicio = new PedidosService(
      prisma as unknown as PrismaService,
      { get: () => 'http://sap.test' } as unknown as ConfigService,
      sinServiceLayer,
    );
    return { prisma, servicio };
  }
  afterEach(() => jest.restoreAllMocks());
  const cuerpo = (llamada: Parameters<typeof fetch>) =>
    JSON.parse(llamada[1]?.body as string) as unknown;

  it('devuelve las facturas del cliente de la empresa con DTO mínimo', async () => {
    const { prisma, servicio } = preparar();
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(sap([factura]));
    await expect(servicio.facturas(7, 'C0001')).resolves.toEqual([
      {
        docEntry: 501,
        docNum: 18311,
        fecha: '02/10/2026',
        montoTotal: 'GS 191.780',
      },
    ]);
    expect(prisma.socioNegocio.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- matcher de jest
        where: expect.objectContaining({ empresaId: 2, CardCode: 'C0001' }),
      }),
    );
    expect(cuerpo(fetchMock.mock.calls[0])).toMatchObject({
      procedureName: 'SP_ULTIMAS_4_FACTURAS_CLIENTE',
      params: ['C0001'],
    });
  });

  it('no consulta SAP para un cliente fuera de la empresa', async () => {
    const { prisma, servicio } = preparar();
    prisma.socioNegocio.findFirst.mockResolvedValue(null);
    const fetchMock = jest.spyOn(global, 'fetch');
    await expect(servicio.facturas(7, 'OTRO')).rejects.toThrow(
      'Cliente no disponible',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('da el detalle solo de una factura del cliente', async () => {
    const { servicio } = preparar();
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(sap([factura]))
      .mockResolvedValueOnce(sap([linea]))
      .mockResolvedValueOnce(sap([factura]));
    await expect(servicio.detalleFactura(7, 'C0001', 501)).resolves.toEqual([
      {
        itemCode: 'H1',
        nombre: 'Hamburguesa clásica',
        cantidad: 12,
        precioUnitario: 'GS 3.890',
        precioTotal: 'GS 46.680',
      },
    ]);
    expect(cuerpo(fetchMock.mock.calls[1])).toMatchObject({
      procedureName: 'SP_DETALLE_FACTURA_CLIENTE',
      params: [501],
    });
    await expect(servicio.detalleFactura(7, 'C0001', 999)).rejects.toThrow(
      'Factura no disponible',
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('responde 503 si SAP no contesta', async () => {
    const { servicio } = preparar();
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'));
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    await expect(servicio.facturas(7, 'C0001')).rejects.toThrow(
      'No se pudieron consultar las facturas en SAP',
    );
  });
});

describe('estado de crédito en SAP', () => {
  const fila = {
    CodigoCliente: 'C0001',
    Moneda: 'GS',
    CantidadFacturasPendientes: 2,
    MontoTotalPendiente: 'Gs. 150.000',
    Estado: 'HABILITADO' as const,
    MotivoInhabilitado: '',
    FechaFacturaInhabilitante: null,
  };

  it('une las monedas: una inhabilitada inhabilita al cliente', () => {
    expect(
      aCreditoCliente([
        fila,
        {
          ...fila,
          Moneda: 'USD',
          CantidadFacturasPendientes: 1,
          MontoTotalPendiente: 'USD 20,00',
          Estado: 'INHABILITADO',
          MotivoInhabilitado:
            'Factura pendiente con 15 dias desde su vencimiento',
          FechaFacturaInhabilitante: '18/10/2026',
        },
      ]),
    ).toEqual({
      habilitado: false,
      motivo: 'Factura pendiente con 15 dias desde su vencimiento',
      facturasPendientes: 3,
      montosPendientes: ['Gs. 150.000', 'USD 20,00'],
      fechaFacturaInhabilitante: '18/10/2026',
    });
  });
});

describe('PedidosService.listar', () => {
  it('filtra por estado y por días completos de Asunción, solo lo propio', async () => {
    const prisma = {
      usuario: { findUnique: jest.fn().mockResolvedValue({ empresaId: 2 }) },
      pedido: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    const servicio = new PedidosService(
      prisma as unknown as PrismaService,
      { get: () => 'http://sap.test' } as unknown as ConfigService,
      sinServiceLayer,
    );
    await servicio.listar(7, {
      desde: '2026-11-09',
      hasta: '2026-11-10',
      estado: 'MIGRADO',
    });
    expect(prisma.pedido.count).toHaveBeenCalledWith({
      where: {
        empresaId: 2,
        usuarioId: 7,
        estado: 'MIGRADO',
        createdAt: {
          gte: new Date('2026-11-09T03:00:00.000Z'),
          lt: new Date('2026-11-11T03:00:00.000Z'),
        },
      },
    });
  });
});

describe('PedidosService.marcarFacturaSap', () => {
  function preparar(doc: object | null, faltan: number, estado: string) {
    const tx = {
      campoDocumento: {
        findFirst: jest.fn().mockResolvedValue(doc),
        update: jest.fn().mockResolvedValue({}),
        count: jest.fn().mockResolvedValue(faltan),
      },
      pedido: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 12, estado }),
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    const servicio = new PedidosService(
      {
        $transaction: (f: (c: typeof tx) => unknown) => f(tx),
      } as unknown as PrismaService,
      { get: () => undefined } as unknown as ConfigService,
      sinServiceLayer,
    );
    return { tx, servicio };
  }

  it('un DocEntry que no es de la empresa responde no encontrado', async () => {
    const { tx, servicio } = preparar(null, 0, 'MIGRADO');
    await expect(servicio.marcarFacturaSap(2, 999, true)).rejects.toThrow(
      'Documento no encontrado',
    );
    expect(tx.campoDocumento.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { empresaId: 2, DocEntry: 999 } }),
    );
    expect(tx.campoDocumento.update).not.toHaveBeenCalled();
  });

  it('con todas sus órdenes facturadas el pedido pasa de Migrado a Facturado', async () => {
    const { tx, servicio } = preparar({ id: 41, pedidoId: 12 }, 0, 'FACTURADO');
    await expect(servicio.marcarFacturaSap(2, 9, true)).resolves.toEqual({
      ok: true,
      docEntry: 9,
      facturaSap: true,
      pedido: { id: 12, numero: 'PV-12', estado: 'FACTURADO' },
    });
    expect(tx.campoDocumento.update).toHaveBeenCalledWith({
      where: { id: 41 },
      data: { facturaSap: true },
    });
    expect(tx.pedido.updateMany).toHaveBeenCalledWith({
      where: { id: 12, estado: 'MIGRADO' },
      data: { estado: 'FACTURADO' },
    });
  });

  it('si falta facturar otra orden del pedido, sigue Migrado', async () => {
    const { tx, servicio } = preparar({ id: 41, pedidoId: 12 }, 1, 'MIGRADO');
    await servicio.marcarFacturaSap(2, 9, true);
    expect(tx.campoDocumento.update).toHaveBeenCalled();
    expect(tx.pedido.updateMany).not.toHaveBeenCalled();
  });

  it('anular la factura devuelve el pedido a Migrado', async () => {
    const { tx, servicio } = preparar({ id: 41, pedidoId: 12 }, 1, 'MIGRADO');
    await servicio.marcarFacturaSap(2, 9, false);
    expect(tx.pedido.updateMany).toHaveBeenCalledWith({
      where: { id: 12, estado: 'FACTURADO' },
      data: { estado: 'MIGRADO' },
    });
  });
});

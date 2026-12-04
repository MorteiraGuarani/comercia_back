import { ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import type { AccesoPlataformaService } from '../plataforma/acceso-plataforma.service';
import type { AuditoriaService } from '../common/auditoria/auditoria.service';
import { AuditoriaRrhhService } from './auditoria-rrhh.service';
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ListarAuditoriaRrhhDto } from './dto/auditoria-rrhh.dto';

jest.mock('../prisma/prisma.service', () => ({ PrismaService: class {} }));

describe('Recursos humanos · Auditoría', () => {
  const prisma = {
    usuario: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    rol: { findMany: jest.fn() },
    equipoCampo: { findMany: jest.fn() },
    empresa: { findMany: jest.fn() },
  };
  const acceso = { exigirAccesoPagina: jest.fn() };
  const auditoria = { consultar: jest.fn() };
  const servicio = new AuditoriaRrhhService(
    prisma as unknown as PrismaService,
    acceso as unknown as AccesoPlataformaService,
    auditoria as unknown as AuditoriaService,
  );
  const rrhh = {
    empresaId: 2,
    isActive: true,
    esSuperadmin: false,
    rol: { esAdminTi: false },
  };
  const where = () =>
    (auditoria.consultar.mock.calls[0] as [Record<string, unknown>])[0];

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.usuario.findUnique.mockResolvedValue(rrhh);
    auditoria.consultar.mockResolvedValue({ items: [], total: 0 });
  });

  it('RRHH ve su empresa con la página; sin ella o en otra empresa, 403', async () => {
    await servicio.listar(1, {});
    expect(acceso.exigirAccesoPagina).toHaveBeenCalledWith(
      1,
      'rrhh',
      'auditoria',
    );
    expect(where()).toMatchObject({
      empresaId: 2,
      entidad: {
        in: expect.arrayContaining([
          'Asignación',
          'Horario',
          'Usuario',
        ]) as unknown,
      },
    });
    expect((where().entidad as { in: string[] }).in).not.toContain('Rol');
    await expect(servicio.listar(1, { empresaId: 3 })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    acceso.exigirAccesoPagina.mockRejectedValue(new ForbiddenException());
    await expect(servicio.listar(1, {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('superadmin elige empresa y Admin TI entra sin la página', async () => {
    prisma.usuario.findUnique.mockResolvedValueOnce({
      ...rrhh,
      esSuperadmin: true,
      rol: null,
    });
    await servicio.listar(1, { empresaId: 3 });
    expect(where()).toMatchObject({ empresaId: 3 });
    prisma.usuario.findUnique.mockResolvedValueOnce({
      ...rrhh,
      rol: { esAdminTi: true },
    });
    await servicio.listar(1, {});
    expect(acceso.exigirAccesoPagina).not.toHaveBeenCalled();
  });

  it('filtra por persona afectada (equipo y rol), por autor y por texto', async () => {
    prisma.usuario.findMany
      .mockResolvedValueOnce([{ id: 5 }, { id: 6 }])
      .mockResolvedValueOnce([{ id: 9 }]);
    await servicio.listar(1, {
      personaIds: [5, 6],
      equipoId: 4,
      rolId: 7,
      autorRolId: 11,
      accion: 'QUITAR',
      entidad: 'Asignación',
      buscar: ' C0001 ',
    });
    expect(prisma.usuario.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          empresaId: 2,
          id: { in: [5, 6] },
          rolId: 7,
          rol: {
            OR: [
              { equipoCampoId: 4 },
              { equiposGestion: { some: { equipoCampoId: 4 } } },
            ],
          },
        },
      }),
    );
    expect(where()).toMatchObject({
      empresaId: 2,
      entidad: 'Asignación',
      accion: 'QUITAR',
      personaIds: { hasSome: [5, 6] },
      usuarioId: { in: [9] },
      OR: expect.arrayContaining([
        { etiqueta: { contains: 'C0001', mode: 'insensitive' } },
      ]) as unknown,
    });
  });

  it('opciones: entidades; empresas solo al superadmin', async () => {
    const r = await servicio.opciones(1);
    expect(r).toMatchObject({ empresaId: 2, empresas: [] });
    expect(r.entidades).toContain('Horario');
    expect(prisma.empresa.findMany).not.toHaveBeenCalled();
  });

  it('personas: paginadas, todas las palabras y rol · inactivo', async () => {
    prisma.usuario.count.mockResolvedValue(1);
    prisma.usuario.findMany.mockResolvedValue([
      {
        id: 5,
        nombre: 'Ana',
        apellido: 'Paz',
        isActive: false,
        rol: { descripcion: 'RRHH' },
      },
    ]);
    const r = await servicio.personas(1, { buscar: ' ana  paz ' });
    expect(r.items).toEqual([
      { id: 5, nombre: 'Ana Paz', descripcion: 'RRHH · inactivo' },
    ]);
    const arg = prisma.usuario.findMany.mock.calls[0] as [
      { where: { empresaId: number; AND: unknown[] } },
    ];
    expect(arg[0].where.empresaId).toBe(2);
    expect(arg[0].where.AND).toHaveLength(2);
  });

  it('personaIds acepta ids separados por coma o repetidos', () => {
    const leer = (personaIds: unknown) => {
      const d = plainToInstance(ListarAuditoriaRrhhDto, { personaIds });
      return validateSync(d).length ? 'inválido' : d.personaIds;
    };
    expect(leer('5, 6')).toEqual([5, 6]);
    expect(leer(['7', '8'])).toEqual([7, 8]);
    expect(leer('5,x')).toBe('inválido');
    expect(leer('0')).toBe('inválido');
  });
});

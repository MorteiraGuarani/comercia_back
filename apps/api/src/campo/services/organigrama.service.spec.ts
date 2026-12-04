import { ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import type { CampoAccesoService } from '../campo-acceso.service';
import { OrganigramaService } from './organigrama.service';

jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../utils/autorizacion', () => ({
  obtenerSubordinadosActivos: jest.fn().mockResolvedValue([5, 6]),
  obtenerEquipoCompleto: jest.fn().mockResolvedValue([99]),
}));

describe('Organigrama: alcance por página', () => {
  const yo = {
    empresaId: 2,
    isActive: true,
    esSuperadmin: false,
    rol: { esAdminTi: false },
    empresa: { organigramaActivo: true },
  };
  const prisma = {
    usuario: { findUnique: jest.fn(), findMany: jest.fn() },
    empresa: { findUnique: jest.fn() },
    visitaCampo: { findMany: jest.fn() },
    asignacionCampo: { groupBy: jest.fn() },
  };
  const acceso = {
    organigramaEmpresa: jest.fn(),
    organigramaRama: jest.fn(),
    gestionar: jest.fn(),
  };
  const servicio = new OrganigramaService(
    prisma as unknown as PrismaService,
    acceso as unknown as CampoAccesoService,
  );
  const idsConsultados = () =>
    (
      prisma.usuario.findMany.mock.calls[0] as [
        { where: { id?: { in: number[] } } },
      ]
    )[0].where.id;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.usuario.findUnique.mockResolvedValue(yo);
    prisma.usuario.findMany.mockResolvedValue([]);
    prisma.empresa.findUnique.mockResolvedValue({ id: 2, nombre: 'Demo' });
    prisma.visitaCampo.findMany.mockResolvedValue([]);
    prisma.asignacionCampo.groupBy.mockResolvedValue([]);
    acceso.organigramaEmpresa.mockResolvedValue(null);
    acceso.organigramaRama.mockResolvedValue(null);
  });

  it('Administración · Organigrama ve solo su rama, sin los equipos que gestiona', async () => {
    acceso.organigramaRama.mockResolvedValue({ id: 1, empresaId: 2 });
    const r = await servicio.organigrama(1, {});
    expect(idsConsultados()).toEqual({ in: [1, 5, 6] });
    expect(r.raizId).toBe(1);
    expect(acceso.gestionar).not.toHaveBeenCalled();
  });

  it('RRHH ve toda la empresa', async () => {
    acceso.organigramaEmpresa.mockResolvedValue({ id: 1, empresaId: 2 });
    const r = await servicio.organigrama(1, {});
    expect(idsConsultados()).toBeUndefined();
    expect(r.raizId).toBeNull();
    await expect(
      servicio.organigrama(1, { empresaId: 3 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('con el organigrama apagado en la empresa responde 403', async () => {
    prisma.usuario.findUnique.mockResolvedValue({
      ...yo,
      empresa: { organigramaActivo: false },
    });
    await expect(servicio.organigrama(1, {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(acceso.organigramaEmpresa).not.toHaveBeenCalled();
  });
});

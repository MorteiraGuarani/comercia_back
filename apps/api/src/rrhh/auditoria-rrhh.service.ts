import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AccesoPlataformaService } from '../plataforma/acceso-plataforma.service';
import { AuditoriaService } from '../common/auditoria/auditoria.service';
import { ENTIDADES_AUDITORIA_RRHH } from '../common/utils/auditoria';
import type { OpcionesAuditoriaRrhh } from '../common/interfaces/auditoria.interface';
import { rangoPaginacion, respuestaPaginada } from '../common/utils/paginacion';
import type {
  ListarAuditoriaRrhhDto,
  PersonasAuditoriaRrhhDto,
} from './dto/auditoria-rrhh.dto';

// Tope de ids al resolver un filtro de personas (equipo, rol, autor).
const LIMITE_PERSONAS = 2000;

/**
 * Recursos humanos · Auditoría: quién asignó o quitó locales, cambió horarios
 * o editó personas de la empresa. Superadmin elige empresa; Admin TI y quien
 * tiene la página (rol RRHH) ven solo la suya.
 */
@Injectable()
export class AuditoriaRrhhService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly acceso: AccesoPlataformaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  private async alcance(usuarioId: number, pedida?: number) {
    const yo = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: {
        empresaId: true,
        isActive: true,
        esSuperadmin: true,
        rol: { select: { esAdminTi: true } },
      },
    });
    if (!yo?.isActive) throw new UnauthorizedException();
    if (yo.esSuperadmin)
      return { empresaId: pedida ?? yo.empresaId, superadmin: true };
    if (!yo.rol?.esAdminTi)
      await this.acceso.exigirAccesoPagina(usuarioId, 'rrhh', 'auditoria');
    if (pedida !== undefined && pedida !== yo.empresaId)
      throw new ForbiddenException('Sin acceso a esa empresa');
    return { empresaId: yo.empresaId, superadmin: false };
  }

  /** Ids de usuarios de la empresa que cumplen el filtro; null si no hay filtro. */
  private async ids(
    empresaId: number,
    filtro: Prisma.UsuarioWhereInput | null,
  ): Promise<number[] | null> {
    if (!filtro) return null;
    const filas = await this.prisma.usuario.findMany({
      where: { empresaId, ...filtro },
      select: { id: true },
      take: LIMITE_PERSONAS,
    });
    return filas.map((f) => f.id);
  }

  async listar(usuarioId: number, q: ListarAuditoriaRrhhDto) {
    const { empresaId } = await this.alcance(usuarioId, q.empresaId);
    const persona: Prisma.UsuarioWhereInput = {
      ...(q.personaIds?.length ? { id: { in: q.personaIds } } : {}),
      ...(q.rolId ? { rolId: q.rolId } : {}),
      ...(q.equipoId
        ? {
            rol: {
              OR: [
                { equipoCampoId: q.equipoId },
                { equiposGestion: { some: { equipoCampoId: q.equipoId } } },
              ],
            },
          }
        : {}),
    };
    const autor: Prisma.UsuarioWhereInput = {
      ...(q.autorId ? { id: q.autorId } : {}),
      ...(q.autorRolId ? { rolId: q.autorRolId } : {}),
    };
    const [personas, autores] = await Promise.all([
      this.ids(empresaId, Object.keys(persona).length ? persona : null),
      this.ids(empresaId, Object.keys(autor).length ? autor : null),
    ]);
    const buscar = q.buscar?.trim();
    const where: Prisma.RegistroAuditoriaWhereInput = {
      empresaId,
      entidad: q.entidad ?? { in: [...ENTIDADES_AUDITORIA_RRHH] },
      ...(q.accion ? { accion: q.accion } : {}),
      ...(q.desde || q.hasta
        ? {
            creadoEn: {
              ...(q.desde ? { gte: new Date(q.desde) } : {}),
              ...(q.hasta ? { lt: new Date(q.hasta) } : {}),
            },
          }
        : {}),
      ...(personas ? { personaIds: { hasSome: personas } } : {}),
      ...(autores ? { usuarioId: { in: autores } } : {}),
      ...(buscar
        ? {
            OR: [
              { etiqueta: { contains: buscar, mode: 'insensitive' } },
              { usuarioNombre: { contains: buscar, mode: 'insensitive' } },
              { entidadId: { contains: buscar, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    return this.auditoria.consultar(where, q);
  }

  /** Valores de los filtros: entidades y, al superadmin, las empresas. */
  async opciones(
    usuarioId: number,
    pedida?: number,
  ): Promise<OpcionesAuditoriaRrhh> {
    const { empresaId, superadmin } = await this.alcance(usuarioId, pedida);
    const empresas = superadmin
      ? await this.prisma.empresa.findMany({
          select: { id: true, nombre: true },
          orderBy: { nombre: 'asc' },
          take: LIMITE_PERSONAS,
        })
      : [];
    return { empresaId, empresas, entidades: ENTIDADES_AUDITORIA_RRHH };
  }

  /** Personas de la empresa para el selector (con inactivas), buscadas por nombre, apellido o legajo. */
  async personas(usuarioId: number, q: PersonasAuditoriaRrhhDto) {
    const { empresaId } = await this.alcance(usuarioId, q.empresaId);
    const terminos = (q.buscar ?? '').trim().split(/\s+/).filter(Boolean);
    const where: Prisma.UsuarioWhereInput = {
      empresaId,
      AND: terminos.slice(0, 5).map((t) => ({
        OR: [
          { nombre: { contains: t, mode: 'insensitive' } },
          { apellido: { contains: t, mode: 'insensitive' } },
          { legajo: { contains: t, mode: 'insensitive' } },
        ],
      })),
    };
    const { skip, take, page, limit } = rangoPaginacion(q);
    const [total, filas] = await Promise.all([
      this.prisma.usuario.count({ where }),
      this.prisma.usuario.findMany({
        where,
        select: {
          id: true,
          nombre: true,
          apellido: true,
          isActive: true,
          rol: { select: { descripcion: true } },
        },
        orderBy: [{ nombre: 'asc' }, { apellido: 'asc' }, { id: 'asc' }],
        skip,
        take,
      }),
    ]);
    return respuestaPaginada(
      filas.map((u) => ({
        id: u.id,
        nombre: `${u.nombre} ${u.apellido}`.trim(),
        descripcion:
          [u.rol?.descripcion, u.isActive ? null : 'inactivo']
            .filter(Boolean)
            .join(' · ') || undefined,
      })),
      total,
      page,
      limit,
    );
  }
}

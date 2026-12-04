"use client";

import { Fragment, useEffect, useState, type FormEvent } from "react";
import { IconoChevronAbajo } from "@/components/campo/ui/iconos-campo";
import { Paginacion } from "@/components/paginacion";
import { SkeletonFilas } from "@/components/skeleton";
import { btnGhost, btnPrimary, errorBox, inputBase, labelBase } from "@/components/ui";
import { useListaCampo } from "@/hooks/use-lista-campo";
import { apiFetch, ApiError } from "@/lib/api";
import type { AccionAuditoria, FiltrosAuditoria, OpcionesAuditoriaRrhh, RegistroAuditoria } from "@/types/auditoria";
import {
  ACCIONES_AUDITORIA,
  consultaAuditoria,
  ENTIDADES_AUDITORIA,
  textoAccion,
  valorAuditoria,
} from "@/utils/auditoria";
import { agregarDiasIso, fechaEnZonaIso, formatoFechaHora } from "@/utils/fechas";

const SIN_FILTROS: FiltrosAuditoria = { desde: "", hasta: "", usuario: "", entidad: "", accion: "" };
const SIN_FILTROS_RRHH: FiltrosAuditoria = {
  ...SIN_FILTROS,
  empresaId: "",
  personaId: "",
  equipoId: "",
  rolId: "",
  autorId: "",
  autorRolId: "",
  buscar: "",
};
// Al cambiar de empresa, lo que depende de ella se vacía.
const DE_EMPRESA = { personaId: "", equipoId: "", rolId: "", autorId: "", autorRolId: "" };

function Elegir({
  texto,
  valor,
  todos,
  opciones,
  onChange,
}: {
  texto: string;
  valor: string;
  todos: string;
  opciones: { valor: string | number; texto: string }[];
  onChange: (valor: string) => void;
}) {
  return (
    <label className={labelBase}>
      {texto}
      <select className={inputBase} value={valor} onChange={(e) => onChange(e.target.value)}>
        <option value="">{todos}</option>
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </label>
  );
}

const ESTILO_ACCION: Record<AccionAuditoria, string> = {
  CREAR:
    "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
  ASIGNAR:
    "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300",
  MODIFICAR:
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300",
  QUITAR:
    "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-900 dark:bg-orange-950/50 dark:text-orange-300",
  ELIMINAR:
    "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300",
};

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus";

function Accion({ r }: { r: RegistroAuditoria }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${ESTILO_ACCION[r.accion] ?? ""}`}
    >
      {textoAccion(r.accion)}
    </span>
  );
}

function Quien({ r }: { r: RegistroAuditoria }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-sm font-semibold text-foreground">{r.usuarioNombre ?? "Sin sesión"}</p>
      <p className="truncate text-[11px] text-muted">{r.usuarioRol ?? "Sin rol"}</p>
    </div>
  );
}

function Entidad({ r }: { r: RegistroAuditoria }) {
  return (
    <div className="min-w-0">
      <p className="break-words text-sm text-foreground">{r.etiqueta ?? `${r.entidad} ${r.entidadId}`}</p>
      <p className="truncate text-[11px] text-muted">
        {[`${r.entidad} #${r.entidadId}`, r.empresaNombre].filter(Boolean).join(" · ")}
      </p>
    </div>
  );
}

/** Antes y después de cada campo que cambió. */
function Cambios({ r, id }: { r: RegistroAuditoria; id: string }) {
  const campos = Object.entries(r.cambios);
  return (
    <div id={id} className="min-w-0 border-t border-line bg-surface-soft px-4 py-3">
      {campos.length ? (
        <dl className="space-y-2">
          {campos.map(([campo, { antes, despues }]) => (
            <div key={campo} className="grid min-w-0 grid-cols-1 gap-1 sm:grid-cols-[minmax(0,12rem)_1fr_1fr] sm:gap-3">
              <dt className="break-words font-mono text-xs font-semibold text-foreground">{campo}</dt>
              <dd className="min-w-0 break-words text-xs text-red-700 dark:text-red-300">
                <span className="text-muted">Antes: </span>
                {valorAuditoria(antes)}
              </dd>
              <dd className="min-w-0 break-words text-xs text-emerald-700 dark:text-emerald-300">
                <span className="text-muted">Después: </span>
                {valorAuditoria(despues)}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-xs text-muted">Sin detalle de campos.</p>
      )}
    </div>
  );
}

/**
 * Quién cambió qué en el backoffice, con el antes y el después. Sin `rrhh`:
 * el Log de Administración (superadmin y Admin TI). Con `rrhh`: Recursos
 * humanos · Auditoría, con filtros por persona afectada, equipo, rol y autor.
 */
export function AuditoriaPanel({ rrhh = false }: { rrhh?: boolean } = {}) {
  // RRHH arranca en el día de hoy; Limpiar vuelve a eso.
  const [vacios] = useState<FiltrosAuditoria>(() => {
    const hoy = fechaEnZonaIso(new Date());
    return rrhh ? { ...SIN_FILTROS_RRHH, desde: hoy, hasta: hoy } : SIN_FILTROS;
  });
  // null: lo decide el ancho (ocultos en mobile, visibles en desktop) hasta que se toque.
  const [verFiltros, setVerFiltros] = useState<boolean | null>(null);
  const [filtros, setFiltros] = useState<FiltrosAuditoria>(vacios);
  const [aplicados, setAplicados] = useState<FiltrosAuditoria>(vacios);
  const [abierto, setAbierto] = useState<number | null>(null);
  const [opciones, setOpciones] = useState<OpcionesAuditoriaRrhh | null>(null);
  const [errorOpciones, setErrorOpciones] = useState<string | null>(null);
  const consulta = consultaAuditoria(aplicados);
  const base = rrhh ? "/rrhh/auditoria" : "/admin/auditoria";
  const lista = useListaCampo<RegistroAuditoria>(`${base}${consulta ? `?${consulta}` : ""}`, 0, rrhh ? 25 : 7);
  const empresaOpciones = filtros.empresaId ?? "";
  useEffect(() => {
    if (!rrhh) return;
    let vigente = true;
    apiFetch<OpcionesAuditoriaRrhh>(`/rrhh/auditoria/opciones${empresaOpciones ? `?empresaId=${empresaOpciones}` : ""}`)
      .then((o) => {
        if (vigente) {
          setOpciones(o);
          setErrorOpciones(null);
        }
      })
      .catch((e: unknown) => {
        if (vigente) setErrorOpciones(e instanceof ApiError ? e.message : "No se pudieron cargar los filtros");
      });
    return () => {
      vigente = false;
    };
  }, [rrhh, empresaOpciones]);
  const personas = (opciones?.personas ?? []).map((p) => ({
    valor: p.id,
    texto: p.activo ? p.nombre : `${p.nombre} (inactivo)`,
  }));
  const roles = (opciones?.roles ?? []).map((r) => ({ valor: r.id, texto: r.descripcion }));
  const cambiar = (c: Partial<FiltrosAuditoria>) => setFiltros((f) => ({ ...f, ...c }));
  const aplicar = (f: FiltrosAuditoria) => {
    setAplicados(f);
    setAbierto(null);
    lista.setPage(1);
    lista.refrescar();
  };
  const buscar = (e: FormEvent) => {
    e.preventDefault();
    aplicar(filtros);
    if (rrhh) setVerFiltros(false);
  };
  const alternar = (id: number) => setAbierto((a) => (a === id ? null : id));
  const periodo = (dias: number) => {
    const hoy = fechaEnZonaIso(new Date());
    cambiar({ desde: agregarDiasIso(hoy, 1 - dias), hasta: hoy });
  };
  const filtrosVisibles =
    verFiltros === null ? "hidden md:grid" : verFiltros ? "grid" : "hidden";

  return (
    <section className="min-w-0 w-full space-y-4" aria-label="Log de auditoría">
      {rrhh ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-controls="auditoria-filtros"
            onClick={() => setVerFiltros((v) => !(v ?? window.matchMedia("(min-width: 768px)").matches))}
            className={`${btnGhost} inline-flex min-h-11 items-center gap-2 whitespace-nowrap`}
          >
            <IconoChevronAbajo
              className={`h-4 w-4 transition-transform ${verFiltros === null ? "md:rotate-180" : verFiltros ? "rotate-180" : ""}`}
            />
            {verFiltros === null ? (
              <>
                <span className="md:hidden">Mostrar filtros</span>
                <span className="hidden md:inline">Ocultar filtros</span>
              </>
            ) : verFiltros ? (
              "Ocultar filtros"
            ) : (
              "Mostrar filtros"
            )}
          </button>
          <span className="whitespace-nowrap rounded-lg border border-line bg-surface-raised px-3 py-2 font-mono text-xs font-semibold text-foreground">
            {lista.datos?.total ?? "—"} registros
          </span>
        </div>
      ) : null}
      <form
        id={rrhh ? "auditoria-filtros" : undefined}
        onSubmit={buscar}
        className={`${rrhh ? filtrosVisibles : "grid"} min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5`}
      >
        <label className={labelBase}>
          Desde
          <input type="date" className={inputBase} value={filtros.desde} max={filtros.hasta || undefined} onChange={(e) => cambiar({ desde: e.target.value })} />
        </label>
        <label className={labelBase}>
          Hasta
          <input type="date" className={inputBase} value={filtros.hasta} min={filtros.desde || undefined} onChange={(e) => cambiar({ hasta: e.target.value })} />
        </label>
        {rrhh ? (
          <label className={labelBase}>
            Buscar
            <input type="search" className={inputBase} value={filtros.buscar ?? ""} maxLength={100} placeholder="Persona, local, código o autor" onChange={(e) => cambiar({ buscar: e.target.value })} />
          </label>
        ) : (
          <label className={labelBase}>
            Usuario
            <input type="search" className={inputBase} value={filtros.usuario} maxLength={100} placeholder="Nombre de quien hizo el cambio" onChange={(e) => cambiar({ usuario: e.target.value })} />
          </label>
        )}
        <Elegir
          texto={rrhh ? "Qué" : "Entidad"}
          valor={filtros.entidad}
          todos="Todas"
          opciones={(rrhh ? (opciones?.entidades ?? []) : ENTIDADES_AUDITORIA).map((e) => ({ valor: e, texto: e }))}
          onChange={(entidad) => cambiar({ entidad })}
        />
        <Elegir
          texto="Acción"
          valor={filtros.accion}
          todos="Todas"
          opciones={ACCIONES_AUDITORIA.map((a) => ({ valor: a.valor, texto: a.texto }))}
          onChange={(v) => cambiar({ accion: v as FiltrosAuditoria["accion"] })}
        />
        {rrhh ? (
          <>
            <Elegir texto="Persona afectada" valor={filtros.personaId ?? ""} todos="Todas" opciones={personas} onChange={(personaId) => cambiar({ personaId })} />
            <Elegir
              texto="Equipo de la persona"
              valor={filtros.equipoId ?? ""}
              todos="Todos"
              opciones={(opciones?.equipos ?? []).map((e) => ({ valor: e.id, texto: e.activo ? e.nombre : `${e.nombre} (inactivo)` }))}
              onChange={(equipoId) => cambiar({ equipoId })}
            />
            <Elegir texto="Rol de la persona" valor={filtros.rolId ?? ""} todos="Todos" opciones={roles} onChange={(rolId) => cambiar({ rolId })} />
            <Elegir texto="Hecho por" valor={filtros.autorId ?? ""} todos="Cualquiera" opciones={personas} onChange={(autorId) => cambiar({ autorId })} />
            <Elegir texto="Rol de quien lo hizo" valor={filtros.autorRolId ?? ""} todos="Todos" opciones={roles} onChange={(autorRolId) => cambiar({ autorRolId })} />
            {(opciones?.empresas.length ?? 0) > 1 ? (
              <Elegir
                texto="Empresa"
                valor={filtros.empresaId || String(opciones?.empresaId ?? "")}
                todos="La mía"
                opciones={(opciones?.empresas ?? []).map((e) => ({ valor: e.id, texto: e.nombre }))}
                onChange={(empresaId) => cambiar({ empresaId, ...DE_EMPRESA })}
              />
            ) : null}
          </>
        ) : null}
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-5">
          <button type="submit" className={`${btnPrimary} whitespace-nowrap`}>
            Buscar
          </button>
          {rrhh
            ? ([["Hoy", 1], ["7 días", 7], ["30 días", 30]] as const).map(([texto, dias]) => (
                <button key={dias} type="button" className={`${btnGhost} whitespace-nowrap`} onClick={() => periodo(dias)}>
                  {texto}
                </button>
              ))
            : null}
          <button
            type="button"
            className={`${btnGhost} whitespace-nowrap`}
            onClick={() => {
              setFiltros(vacios);
              aplicar(vacios);
            }}
          >
            Limpiar
          </button>
          {rrhh ? null : (
            <span className="whitespace-nowrap rounded-lg border border-line bg-surface-raised px-3 py-2 font-mono text-xs font-semibold text-foreground">
              {lista.datos?.total ?? "—"} registros
            </span>
          )}
        </div>
      </form>

      {errorOpciones ? <div className={errorBox}>{errorOpciones}</div> : null}
      {lista.error ? (
        <div className={errorBox}>
          {lista.error}{" "}
          <button type="button" className={btnGhost} onClick={lista.refrescar}>
            Reintentar
          </button>
        </div>
      ) : null}

      <div className="min-w-0 overflow-hidden rounded-xl border border-line bg-surface-raised">
        {lista.cargando ? (
          <SkeletonFilas etiqueta="Cargando log de auditoría" filas={5} className="px-4 py-3" />
        ) : (
          <>
            <table className="hidden w-full text-left text-sm md:table">
              <caption className="sr-only">Log de auditoría</caption>
              <thead className="bg-surface-soft text-muted">
                <tr>
                  {["Cuándo", "Quién", "Acción", "Registro"].map((t) => (
                    <th key={t} className="px-4 py-3">
                      {t}
                    </th>
                  ))}
                  <th className="w-14">
                    <span className="sr-only">Detalle</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lista.items.map((r) => {
                  const visible = abierto === r.id;
                  const detalle = `auditoria-detalle-${r.id}`;
                  return (
                    <Fragment key={r.id}>
                      <tr
                        onClick={() => alternar(r.id)}
                        className={`cursor-pointer border-t border-line transition-colors hover:bg-surface-soft ${visible ? "bg-surface-soft" : ""}`}
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-foreground">{formatoFechaHora(r.creadoEn)}</td>
                        <td className="max-w-56 px-4 py-3">
                          <Quien r={r} />
                        </td>
                        <td className="px-4 py-3">
                          <Accion r={r} />
                        </td>
                        <td className="px-4 py-3">
                          <Entidad r={r} />
                        </td>
                        <td className="px-1">
                          <button
                            type="button"
                            aria-expanded={visible}
                            aria-controls={detalle}
                            aria-label={`${visible ? "Ocultar" : "Ver"} cambios de ${r.etiqueta ?? r.entidad}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              alternar(r.id);
                            }}
                            className={`grid h-11 w-11 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface-soft ${FOCO}`}
                          >
                            <IconoChevronAbajo className={`h-4 w-4 transition-transform ${visible ? "rotate-180" : ""}`} />
                          </button>
                        </td>
                      </tr>
                      {visible ? (
                        <tr>
                          <td colSpan={5} className="p-0">
                            <Cambios r={r} id={detalle} />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            <ul className="md:hidden" aria-label="Log de auditoría">
              {lista.items.map((r) => {
                const visible = abierto === r.id;
                const detalle = `auditoria-detalle-movil-${r.id}`;
                return (
                  <li key={r.id} className="min-w-0 border-t border-line first:border-t-0 [content-visibility:auto]">
                    <button
                      type="button"
                      aria-expanded={visible}
                      aria-controls={detalle}
                      onClick={() => alternar(r.id)}
                      className={`flex min-h-14 w-full min-w-0 cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-soft ${visible ? "bg-surface-soft" : ""} ${FOCO}`}
                    >
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="block break-words text-sm font-semibold text-foreground">
                          {r.etiqueta ?? `${r.entidad} ${r.entidadId}`}
                        </span>
                        <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted">
                          <Accion r={r} />
                          {r.entidad} · {Object.keys(r.cambios).length} campos
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {r.usuarioNombre ?? "Sin sesión"} ({r.usuarioRol ?? "sin rol"}) · {formatoFechaHora(r.creadoEn)}
                        </span>
                      </span>
                      <IconoChevronAbajo className={`h-4 w-4 shrink-0 text-muted transition-transform ${visible ? "rotate-180" : ""}`} />
                    </button>
                    {visible ? <Cambios r={r} id={detalle} /> : null}
                  </li>
                );
              })}
            </ul>
            {!lista.error && lista.datos?.total === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted">No hay cambios registrados para esta búsqueda.</p>
            ) : null}
          </>
        )}
      </div>
      {lista.datos && lista.datos.total > 0 ? (
        <Paginacion {...lista.datos} onPageChange={lista.setPage} onLimitChange={lista.setLimit} />
      ) : null}
    </section>
  );
}

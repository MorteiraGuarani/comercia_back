"use client";

import Link from "next/link";
import { EnlacePanel } from "@/components/panel/enlace-panel";
import { useEffect, useState } from "react";
import { usePanel } from "@/components/panel/contexto";
import { HoyEnCampo } from "@/components/campo/hoy-en-campo";
import { InicioJefatura } from "@/components/campo/inicio-jefatura";
import { esInicioJefatura } from "@/utils/inicio-jefatura";
import { MiDiaCampo } from "@/components/campo/mi-dia-campo";
import {
  IconoFlechaDer,
  IconoRefrescar,
} from "@/components/campo/ui/iconos-campo";
import { apiFetch } from "@/lib/api";
import { visitasAbiertas } from "@/lib/visitas-abiertas";
import { hayTareasAsignadas } from "@/lib/disponibilidad-tareas";
import { fechaEnZonaIso, textoRangoFechas } from "@/utils/fechas";
import {
  consultaPeriodoInicio,
  periodoInicioHoy,
  cuandoPeriodoInicio,
  rangoPeriodoInicio,
} from "@/utils/periodo-inicio";
import { SelectorPeriodoInicio } from "@/components/campo/ui/periodo-inicio";
import { AyudaApp } from "@/components/campo/ui/ayuda-app";
import type { PeriodoFiltro } from "@/types/periodo-filtro";
import { etiquetaPaginaMenu } from "@/utils/nombres-menu";
import { PAGINA_KPI_PEDIDOS } from "@/utils/pedidos";
import type { AgendaCampo, SupervisionResumenData } from "@/types/campo";
import type { RespuestaPaginada } from "@/types/paginacion";

export default function PanelInicioPage() {
  const { usuario, modulos, tareasDisponibles } = usePanel();
  const tieneGestionCampo = modulos.some((m) => m.ruta === "gestion-campo");
  const tieneMiJornada = modulos.some((m) => m.ruta === "mi-jornada");
  // Equipos de campo (repositores o impulsadores): el líder ve "Hoy en campo"
  // con su equipo y el personal de campo ve "Tu día" con lo suyo.
  const equipoActivo = usuario.rol?.equipoCampo?.activo === true;
  // Las jefaturas (jefe de canal, gerencia) ven "Hoy en campo" de sus equipos.
  const esLiderCampo =
    (equipoActivo || usuario.rol?.gestionaEquipos === true) &&
    modulos.some(
      (m) => m.ruta === "gestion-campo" && m.paginas.some((p) => p.ruta === "visitas"),
    );
  const esPersonalCampo = equipoActivo && !tieneGestionCampo && tieneMiJornada;
  // El supervisor con Itinerario también recorre locales: su avance propio va
  // después del de su equipo, que es lo primero que tiene que mirar.
  const conItinerario =
    equipoActivo &&
    modulos.some(
      (m) => m.ruta === "gestion-campo" && m.paginas.some((p) => p.ruta === "itinerario"),
    );

  // El jefe (módulo Jefatura) ve su organigrama consolidado o por supervisor.
  if (esInicioJefatura(usuario.esSuperadmin === true, modulos))
    return (
      <div className="mx-auto w-full min-w-0 max-w-6xl p-4 text-foreground sm:p-6 lg:p-8">
        <InicioJefatura />
      </div>
    );

  if (esLiderCampo || esPersonalCampo)
    return (
      <div className="mx-auto w-full min-w-0 max-w-6xl space-y-6 p-4 text-foreground sm:p-6 lg:p-8">
        {esLiderCampo ? <HoyEnCampo /> : <MiDiaCampo />}
        {esLiderCampo && conItinerario ? (
          <MiDiaCampo itinerario="/panel/gestion-campo/itinerario" />
        ) : null}
      </div>
    );

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl space-y-8 p-4 text-foreground sm:p-6 lg:p-8">
      <header className="flex items-start justify-between gap-3 border-b border-line pb-6">
        <div className="min-w-0">
          <p className="text-sm text-muted">{usuario.empresa.nombre}</p>
          <h1 className="ft-display mt-2 text-3xl font-semibold sm:text-4xl">
            Hola, {usuario.nombre}
          </h1>
        </div>
        <AyudaApp />
      </header>
      {!usuario.rol && !usuario.esSuperadmin && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          Tu cuenta está pendiente de rol. Un administrador debe asignártelo
          para habilitar módulos.
        </p>
      )}
      {(tieneGestionCampo || tieneMiJornada) &&
        modulos
          .filter((m) => m.ruta === "gestion-campo" || m.ruta === "mi-jornada")
          .map((modulo) => (
            <InicioResumen
              key={`${usuario.id}:${modulo.ruta}:${modulo.paginas.map((p) => p.ruta).join(",")}`}
              modulo={modulo}
            />
          ))}

      {/* Inventarios se abre desde el menú del perfil. */}
      {modulos.filter((m) => m.ruta !== "inventarios").map((modulo) => (
        <section key={modulo.id} aria-labelledby={`inicio-modulo-${modulo.id}`}>
          <h2
            id={`inicio-modulo-${modulo.id}`}
            className="ft-display mb-3 text-2xl font-semibold"
          >
            {modulo.nombre}
          </h2>
          <div className="divide-y divide-line rounded-lg border border-line bg-surface-raised">
            {modulo.paginas.filter((p) => p.ruta !== PAGINA_KPI_PEDIDOS).map((pagina) => (
              <Acceso
                key={pagina.id}
                href={`/panel/${modulo.ruta}/${pagina.ruta}`}
                titulo={etiquetaPaginaMenu(
                  modulo.ruta,
                  pagina.ruta,
                  pagina.nombre,
                )}
                descripcion={descripcionPagina(modulo.ruta, pagina.ruta)}
                disabled={pagina.ruta === "tareas" && tareasDisponibles[modulo.ruta] === false}
              />
            ))}
          </div>
        </section>
      ))}

      {modulos.length === 0 && (
        <p className="rounded-lg border border-line bg-surface-raised p-6 text-sm text-muted">
          Todavía no hay módulos asignados a tu empresa.
        </p>
      )}
    </div>
  );
}

function InicioResumen({
  modulo,
}: {
  modulo: import("@/types/plataforma").ModuloMenu;
}) {
  const { tareasDisponibles } = usePanel();
  const equipo = modulo.ruta === "gestion-campo";
  const tiene = (pagina: string) =>
    modulo.paginas.some((p) => p.ruta === pagina);
  const visitas = equipo && tiene("visitas");
  const rutaPagina = tiene("locales")
    ? "locales"
    : tiene("agenda")
      ? "agenda"
      : "tareas";
  const jornada =
    !equipo && (tiene("locales") || tiene("agenda") || tiene("tareas"));
  const tareas = !equipo && tiene("tareas");
  const novedades = tiene("novedades");
  const avisos = tiene("avisos");
  const [resumen, setResumen] = useState<SupervisionResumenData | null>(null);
  const [locales, setLocales] = useState<number | null>(null);
  const [visitasHoy, setVisitasHoy] = useState<number | null>(null);
  const [abierta, setAbierta] = useState<
    import("@/types/campo").VisitaCampo | null
  >(null);
  const [tareasActivas, setTareasActivas] = useState<number | null>(null);
  const [hayTareasPeriodo, setHayTareasPeriodo] = useState<boolean | null>(null);
  const [avisosRecientes, setAvisosRecientes] = useState<
    import("@/types/campo").AvisoRecibidoItem[] | null
  >(null);
  const [novedadesAbiertas, setNovedadesAbiertas] = useState<number | null>(
    null,
  );
  const [errores, setErrores] = useState<string[]>([]);
  const hoy = fechaEnZonaIso(new Date());
  const [periodo, setPeriodo] = useState<PeriodoFiltro>(() => periodoInicioHoy(hoy));
  const consulta = consultaPeriodoInicio(periodo, hoy);
  const rango = rangoPeriodoInicio(periodo, hoy);
  const cuando = cuandoPeriodoInicio(periodo);
  const [revision, setRevision] = useState(0);
  const [terminada, setTerminada] = useState("");
  const claveCarga = `${revision}|${consulta}`;
  const cargando = terminada !== claveCarga;

  useEffect(() => {
    const controller = new AbortController();
    const fecha = fechaEnZonaIso(new Date());
    const opciones = { signal: controller.signal };
    const fallos: string[] = [];
    async function consultar<T>(
      nombre: string,
      url: string,
      guardar: (datos: T) => void,
    ) {
      try {
        const datos = await apiFetch<T>(url, opciones);
        if (!controller.signal.aborted) guardar(datos);
      } catch {
        if (!controller.signal.aborted) fallos.push(nombre);
      }
    }
    async function cargar() {
      const solicitudes: Promise<void>[] = [];
      if (tareas && consulta !== `fecha=${fecha}`)
        solicitudes.push(
          hayTareasAsignadas(consulta, controller.signal)
            .then((valor) => { if (!controller.signal.aborted) setHayTareasPeriodo(valor); })
            .catch(() => { if (!controller.signal.aborted) setHayTareasPeriodo(null); }),
        );
      if (visitas)
        solicitudes.push(
          consultar<SupervisionResumenData>(
            "Equipo",
            `/campo/supervision/resumen?${consulta}`,
            setResumen,
          ),
        );
      if (novedades)
        solicitudes.push(
          consultar<{ total: number }>(
            "Novedades",
            "/campo/novedades?estado=ABIERTA&page=1&limit=1",
            (d) => setNovedadesAbiertas(d.total),
          ),
        );
      if (avisos)
        solicitudes.push(
          consultar<
            RespuestaPaginada<import("@/types/campo").AvisoRecibidoItem>
          >("Avisos", "/campo/avisos/recibidos?page=1&limit=7", (d) =>
            setAvisosRecientes(d.items),
          ),
        );
      if (jornada) {
        solicitudes.push(
          consultar<RespuestaPaginada<AgendaCampo>>(
            "Locales",
            `/campo/jornada?${consulta}&page=1&limit=1`,
            (d) => setLocales(d.total),
          ),
        );
        solicitudes.push(
          consultar<{ total: number }>(
            "Visitas",
            `/campo/jornada/visitas?${consulta}&page=1&limit=1`,
            (d) => setVisitasHoy(d.total),
          ),
        );
        solicitudes.push(
          (async () => {
            try {
              // La más reciente si dejó varias abiertas en distintos locales.
              const activa = (await visitasAbiertas(opciones))[0] ?? null;
              if (controller.signal.aborted) return;
              setAbierta(activa);
              if (activa && tareas && activa.fecha.slice(0, 10) === fecha) {
                await consultar<{ total: number }>(
                  "Tareas de la visita",
                  `/campo/jornada/asignaciones/${activa.asignacionId}/tareas?fecha=${fecha}&page=1&limit=1`,
                  (d) => setTareasActivas(d.total),
                );
              }
            } catch {
              if (!controller.signal.aborted) fallos.push("Visita activa");
            }
          })(),
        );
      }
      await Promise.all(solicitudes);
      if (!controller.signal.aborted) {
        setErrores(fallos);
        setTerminada(claveCarga);
      }
    }
    void cargar();
    return () => controller.abort();
  }, [visitas, novedades, avisos, jornada, tareas, revision, consulta, claveCarga]);

  const href = (pagina: string) => `/panel/${modulo.ruta}/${pagina}`;
  if (!visitas && !jornada && !avisos && !novedades) return null;
  return (
    <section
      aria-label={equipo ? "Resumen del equipo" : "Resumen de tu jornada"}
      className="space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-accent-ink">
            {textoRangoFechas(rango.desde, rango.hasta)}
          </p>
          <h2 className="ft-display text-2xl font-semibold">
            {equipo ? `Tu equipo ${cuando}` : `Tu jornada ${cuando}`}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Actualizar"
          disabled={cargando}
          aria-busy={cargando || undefined}
          onClick={() => setRevision((n) => n + 1)}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-surface-raised px-3 text-xs text-accent-ink hover:border-accent-ink hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50"
        >
          <IconoRefrescar />
        </button>
      </div>
      <SelectorPeriodoInicio valor={periodo} onCambiar={setPeriodo} />
      {cargando ? (
        <p role="status" className="py-4 text-sm text-muted">
          Cargando resumen…
        </p>
      ) : (
        <>
          {errores.length > 0 && (
            <p role="alert" className="text-sm text-muted">
              No se pudo actualizar: {errores.join(", ")}. Podés reintentar con
              Actualizar.
            </p>
          )}
          {jornada && abierta && !errores.includes("Visita activa") && (
            <Link
              href={href(rutaPagina)}
              className="block rounded-lg border border-accent-ink bg-surface-raised p-3 hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-focus"
            >
              <p className="text-xs font-semibold text-accent-ink">
                Visita abierta
                {abierta.fecha.slice(0, 10) !== fechaEnZonaIso(new Date())
                  ? " de una jornada anterior"
                  : ""}
              </p>
              <p className="mt-1 text-sm font-semibold">
                {abierta.local.nombre}
              </p>
              <p className="mt-1 text-xs text-muted">
                Consultá el detalle de la visita. La salida se registra
                únicamente en UCHECK.
              </p>
            </Link>
          )}
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {visitas && (
              <>
                <KpiInicio
                  href={href("visitas")}
                  label="Presentismo"
                  value={
                    errores.includes("Equipo")
                      ? "—"
                      : (resumen?.presentismo.enRuta ?? "—")
                  }
                  detail={
                    resumen
                      ? `${resumen.presentismo.totalEquipo} colaboradores`
                      : `Equipo de ${cuando}`
                  }
                />
                <KpiInicio
                  href={href("visitas")}
                  label="Itinerario"
                  value={
                    !errores.includes("Equipo") && resumen
                      ? `${resumen.rutas.pct}%`
                      : "—"
                  }
                  detail={
                    resumen
                      ? `${resumen.rutas.completadas}/${resumen.rutas.total} paradas`
                      : "Avance del día"
                  }
                  tone="frio"
                />
                <KpiInicio
                  href={href("visitas")}
                  label="Tareas"
                  disabled={resumen ? resumen.tareas.total === 0 : tareasDisponibles[modulo.ruta] === false}
                  value={
                    !errores.includes("Equipo") && resumen
                      ? `${resumen.tareas.pct}%`
                      : "—"
                  }
                  detail={
                    resumen
                      ? `${resumen.tareas.obligatoriasPendientes} obligatorias pendientes`
                      : "Cumplimiento del equipo"
                  }
                  tone="fresco"
                />
              </>
            )}
            {jornada && (
              <>
                <KpiInicio
                  href={href(rutaPagina)}
                  label="Presentismo"
                  value={errores.includes("Visitas") || visitasHoy === null ? "—" : visitasHoy > 0 ? "Con entrada" : "Sin entrada"}
                  detail="Entradas registradas en el período"
                />
                <KpiInicio
                  href={href(rutaPagina)}
                  label="Itinerario"
                  value={errores.includes("Locales") ? "—" : (locales ?? "—")}
                  detail="Locales asignados en el período"
                  tone="fresco"
                />
              </>
            )}
            {jornada && (
              <KpiInicio
                href={href("tareas")}
                label="Tareas"
                disabled={!tareas || (consulta === `fecha=${hoy}` ? tareasDisponibles[modulo.ruta] === false : hayTareasPeriodo === false)}
                value={
                  errores.includes("Tareas de la visita") ||
                  errores.includes("Visita activa") ||
                  !abierta ||
                  abierta.fecha.slice(0, 10) !== fechaEnZonaIso(new Date())
                    ? "—"
                    : (tareasActivas ?? "—")
                }
                detail={
                  abierta
                    ? "Asignadas al local activo"
                    : "Abrí Mis tareas para ver tu agenda"
                }
                tone="frio"
              />
            )}
            {novedades && (
              <KpiInicio
                href={href("novedades")}
                label="Novedades"
                value={
                  errores.includes("Novedades")
                    ? "—"
                    : (novedadesAbiertas ?? "—")
                }
                detail={
                  equipo
                    ? "Pendientes de resolución"
                    : "Reportes en seguimiento"
                }
                tone="alerta"
              />
            )}
          </div>
          {avisos && avisosRecientes && !errores.includes("Avisos") && (
            <Link
              href={href("avisos")}
              className="block rounded-lg border border-line bg-surface-raised p-3 hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-focus"
            >
              <p className="text-sm font-semibold">Avisos recibidos</p>
              <p className="mt-1 text-sm text-muted">
                {avisosRecientes.length === 0
                  ? "Todavía no recibiste avisos."
                  : `${avisosRecientes.filter((a) => !a.leido).length} sin leer entre los últimos ${avisosRecientes.length} avisos.`}
              </p>
              {avisosRecientes[0] && (
                <p className="mt-2 line-clamp-2 text-sm">
                  {avisosRecientes[0].mensaje}
                </p>
              )}
            </Link>
          )}
        </>
      )}
    </section>
  );
}

function KpiInicio({
  href,
  label,
  value,
  detail,
  tone = "ink",
  disabled = false,
}: {
  href: string;
  label: string;
  value: number | string;
  detail: string;
  tone?: "ink" | "frio" | "fresco" | "alerta";
  disabled?: boolean;
}) {
  const valorClase = {
    ink: "text-foreground",
    frio: "text-blue-700 dark:text-blue-300",
    fresco: "text-emerald-700 dark:text-emerald-300",
    alerta: "text-amber-700 dark:text-amber-300",
  }[tone];

  return (
    <EnlacePanel
      disabled={disabled}
      href={href}
      className="group min-w-0 rounded-xl border border-line bg-surface-raised p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-accent-ink hover:bg-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/40 sm:p-4"
    >
      <p className="truncate text-xs font-semibold uppercase tracking-wide text-muted">
        {label}
      </p>
      <p
        className={`mt-2 ft-display text-3xl font-semibold leading-none ${valorClase}`}
      >
        {value}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-muted group-hover:text-foreground">
        {detail}
      </p>
    </EnlacePanel>
  );
}

function Acceso({
  href,
  titulo,
  descripcion,
  disabled = false,
}: {
  href: string;
  titulo: string;
  descripcion: string;
  disabled?: boolean;
}) {
  return (
    <EnlacePanel
      disabled={disabled}
      href={href}
      className="group flex min-h-16 min-w-0 items-center justify-between gap-4 p-4 transition-colors hover:bg-surface-soft focus-visible:relative sm:px-5"
    >
      <div className="min-w-0">
        <h3 className="text-sm font-semibold group-hover:text-accent-ink">
          {titulo}
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">{descripcion}</p>
      </div>
      <IconoFlechaDer className="h-5 w-5 shrink-0 text-muted group-hover:text-accent-ink" />
    </EnlacePanel>
  );
}

function descripcionPagina(modulo: string, pagina: string) {
  const descripciones: Record<string, string> = {
    "gestion-campo/visitas":
      "Asistencia, avance de rutas y tareas por colaborador.",
    "gestion-campo/novedades":
      "Reportes pendientes y resolución de incidencias.",
    "gestion-campo/avisos":
      "Indicaciones operativas y confirmación de lectura.",
    "gestion-campo/locales":
      "Información, itinerarios y asignaciones de los locales.",
    "gestion-campo/tareas": "Protocolos y tareas asignadas al equipo.",
    "gestion-campo/itinerario":
      "Tu ruta: los locales de tu equipo, sus horarios y tus tareas.",
    "jefatura/desempeno":
      "Visitas, presentismo y tareas de todo tu organigrama, por equipo y responsable.",
    "mi-jornada/locales":
      "Tu ruta de hoy: locales, horarios, mapas y novedades.",
    "mi-jornada/tareas": "Actividades por local y registro de fotos.",
    "mi-jornada/novedades": "Reportá un imprevisto y consultá la respuesta.",
    "mi-jornada/avisos": "Indicaciones recibidas de tu team leader.",
    "mi-jornada/agenda": "Agenda diaria de consulta, visitas y reemplazos.",
    "mi-jornada/inventario": "Cantidades y vencimientos por local, también sin conexión.",
  };
  return (
    descripciones[`${modulo}/${pagina}`] ??
    "Abrí este módulo para consultar su información."
  );
}

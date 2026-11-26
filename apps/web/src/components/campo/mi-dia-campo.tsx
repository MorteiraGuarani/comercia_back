"use client";

import { AyudaApp } from "./ui/ayuda-app";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api";
import { visitasAbiertas } from "@/lib/visitas-abiertas";
import { Skeleton } from "@/components/skeleton";
import { usePanel } from "@/components/panel/contexto";
import { BarraSegmentos, RAYADO_EN_CURSO } from "./ui/barra-segmentos";
import {
  FilaAtencion,
  ListaAtencion,
  PRESENTISMO_UI,
  RUTA_PILL,
  SeccionTablero,
  TarjetaIndicador,
  enfoqueTablero,
} from "./ui/tablero-campo";
import {
  IconoAlerta,
  IconoMegafono,
  IconoPlay,
  IconoReloj,
  IconoSalida,
  IconoTareas,
  IconoTienda,
  IconoCaja,
  IconoCliente,
  IconoEntrada,
  IconoMensaje,
  IconoRuta,
} from "./ui/iconos-campo";
import { RUTA } from "@/utils/estado-jornada";
import { fechaEnZonaIso, formatoHora, textoRangoFechas } from "@/utils/fechas";
import {
  consultaPeriodoInicio,
  periodoInicioHoy,
  cuandoPeriodoInicio,
  rangoPeriodoInicio,
} from "@/utils/periodo-inicio";
import { SelectorPeriodoInicio } from "./ui/periodo-inicio";
import { SaludoRuta } from "./ui/saludo-ruta";
import { JornadasPropias } from "./jornadas-propias";
import { ClientesPedidos } from "./clientes-pedidos";
import { KpiPedidos } from "./objetivos-vendedor";
import { pct, resumenMiDia } from "@/utils/hoy-en-campo";
import { tareaCumplidaEnVisita } from "@/utils/tareas-campo";
import { hayTareasAsignadas } from "@/lib/disponibilidad-tareas";
import type {
  AgendaCampo,
  AvisoRecibidoItem,
  NovedadesResponse,
  TareaJornadaCampo,
  VisitaCampo,
} from "@/types/campo";
import type { RespuestaPaginada } from "@/types/paginacion";
import type { PeriodoFiltro } from "@/types/periodo-filtro";
import type { ResumenPedidos } from "@/types/pedido";
import { claveBorradorPedido, guaranies, periodoObjetivos, tieneKpiPedidos } from "@/utils/pedidos";

// Inicio del repositor o impulsador: los mismos indicadores del supervisor,
// pero solo con su propio día (ruta, presentismo, tareas y novedades).

const ACTUALIZAR_CADA_MS = 5 * 60_000;

interface DatosMiDia {
  agenda: AgendaCampo[];
  /** Visita abierta más reciente, sea de hoy o de una jornada anterior. */
  abierta: VisitaCampo | null;
  /** Las demás que dejó abiertas en otros locales: cerrarlas o quedan incompletas. */
  otrasAbiertas: VisitaCampo[];
  tareas: TareaJornadaCampo[] | null;
  hayTareas: boolean | null;
  novedadesAbiertas: number | null;
  primeraNovedad: string | null;
  avisos: AvisoRecibidoItem[] | null;
  /** null sin la página Pedidos o si la consulta falló. */
  pedidos: ResumenPedidos | null;
  actualizado: string;
}

/**
 * Con `itinerario` (la página del supervisor en Gestión de campo) se muestra
 * debajo de los indicadores de su equipo: sin saludo y sin novedades propias.
 */
export function MiDiaCampo({ itinerario }: { itinerario?: string }) {
  const { usuario, modulos, tareasDisponibles } = usePanel();
  const pagina = (ruta: string) =>
    !itinerario &&
    modulos.some((m) => m.ruta === "mi-jornada" && m.paginas.some((p) => p.ruta === ruta));
  const rutaRuta =
    itinerario ??
    (pagina("locales")
      ? "/panel/mi-jornada/locales"
      : pagina("agenda")
        ? "/panel/mi-jornada/agenda"
        : null);
  // Mis tareas ya no existe: las tareas se hacen en el modal del local, en Itinerario.
  const rutaTareas = rutaRuta;
  const rutaNovedades = pagina("novedades") ? "/panel/mi-jornada/novedades" : null;
  const rutaAvisos = pagina("avisos") ? "/panel/mi-jornada/avisos" : null;
  // También para el supervisor: sus números suman la cartera de su equipo.
  const rutaPedidos = modulos.some(
    (m) => m.ruta === "mi-jornada" && m.paginas.some((p) => p.ruta === "pedidos"),
  )
    ? "/panel/mi-jornada/pedidos"
    : null;
  // Con `itinerario` el KPI ya está arriba, en el Inicio de su equipo.
  const kpi = !itinerario && tieneKpiPedidos(modulos);
  const hoy = fechaEnZonaIso(new Date());
  const [periodo, setPeriodo] = useState<PeriodoFiltro>(() => periodoInicioHoy(hoy));
  const consulta = consultaPeriodoInicio(periodo, hoy);
  const rango = rangoPeriodoInicio(periodo, hoy);
  const { desde, hasta } = rango;
  // La lista de Pedidos abre con el mismo período que muestran las tarjetas.
  const hrefPedidos = `${rutaPedidos}?desde=${desde}&hasta=${hasta}`;
  // Y abre limpia, como la X del cliente: descarta el pedido en curso del dispositivo.
  const limpiarPedidoEnCurso = () => {
    try {
      localStorage.removeItem(claveBorradorPedido(usuario.id));
    } catch {
      // Sin localStorage no hay borrador que borrar.
    }
  };
  const cuando = cuandoPeriodoInicio(periodo);

  const [revision, setRevision] = useState(0);
  const [terminada, setTerminada] = useState("");
  const claveCarga = `${revision}|${consulta}`;
  const [datos, setDatos] = useState<DatosMiDia | null>(null);
  const cambiarPeriodo = (nuevo: PeriodoFiltro) => {
    if (nuevo === periodo) return;
    setPeriodo(nuevo);
    // No mezclar los números de otro período mientras llegan los nuevos.
    setDatos(null);
  };
  const [error, setError] = useState("");
  // Presentismo abre "Tus jornadas" (visitas del período por día) en vez de ir a Itinerario.
  const [verJornadas, setVerJornadas] = useState(false);
  // La tarjeta Clientes abre su detalle acá, sin salir de Inicio.
  const [verClientes, setVerClientes] = useState(false);
  const cargando = terminada !== claveCarga;
  const actualizar = () => setRevision((n) => n + 1);

  useEffect(() => {
    const controller = new AbortController();
    const opciones = { signal: controller.signal };
    const fecha = fechaEnZonaIso(new Date());
    async function cargar() {
      const [agenda, abiertas, novedades, avisos, hayTareas, pedidos] = await Promise.all([
        apiFetch<RespuestaPaginada<AgendaCampo>>(`/campo/jornada?${consulta}&page=1&limit=50`, opciones),
        visitasAbiertas(opciones),
        rutaNovedades
          ? apiFetch<NovedadesResponse>("/campo/novedades?estado=ABIERTA&page=1&limit=1", opciones).catch(() => null)
          : Promise.resolve(null),
        rutaAvisos
          ? apiFetch<RespuestaPaginada<AvisoRecibidoItem>>("/campo/avisos/recibidos?page=1&limit=20", opciones).catch(() => null)
          : Promise.resolve(null),
        rutaTareas && consulta !== `fecha=${hoy}`
          ? hayTareasAsignadas(consulta, controller.signal).catch(() => null)
          : Promise.resolve(null),
        rutaPedidos
          ? apiFetch<ResumenPedidos>(`/pedidos/resumen?desde=${desde}&hasta=${hasta}`, opciones).catch(() => null)
          : Promise.resolve(null),
      ]);
      const [abierta = null, ...otrasAbiertas] = abiertas;
      // Las tareas solo se trabajan con la visita abierta de hoy.
      const visitaHoy = abierta && abierta.fecha.slice(0, 10) === fecha ? abierta : null;
      const tareas = visitaHoy
        ? await apiFetch<RespuestaPaginada<TareaJornadaCampo>>(
            `/campo/jornada/asignaciones/${visitaHoy.asignacionId}/tareas?fecha=${fecha}&page=1&limit=50`,
            opciones,
          )
            .then((r) => r.items)
            .catch(() => null)
        : null;
      if (controller.signal.aborted) return;
      setDatos({
        agenda: agenda.items,
        abierta,
        otrasAbiertas,
        tareas,
        hayTareas,
        novedadesAbiertas: novedades ? novedades.counts.abierta : null,
        primeraNovedad: novedades?.items[0]?.titulo ?? null,
        avisos: avisos?.items ?? null,
        pedidos,
        actualizado: new Date().toISOString(),
      });
      setError("");
    }
    cargar()
      .catch((e: unknown) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "No se pudo cargar tu día");
      })
      .finally(() => {
        if (!controller.signal.aborted) setTerminada(claveCarga);
      });
    return () => controller.abort();
  }, [revision, rutaNovedades, rutaAvisos, rutaTareas, rutaPedidos, consulta, desde, hasta, hoy, claveCarga]);

  // Se actualiza solo cada 5 minutos mientras la pestaña está visible.
  useEffect(() => {
    const reloj = setInterval(() => {
      if (!document.hidden) setRevision((n) => n + 1);
    }, ACTUALIZAR_CADA_MS);
    return () => clearInterval(reloj);
  }, []);

  const agenda = useMemo(() => datos?.agenda ?? [], [datos]);
  const r = useMemo(() => resumenMiDia(agenda), [agenda]);
  const visitaHoy = datos?.abierta && datos.abierta.fecha.slice(0, 10) === hoy ? datos.abierta : null;
  const visitaVieja = datos?.abierta && !visitaHoy ? datos.abierta : null;
  const localVisita = visitaHoy ? agenda.find((a) => a.id === visitaHoy.asignacionId) : undefined;
  const hrefTareas = rutaRuta && localVisita ? `${rutaRuta}?tareas=${localVisita.id}` : rutaRuta;
  const tareas = datos?.tareas ?? null;
  const hechas = tareas ? tareas.filter((t) => tareaCumplidaEnVisita(t, visitaHoy?.id)).length : 0;
  const obligPend = tareas
    ? tareas.filter((t) => t.esObligatoria && !tareaCumplidaEnVisita(t, visitaHoy?.id)).length
    : 0;
  const proximo = agenda.find((a) => a.estado === "pendiente");
  const avisosSinLeer = datos?.avisos?.filter((a) => !a.leido) ?? [];
  const novedadesAbiertas = datos?.novedadesAbiertas ?? null;
  const sinTareas = !rutaTareas || datos?.hayTareas === false || (consulta === `fecha=${hoy}` && tareasDisponibles["mi-jornada"] === false);
  const ui = PRESENTISMO_UI[r.presentismo];
  const nombre = usuario.nombre.trim().split(/\s+/)[0] ?? "";

  return (
    <section aria-label="Tu día" className="min-w-0 space-y-3 sm:space-y-5">
      {itinerario ? (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-foreground sm:text-lg">Tu itinerario</h2>
            <div className="text-xs text-muted">
              {datos ? `${r.total} ${r.total === 1 ? "local" : "locales"} en tu ruta` : <Skeleton className="mt-1 h-3 w-28" />}
            </div>
          </div>
          <SelectorPeriodoInicio valor={periodo} onCambiar={cambiarPeriodo} />
        </div>
      ) : (
        <SaludoRuta
          nombre={nombre}
          fechaTexto={textoRangoFechas(rango.desde, rango.hasta)}
          resumen={datos ? `${r.total} ${r.total === 1 ? "local" : "locales"} en tu ruta` : <Skeleton className="mt-1 h-3 w-28" />}
          accion={<AyudaApp />}
        >
          <SelectorPeriodoInicio valor={periodo} onCambiar={cambiarPeriodo} />
        </SaludoRuta>
      )}

      {error ? (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-100">
          {error}{" "}
          <button type="button" onClick={actualizar} className={`font-semibold underline ${enfoqueTablero}`}>
            Reintentar
          </button>
        </p>
      ) : null}

      {!datos ? (
        cargando ? (
          <EsqueletoMiDia objetivos={kpi} pedidos={!!rutaPedidos} />
        ) : null
      ) : (
        <>
          {/* Objetivos primero (del mes en que termina el período): es el indicador principal de quien vende. */}
          {kpi ? <KpiPedidos periodo={periodoObjetivos(hasta)} /> : null}
          <div>
            <div className={`grid min-w-0 grid-cols-2 gap-2.5 lg:gap-3 ${rutaPedidos ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
              <TarjetaIndicador
                icono={<IconoEntrada />}
                nombre="Presentismo"
                etiqueta="Ver tus jornadas"
                onClick={() => setVerJornadas(true)}
                tono={ui.tono}
                valor={<span className="text-2xl sm:text-3xl">{ui.etiqueta}</span>}
                barra={
                  <span className={`block h-2 w-full rounded-full ${r.presentismo === "SIN_REGISTRO" ? "bg-stone-200 dark:bg-stone-700" : ui.barra}`} />
                }
                nota={
                  r.primeraEntrada ? (
                    <>
                      Primera entrada <b className="font-mono text-foreground">{formatoHora(r.primeraEntrada)}</b>
                    </>
                  ) : (
                    "Todavía no marcaste entrada " + cuando
                  )
                }
              />
              <TarjetaIndicador
                icono={<IconoRuta />}
                nombre="Itinerario"
                etiqueta="Ir a Itinerario"
                href={rutaRuta ?? undefined}
                tono={r.ausentes ? "bad" : r.incompletas ? "warn" : "ok"}
                valor={
                  <>
                    {r.completadas}
                    <small className="text-base font-semibold text-muted">/{r.total}</small>
                  </>
                }
                barra={
                  <BarraSegmentos
                    total={r.total}
                    segmentos={[
                      { valor: r.completadas, clase: "bg-emerald-600 dark:bg-emerald-500", etiqueta: "visitados" },
                      { valor: r.enCurso, clase: RAYADO_EN_CURSO, etiqueta: "en curso" },
                      { valor: r.incompletas, clase: "bg-orange-500 dark:bg-orange-400", etiqueta: "sin salida" },
                      { valor: r.ausentes, clase: "bg-red-600 dark:bg-red-500", etiqueta: "sin visitar" },
                    ]}
                  />
                }
                nota={
                  <>
                    <b className="text-foreground">{r.enCurso} en curso</b> · {r.pendientes} pendientes
                    {r.ausentes ? <span className="font-semibold text-red-700 dark:text-red-300"> · {r.ausentes} sin visitar</span> : null}
                  </>
                }
              />
              <TarjetaIndicador
                icono={<IconoTareas />}
                nombre="Tareas"
                etiqueta="Ver tareas en Itinerario"
                href={hrefTareas ?? undefined}
                disabled={sinTareas}
                tono={!tareas ? "info" : obligPend ? "warn" : "ok"}
                valor={
                  tareas ? (
                    <>
                      {pct(hechas, tareas.length)}
                      <small className="text-base font-semibold text-muted">%</small>
                    </>
                  ) : (
                    "—"
                  )
                }
                barra={
                  <BarraSegmentos
                    total={tareas?.length ?? 0}
                    segmentos={[{ valor: hechas, clase: "bg-brand-600 dark:bg-brand-500", etiqueta: "hechas" }]}
                  />
                }
                nota={
                  sinTareas ? "Sin tareas asignadas" : tareas ? (
                    <>
                      <b className="text-foreground">{hechas} de {tareas.length}</b> hechas
                      {obligPend ? <span className="font-semibold text-amber-700 dark:text-amber-300"> · {obligPend} obligatorias</span> : null}
                    </>
                  ) : (
                    "Las empezás al marcar entrada"
                  )
                }
              />
              <TarjetaIndicador
                  icono={<IconoMensaje />}
                  nombre="Novedades"
                  etiqueta="Ir a Novedades"
                  href={rutaNovedades ?? undefined}
                  disabled={!rutaNovedades}
                  tono={novedadesAbiertas ? "warn" : avisosSinLeer.length ? "info" : "ok"}
                  valor={
                    <>
                      {novedadesAbiertas ?? "—"}
                      <small className="text-base font-semibold text-muted"> abiertas</small>
                    </>
                  }
                  nota={
                    datos.avisos ? (
                      <>
                        {avisosSinLeer.length ? (
                          <span className="font-semibold text-sky-700 dark:text-sky-300">{avisosSinLeer.length} avisos sin leer</span>
                        ) : (
                          "Avisos al día"
                        )}
                      </>
                    ) : (
                      "Reportes en seguimiento"
                    )
                  }
              />
              {rutaPedidos ? (
                <>
                  <TarjetaIndicador
                    icono={<IconoCaja />}
                    nombre="Pedidos"
                    etiqueta="Ir a Pedidos"
                    href={hrefPedidos}
                    onClick={limpiarPedidoEnCurso}
                    tono={datos.pedidos?.pedidos ? "ok" : "info"}
                    valor={datos.pedidos?.pedidos ?? "—"}
                    nota={
                      datos.pedidos ? (
                        <>
                          <b className="text-foreground">{guaranies(datos.pedidos.monto)}</b> vendidos
                        </>
                      ) : (
                        "No se pudo consultar"
                      )
                    }
                  />
                  <TarjetaIndicador
                    icono={<IconoCliente />}
                    nombre="Clientes"
                    etiqueta="Ver tus clientes"
                    onClick={() => setVerClientes(true)}
                    disabled={!datos.pedidos}
                    tono={datos.pedidos?.clientesConPedido ? "ok" : "info"}
                    valor={
                      datos.pedidos ? (
                        <>
                          {pct(datos.pedidos.clientesConPedido, datos.pedidos.clientesJornada)}
                          <small className="text-base font-semibold text-muted">%</small>
                        </>
                      ) : (
                        "—"
                      )
                    }
                    barra={
                      <BarraSegmentos
                        total={datos.pedidos?.clientesJornada ?? 0}
                        segmentos={[
                          {
                            valor: datos.pedidos?.clientesConPedido ?? 0,
                            clase: "bg-emerald-600 dark:bg-emerald-500",
                            etiqueta: "con pedido",
                          },
                        ]}
                      />
                    }
                    nota={
                      datos.pedidos ? (
                        <>
                          <b className="text-foreground">
                            {datos.pedidos.clientesConPedido} de {datos.pedidos.clientesJornada}
                          </b>{" "}
                          de tu jornada con pedido
                        </>
                      ) : (
                        "No se pudo consultar"
                      )
                    }
                  />
                </>
              ) : null}
            </div>
          </div>

          <div className="grid min-w-0 gap-2 lg:grid-cols-2 lg:items-start lg:gap-4">
            <SeccionTablero
              titulo="Atender ahora"
              resumen={visitaHoy ? "Visita en curso" : proximo ? "Próximo local" : "Todo en orden"}
              destacado={!!visitaVieja || r.incompletas > 0}
            >
              <ListaAtencion
                vacio={
                  !visitaHoy && !visitaVieja && !proximo && !obligPend && !avisosSinLeer.length && !novedadesAbiertas && !r.incompletas
                }
              >
                {visitaHoy ? (
                  <FilaAtencion
                    tono="info"
                    icono={<IconoPlay />}
                    titulo={`Visita en curso en ${visitaHoy.local.nombre}`}
                    detalle={`Desde ${formatoHora(visitaHoy.entrada)}${tareas ? ` · tareas ${hechas}/${tareas.length}` : ""}`}
                    accion="Continuar"
                    href={rutaTareas ?? rutaRuta ?? undefined}
                  />
                ) : null}
                {(datos?.otrasAbiertas ?? []).map((v) => (
                  <FilaAtencion
                    key={`abierta-${v.id}`}
                    tono="warn"
                    icono={<IconoSalida />}
                    titulo={`También sigue abierta la visita en ${v.local.nombre}`}
                    detalle={`Entrada ${formatoHora(v.entrada)} · si no marcás la salida queda incompleta`}
                    accion="Ver"
                    href={rutaRuta ?? undefined}
                  />
                ))}
                {visitaVieja ? (
                  <FilaAtencion
                    tono="bad"
                    icono={<IconoSalida />}
                    titulo="Quedó abierta una visita de otro día"
                    detalle={`${visitaVieja.local.nombre} · entrada ${formatoHora(visitaVieja.entrada)}`}
                    accion="Revisar"
                    href={rutaRuta ?? undefined}
                  />
                ) : null}
                {agenda
                  .filter((a) => a.estado === "incompleto")
                  .slice(0, 2)
                  .map((a) => (
                    <FilaAtencion
                      key={`incompleto-${a.id}`}
                      tono="warn"
                      icono={<IconoReloj />}
                      titulo={`Visita sin salida en ${a.local.nombre}`}
                      detalle="Quedó sin marcar la salida"
                      accion="Ver"
                      href={rutaRuta ?? undefined}
                    />
                  ))}
                {!visitaHoy && proximo ? (
                  <FilaAtencion
                    tono="ok"
                    icono={<IconoTienda />}
                    titulo={`Próximo local: ${proximo.local.nombre}`}
                    detalle={proximo.local.direccion || "Sin dirección cargada"}
                    accion="Ir"
                    href={rutaRuta ?? undefined}
                  />
                ) : null}
                {obligPend ? (
                  <FilaAtencion
                    tono="warn"
                    icono={<IconoTareas />}
                    titulo={`${obligPend} ${obligPend === 1 ? "tarea obligatoria pendiente" : "tareas obligatorias pendientes"}`}
                    detalle={localVisita ? `En ${localVisita.local.nombre}` : "De la visita en curso"}
                    accion="Ver"
                    href={hrefTareas ?? undefined}
                  />
                ) : null}
                {avisosSinLeer.length ? (
                  <FilaAtencion
                    tono="info"
                    icono={<IconoMegafono />}
                    titulo={`${avisosSinLeer.length} ${avisosSinLeer.length === 1 ? "aviso sin leer" : "avisos sin leer"}`}
                    detalle={avisosSinLeer[0].mensaje}
                    accion="Leer"
                    href={rutaAvisos ?? undefined}
                  />
                ) : null}
                {novedadesAbiertas ? (
                  <FilaAtencion
                    tono="info"
                    icono={<IconoAlerta />}
                    titulo={`${novedadesAbiertas} ${novedadesAbiertas === 1 ? "novedad en seguimiento" : "novedades en seguimiento"}`}
                    detalle={datos.primeraNovedad ?? "Esperando respuesta de tu supervisor"}
                    accion="Ver"
                    href={rutaNovedades ?? undefined}
                  />
                ) : null}
              </ListaAtencion>
            </SeccionTablero>

            <SeccionTablero titulo={`Tu ruta de ${cuando}`} resumen={`${r.completadas} de ${r.total} visitados`}>
              {agenda.length ? (
                <ul className="overflow-hidden rounded-2xl border border-line bg-surface-raised shadow-[0_2px_8px_rgba(var(--warm-shadow),0.06)]">
                  {agenda.slice(0, 8).map((a, i) => (
                    <li key={a.id} className="flex min-w-0 items-center gap-3 border-t border-line px-3 py-2.5 first:border-t-0">
                      <span
                        aria-hidden="true"
                        className={`ft-display grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${RUTA_PILL[a.estado]}`}
                      >
                        {i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold text-foreground sm:text-sm">{a.local.nombre}</span>
                        <span className="block truncate text-[11px] text-muted">{a.local.direccion || a.local.id}</span>
                      </span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${RUTA_PILL[a.estado]}`}>
                        {RUTA[a.estado].etiqueta}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted">
                  No tenés locales asignados para {cuando}.
                </p>
              )}
              {rutaRuta && agenda.length ? (
                <Link
                  href={rutaRuta}
                  className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-raised px-3 text-sm font-semibold text-foreground transition-colors hover:border-brand-500 hover:bg-surface-soft ${enfoqueTablero}`}
                >
                  Ver todo en Itinerario <span aria-hidden="true">→</span>
                </Link>
              ) : null}
            </SeccionTablero>
          </div>
        </>
      )}
      {verJornadas && datos ? (
        <JornadasPropias agenda={agenda} cuando={cuando} cerrar={() => setVerJornadas(false)} />
      ) : null}
      {verClientes && datos?.pedidos && rutaPedidos ? (
        <ClientesPedidos
          rutaPedidos={rutaPedidos}
          resumen={datos.pedidos}
          desde={desde}
          hasta={hasta}
          cuando={cuando}
          cerrar={() => setVerClientes(false)}
        />
      ) : null}
    </section>
  );
}

/** Mientras carga "Tu día": la forma de Objetivo, los indicadores y "Atender ahora". */
function EsqueletoMiDia({ objetivos, pedidos }: { objetivos: boolean; pedidos: boolean }) {
  return (
    <div role="status" className="min-w-0 space-y-3">
      <span className="sr-only">Cargando tu día</span>
      {objetivos ? <Skeleton className="h-36 w-full rounded-2xl" /> : null}
      <div className={`grid min-w-0 grid-cols-2 gap-2.5 lg:gap-3 ${pedidos ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
        {Array.from({ length: pedidos ? 6 : 4 }, (_, i) => (
          <div
            key={i}
            className="space-y-2.5 rounded-xl border border-brand-200 bg-brand-100/70 p-3 dark:border-brand-800 dark:bg-brand-900/60 sm:p-4"
          >
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-7 w-1/2" />
            <Skeleton className="h-2 w-full" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        ))}
      </div>
      <Skeleton className="h-14 w-full rounded-2xl" />
    </div>
  );
}

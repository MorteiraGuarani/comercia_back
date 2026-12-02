"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/modal";
import { Skeleton, SkeletonFilas } from "@/components/skeleton";
import { errorBox } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import type { ObjetivosEmpleado } from "@/types/pedido";
import {
  escalaObjetivo,
  guaranies,
  guaraniesCorto,
  mesDePeriodo,
  nombreMesPeriodo,
  periodoObjetivos,
} from "@/utils/pedidos";
import { fechaEnZonaIso } from "@/utils/fechas";
import { IconoCalendario, IconoCheck, IconoFlechaDer, IconoFlechaIzq } from "./ui/iconos-campo";

const COLOR_AVANCE = (avance: number | null) =>
  avance === null
    ? "text-muted"
    : avance >= 100
      ? "text-emerald-700 dark:text-emerald-300"
      : avance >= 70
        ? "text-amber-700 dark:text-amber-300"
        : "text-red-700 dark:text-red-300";

// Un color por línea, en el orden en que se muestran.
const COLORES_LINEA = ["bg-brand-500", "bg-emerald-400", "bg-orange-500", "bg-blue-500", "bg-violet-500", "bg-rose-500"];

/** "+Gs. 163,0M sobre meta" o "Faltan Gs. 12,4M para la meta". */
function diferencia(o: { venta: number; objetivo: number }) {
  const d = o.venta - o.objetivo;
  return { arriba: d >= 0, texto: d >= 0 ? `+${guaraniesCorto(d)} sobre meta` : `Faltan ${guaraniesCorto(-d)} para la meta` };
}

/**
 * Objetivos del mes: primera tarjeta de "Tu día" para quien tiene Pedidos. A lo
 * ancho y destacada; tocarla abre el detalle por línea.
 */
export function TarjetaObjetivos({ objetivos, abrir }: { objetivos: ObjetivosEmpleado | null; abrir: () => void }) {
  const hay = !!objetivos?.lineas.length;
  const { meta, lleno } = escalaObjetivo(objetivos?.avance ?? null);
  const dif = objetivos ? diferencia(objetivos) : null;
  return (
    <button
      type="button"
      onClick={abrir}
      disabled={!objetivos}
      aria-label="Ver objetivos por línea"
      className="flex w-full min-w-0 cursor-pointer flex-col gap-3 rounded-2xl border border-brand-900 bg-brand-800 p-4 text-left text-white shadow-md transition hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-60 dark:border-brand-800 dark:bg-brand-900 dark:hover:bg-brand-800"
    >
      <span className="flex min-w-0 items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-xs font-bold uppercase tracking-wide text-white/90">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent/25 text-accent-on-ink">
            <IconoCheck className="h-4 w-4" />
          </span>
          <span className="truncate">
            Objetivo{objetivos ? ` · ${nombreMesPeriodo(objetivos.periodo)}` : ""}
            {objetivos && objetivos.personas > 1 ? ` · ${objetivos.personas} vendedores` : ""}
          </span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-200">
          Detalle <IconoFlechaDer className="h-3.5 w-3.5" />
        </span>
      </span>

      {!objetivos ? (
        <span className="text-sm text-white/80">No se pudo consultar SAP.</span>
      ) : !hay ? (
        <span className="text-sm text-white/80">Sin objetivos cargados para {mesDePeriodo(objetivos.periodo)}.</span>
      ) : (
        <>
          <span className="flex min-w-0 items-end justify-between gap-3">
            <span className="flex min-w-0 items-end gap-3">
              <span className="ft-display shrink-0 text-4xl font-bold leading-none tabular-nums sm:text-5xl">
                {objetivos.avance ?? "—"}%
              </span>
              {dif ? (
                <span className={`min-w-0 text-xs font-semibold sm:text-sm ${dif.arriba ? "text-emerald-300" : "text-amber-300"}`}>
                  {dif.texto}
                </span>
              ) : null}
            </span>
            <span className="shrink-0 text-right">
              <b className="block text-sm tabular-nums sm:text-base">{guaraniesCorto(objetivos.venta)}</b>
              <span className="block text-[11px] text-white/70 sm:text-xs">Meta {guaraniesCorto(objetivos.objetivo)}</span>
            </span>
          </span>
          <span className="block">
            {/* Cobre hasta la meta; verde lo que la supera; tick blanco en la meta. */}
            <span className="relative block h-2.5 w-full overflow-hidden rounded-full bg-white/15">
              <span className="absolute inset-y-0 left-0 bg-accent-on-ink" style={{ width: `${Math.min(lleno, meta)}%` }} />
              {lleno > meta ? (
                <span className="absolute inset-y-0 bg-emerald-400" style={{ left: `${meta}%`, width: `${lleno - meta}%` }} />
              ) : null}
              <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white" style={{ left: `${meta}%` }} />
            </span>
            <span className="relative mt-1 flex justify-between text-[11px] text-white/70">
              <span>0%</span>
              {lleno > meta ? (
                <>
                  <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${Math.max(meta, 12)}%` }}>
                    ▲ Meta 100%
                  </span>
                  <span>{objetivos.avance}% alcanzado</span>
                </>
              ) : (
                <span>Meta 100%</span>
              )}
            </span>
          </span>
        </>
      )}
    </button>
  );
}

/**
 * KPI Pedidos de Inicio (página KPI Pedidos en Acceso por empresa): el objetivo
 * del mes propio o, para quien tiene gente a cargo, sumado con su cadena.
 */
export function KpiPedidos({ periodo }: { periodo: string }) {
  // Por período; null = SAP no respondió.
  const [cargados, setCargados] = useState<Record<string, ObjetivosEmpleado | null>>({});
  const [ver, setVer] = useState(false);
  const listo = periodo in cargados;

  useEffect(() => {
    if (listo) return;
    const control = new AbortController();
    apiFetch<ObjetivosEmpleado>(`/kpi-pedidos?periodo=${encodeURIComponent(periodo)}`, { signal: control.signal })
      .then((d) => setCargados((c) => ({ ...c, [periodo]: d })))
      .catch(() => {
        if (!control.signal.aborted) setCargados((c) => ({ ...c, [periodo]: null }));
      });
    return () => control.abort();
  }, [periodo, listo]);

  if (!listo) return <Skeleton className="h-36 w-full rounded-2xl" />;
  const objetivos = cargados[periodo];
  return (
    <>
      <TarjetaObjetivos objetivos={objetivos} abrir={() => setVer(true)} />
      {ver && objetivos ? <ObjetivosVendedor inicial={objetivos} cerrar={() => setVer(false)} /> : null}
    </>
  );
}

const MESES = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString("es-PY", { month: "short" }).replace(".", ""),
);

/** Calendario de meses (MM/AA) hasta el mes actual. Va dentro del cuerpo del modal: flotando, el modal lo recortaba. */
function SelectorPeriodo({ periodo, onCambiar, onCerrar }: { periodo: string; onCambiar: (p: string) => void; onCerrar: () => void }) {
  const actual = periodoObjetivos(fechaEnZonaIso(new Date()));
  const anioActual = 2000 + Number(actual.slice(3));
  const [anio, setAnio] = useState(2000 + Number(periodo.slice(3)));
  return (
        <div
          id="objetivos-periodo"
          role="dialog"
          aria-label="Período"
          onKeyDown={(e) => e.key === "Escape" && onCerrar()}
          className="mb-3 rounded-xl border border-line bg-surface-raised p-3 sm:ml-auto sm:w-64"
        >
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Año anterior" onClick={() => setAnio((a) => a - 1)}
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg hover:bg-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
              <IconoFlechaIzq className="h-4 w-4" />
            </button>
            <b className="text-sm text-foreground">{anio}</b>
            <button type="button" aria-label="Año siguiente" disabled={anio >= anioActual} onClick={() => setAnio((a) => a + 1)}
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg hover:bg-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-40">
              <IconoFlechaDer className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {MESES.map((nombre, i) => {
              const valor = `${String(i + 1).padStart(2, "0")}/${String(anio).slice(2)}`;
              const futuro = anio > anioActual || (anio === anioActual && i + 1 > Number(actual.slice(0, 2)));
              const elegido = valor === periodo;
              return (
                <button key={valor} type="button" disabled={futuro} aria-pressed={elegido}
                  onClick={() => { onCambiar(valor); onCerrar(); }}
                  className={`min-h-10 cursor-pointer rounded-lg text-sm font-semibold capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-40 ${
                    elegido ? "bg-brand-800 text-white dark:bg-brand-700" : "text-foreground hover:bg-surface-soft"
                  }`}>
                  {nombre}
                </button>
              );
            })}
          </div>
        </div>
  );
}

/** Detalle de Objetivos: avance general compacto y desglose por línea, de cualquier mes. */
export function ObjetivosVendedor({ inicial, cerrar }: { inicial: ObjetivosEmpleado; cerrar: () => void }) {
  const [periodo, setPeriodo] = useState(inicial.periodo);
  const [eligiendoMes, setEligiendoMes] = useState(false);
  const [orden, setOrden] = useState<"venta" | "avance">("venta");
  const [cargados, setCargados] = useState<Record<string, ObjetivosEmpleado>>({ [inicial.periodo]: inicial });
  // Por período: volver a un mes que falló muestra su error sin limpiar nada en el efecto.
  const [errores, setErrores] = useState<Record<string, string>>({});
  const datos = cargados[periodo] ?? null;
  const error = errores[periodo] ?? "";

  useEffect(() => {
    if (cargados[periodo] || errores[periodo]) return;
    const control = new AbortController();
    apiFetch<ObjetivosEmpleado>(`/kpi-pedidos?periodo=${encodeURIComponent(periodo)}`, { signal: control.signal })
      .then((d) => setCargados((c) => ({ ...c, [periodo]: d })))
      .catch((e: unknown) => {
        if (!control.signal.aborted)
          setErrores((x) => ({ ...x, [periodo]: e instanceof Error ? e.message : "No se pudieron consultar los objetivos" }));
      });
    return () => control.abort();
  }, [periodo, cargados, errores]);

  const total = datos?.venta ?? 0;
  const lineas = [...(datos?.lineas ?? [])].sort((a, b) =>
    orden === "venta" ? b.venta - a.venta : (b.avance ?? -1) - (a.avance ?? -1),
  );
  const dif = datos ? diferencia(datos) : null;
  const mes = mesDePeriodo(periodo).replace(" de ", " ");
  const titulo = `Objetivo · ${mes.charAt(0).toUpperCase()}${mes.slice(1)}`;

  return (
    <Modal
      textoCerrar="Cerrar"
      titulo={titulo}
      abierto
      hojaMovil
      ancho="lg"
      onCerrar={cerrar}
      encabezado={
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-brand-600 dark:text-brand-200">Desglose por línea</p>
            <p className="truncate text-base font-extrabold text-foreground sm:text-lg">{titulo}</p>
          </div>
          <button
            type="button"
            onClick={() => setEligiendoMes((v) => !v)}
            aria-expanded={eligiendoMes}
            aria-controls="objetivos-periodo"
            aria-label="Elegir período"
            title="Elegir período"
            className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-line bg-surface-raised text-accent-ink transition hover:border-accent-ink hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <IconoCalendario className="h-5 w-5" />
          </button>
        </div>
      }
    >
      {eligiendoMes ? (
        <SelectorPeriodo periodo={periodo} onCambiar={setPeriodo} onCerrar={() => setEligiendoMes(false)} />
      ) : null}
      {error ? (
        <p className={errorBox}>{error}</p>
      ) : !datos ? (
        <SkeletonFilas etiqueta="Cargando objetivos" filas={4} className="rounded-xl border border-line bg-surface-raised p-3" />
      ) : !datos.lineas.length ? (
        <p className="rounded-xl border border-line bg-surface-raised p-4 text-center text-sm text-muted">
          {datos.personas > 1 ? "Tu equipo no tiene" : "No tenés"} objetivos cargados para {mesDePeriodo(periodo)}.
        </p>
      ) : (
        <div className="min-w-0 space-y-3">
          <div className="rounded-xl bg-brand-800 p-3 text-white dark:bg-brand-900">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-white/75">Avance general</p>
                <p className="ft-display text-2xl font-bold leading-tight tabular-nums">{datos.avance ?? "—"}%</p>
              </div>
              {dif ? (
                <span className={`rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold ${dif.arriba ? "text-emerald-200" : "text-amber-200"}`}>
                  {dif.texto}
                </span>
              ) : null}
            </div>
            <div className="mt-2 flex justify-between gap-2 border-t border-white/15 pt-2 text-xs">
              <span className="min-w-0">
                <span className="block text-white/70">Vendido</span>
                <b className="tabular-nums">{guaranies(datos.venta)}</b>
              </span>
              <span className="min-w-0 text-right">
                <span className="block text-white/70">Meta mensual</span>
                <b className="tabular-nums">{guaranies(datos.objetivo)}</b>
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted">Ordenar por:</span>
            <div role="group" aria-label="Ordenar líneas" className="flex gap-1.5">
              {([["venta", "Venta Gs."], ["avance", "% Logro"]] as const).map(([v, t]) => (
                <button key={v} type="button" aria-pressed={orden === v} onClick={() => setOrden(v)}
                  className={`min-h-9 cursor-pointer whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    orden === v ? "border-brand-800 bg-brand-800 text-white dark:border-brand-700 dark:bg-brand-700" : "border-line bg-surface-raised text-foreground hover:bg-surface-soft"
                  }`}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          <ul aria-label="Objetivos por línea" className="min-w-0 space-y-2">
            {lineas.map((l) => {
              const { meta, lleno } = escalaObjetivo(l.avance);
              const d = diferencia(l);
              // El color sigue a la línea aunque cambie el orden.
              const color = COLORES_LINEA[datos.lineas.indexOf(l) % COLORES_LINEA.length];
              return (
                <li key={l.metrica} className="min-w-0 space-y-2 rounded-xl border border-line bg-surface-raised p-3">
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${color}`} aria-hidden="true" />
                      <b className="truncate text-sm uppercase text-foreground">{l.metrica}</b>
                      <span className="shrink-0 rounded-md bg-surface-soft px-1.5 py-0.5 text-[11px] font-semibold text-muted">
                        {total ? Math.round((l.venta / total) * 1000) / 10 : 0}% peso
                      </span>
                    </span>
                    <b className={`shrink-0 text-xl tabular-nums ${COLOR_AVANCE(l.avance)}`}>{l.avance ?? "—"}%</b>
                  </div>
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-stone-700">
                    <span className={`absolute inset-y-0 left-0 rounded-full ${color}`} style={{ width: `${lleno}%` }} />
                    <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-stone-800 dark:bg-stone-200" style={{ left: `${meta}%` }} title="Meta" />
                  </div>
                  <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate text-muted">
                      <b className="tabular-nums text-foreground">{guaranies(l.venta)}</b> / {guaraniesCorto(l.objetivo)}
                    </span>
                    <b className={`shrink-0 tabular-nums ${d.arriba ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
                      {d.arriba ? "+" : "-"}{guaraniesCorto(Math.abs(l.venta - l.objetivo))}
                    </b>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Modal>
  );
}

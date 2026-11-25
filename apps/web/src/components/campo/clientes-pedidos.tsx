"use client";

import Link from "next/link";
import { useState } from "react";
import { Modal } from "@/components/modal";
import { Paginacion } from "@/components/paginacion";
import { SkeletonFilas } from "@/components/skeleton";
import { errorBox } from "@/components/ui";
import { useListaCampo } from "@/hooks/use-lista-campo";
import type { ClienteResumenPedidos, ResumenPedidos } from "@/types/pedido";
import { horaOFechaCorta } from "@/utils/fechas";
import { guaranies } from "@/utils/pedidos";
import { BarraSegmentos } from "./ui/barra-segmentos";

const VISTAS = [
  { id: "si", nombre: "Con pedido" },
  { id: "no", nombre: "Sin pedido" },
] as const;

/**
 * Tarjeta Clientes de "Tu día": cuántos clientes de su jornada ya pidieron en el período y
 * quiénes pidieron (primero, con cuánto) o quiénes faltan. Tocar uno que pidió
 * lo abre en Pedidos, que lo verifica como al elegirlo en el buscador.
 */
export function ClientesPedidos({
  resumen,
  desde,
  hasta,
  cuando,
  rutaPedidos,
  cerrar,
}: {
  resumen: ResumenPedidos;
  desde: string;
  hasta: string;
  cuando: string;
  rutaPedidos: string;
  cerrar: () => void;
}) {
  const [con, setCon] = useState<"no" | "si">("si");
  const { datos, error, limit, setPage, setLimit } = useListaCampo<ClienteResumenPedidos>(
    `/pedidos/resumen/clientes?desde=${desde}&hasta=${hasta}&con=${con}`,
    0,
    7,
  );

  return (
    <Modal textoCerrar="Cerrar" titulo="Tus clientes" abierto hojaMovil ancho="lg" onCerrar={cerrar}>
      <div className="min-w-0 space-y-3">
        <div className="min-w-0 space-y-2 rounded-xl border border-line bg-surface-raised p-3">
          <p className="text-sm text-foreground">
            <b>
              {resumen.clientesConPedido} de {resumen.clientesJornada}
            </b>{" "}
            clientes de tu jornada con pedido {cuando}
          </p>
          <BarraSegmentos
            total={resumen.clientesJornada}
            segmentos={[
              {
                valor: resumen.clientesConPedido,
                clase: "bg-emerald-600 dark:bg-emerald-500",
                etiqueta: "con pedido",
              },
            ]}
          />
          <p className="text-xs text-muted">
            {resumen.pedidos} {resumen.pedidos === 1 ? "pedido" : "pedidos"} ·{" "}
            <b className="text-foreground">{guaranies(resumen.monto)}</b>
          </p>
        </div>

        <div role="group" aria-label="Qué clientes ver" className="grid grid-cols-2 gap-1 rounded-full border border-line bg-surface-soft p-1">
          {VISTAS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={con === v.id}
              onClick={() => {
                setCon(v.id);
                setPage(1);
              }}
              className={`min-h-11 cursor-pointer whitespace-nowrap rounded-full px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                con === v.id
                  ? "bg-surface-raised text-foreground shadow-sm"
                  : "text-muted hover:bg-surface-raised/60 hover:text-foreground"
              }`}
            >
              {v.nombre}
            </button>
          ))}
        </div>

        {error ? (
          <p className={errorBox}>{error}</p>
        ) : !datos ? (
          <SkeletonFilas etiqueta="Cargando clientes" className="rounded-xl border border-line bg-surface-raised p-3" />
        ) : !datos.total ? (
          <p className="rounded-xl border border-line bg-surface-raised p-4 text-center text-sm text-muted">
            {!resumen.clientesJornada
              ? `No tenés clientes en tu jornada ${cuando}.`
              : con === "no"
                ? `Todos los clientes de tu jornada tienen pedido ${cuando}.`
                : `Ningún cliente de tu jornada pidió ${cuando}.`}
          </p>
        ) : (
          <>
            <ul
              aria-label={con === "no" ? "Clientes sin pedido" : "Clientes con pedido"}
              className="min-w-0 rounded-xl border border-line bg-surface-raised px-3"
            >
              {datos.items.map((c) => {
                const contenido = (
                  <>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{c.nombre}</p>
                      <p className="truncate text-xs text-muted">
                        {c.cardCode}
                        {c.ultimo ? ` · último ${horaOFechaCorta(c.ultimo)}` : ""}
                      </p>
                    </div>
                    {c.pedidos ? (
                      <div className="shrink-0 text-right">
                        <b className="text-sm tabular-nums text-foreground">{guaranies(c.monto)}</b>
                        <p className="text-xs text-muted">
                          {c.pedidos} {c.pedidos === 1 ? "pedido" : "pedidos"}
                        </p>
                      </div>
                    ) : null}
                  </>
                );
                const fila = "flex min-w-0 items-center justify-between gap-3 py-2.5";
                return (
                  <li key={c.cardCode} className="border-t border-line first:border-t-0">
                    {c.pedidos ? (
                      <Link
                        href={`${rutaPedidos}?cliente=${encodeURIComponent(c.cardCode)}&nombre=${encodeURIComponent(c.nombre)}`}
                        aria-label={`Abrir ${c.nombre} en Pedidos`}
                        className={`${fila} -mx-3 cursor-pointer rounded-lg px-3 transition hover:bg-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus`}
                      >
                        {contenido}
                      </Link>
                    ) : (
                      <div className={fila}>{contenido}</div>
                    )}
                  </li>
                );
              })}
            </ul>
            <Paginacion
              page={datos.page}
              totalPages={datos.totalPages}
              total={datos.total}
              limit={limit}
              onPageChange={setPage}
              onLimitChange={(n) => {
                setLimit(n);
                setPage(1);
              }}
              desplazarAlInicio={false}
            />
          </>
        )}
      </div>
    </Modal>
  );
}

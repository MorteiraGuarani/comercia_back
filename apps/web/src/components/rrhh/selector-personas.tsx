"use client";

import { useState } from "react";
import { SelectorPaginado } from "@/components/selector-paginado";
import type { OpcionSelector } from "@/types/opcion-selector";

/** Busca personas en el servidor y deja elegir una o más (quedan como chips). */
export function SelectorPersonas({
  etiqueta,
  url,
  elegidas,
  onChange,
}: {
  etiqueta: string;
  url: string;
  elegidas: OpcionSelector[];
  onChange: (personas: OpcionSelector[]) => void;
}) {
  // Remontar el campo tras elegir lo deja vacío para sumar otra persona.
  const [revision, setRevision] = useState(0);

  return (
    <div className="min-w-0 space-y-2">
      <SelectorPaginado
        key={`${url}|${revision}`}
        url={url}
        etiqueta={etiqueta}
        value=""
        onChange={() => {}}
        onSeleccionar={(p) => {
          // Solo remontar si es nueva: con una única opción se elige sola y no debe repetirse.
          if (elegidas.some((e) => e.id === p.id)) return;
          onChange([...elegidas, p]);
          setRevision((r) => r + 1);
        }}
        buscable
        conDescripcion
        placeholder={elegidas.length ? "Agregar otra persona" : "Escribí un nombre"}
      />
      {elegidas.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${etiqueta}: elegidas`}>
          {elegidas.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                aria-label={`Quitar ${p.nombre ?? p.id}`}
                onClick={() => onChange(elegidas.filter((e) => e.id !== p.id))}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface-soft px-3 text-xs font-semibold text-foreground hover:border-red-300 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus dark:hover:border-red-700 dark:hover:text-red-300"
              >
                {p.nombre ?? p.id}
                <span aria-hidden>×</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

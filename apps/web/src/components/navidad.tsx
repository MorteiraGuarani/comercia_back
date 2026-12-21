"use client";

import { useEffect, useRef, useState } from "react";

// Igual que Primera Línea v2 (Navidad.tsx): luces bajo la barra y el Grinch una vez por hora.

/** Decoración de Navidad: del 1 de diciembre al 6 de enero (Reyes). */
const esNavidad = (fecha = new Date()) =>
  fecha.getMonth() === 11 || (fecha.getMonth() === 0 && fecha.getDate() <= 6);

// Las luces y el Grinch son ilustración: tienen sus propios colores y se ven igual en los dos modos.
const COLORES = ["text-red-500", "text-amber-300", "text-emerald-500", "text-sky-400"];

function Tira({ focos, className }: { focos: number; className: string }) {
  // Un tramo de cable por foco: cuelga de y=1 y baja hasta y=11 en el medio, donde va el foco.
  const cable = Array.from({ length: focos }, (_, k) => ` Q${k + 0.5} 11 ${k + 1} 1`).join("");
  return (
    <div className={`relative h-5 ${className}`}>
      <svg
        viewBox={`0 0 ${focos} 12`}
        preserveAspectRatio="none"
        className="absolute inset-x-0 top-0 h-3 w-full text-emerald-900/45 dark:text-emerald-100/35"
      >
        <path
          d={`M0 1${cable}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {Array.from({ length: focos }, (_, k) => (
        <span
          key={k}
          className={`absolute top-[5px] flex -translate-x-1/2 flex-col items-center ${COLORES[k % COLORES.length]}`}
          style={{
            left: `${((k + 0.5) / focos) * 100}%`,
            rotate: `${k % 2 ? 9 : -9}deg`,
            transformOrigin: "top",
          }}
        >
          <span className="h-1 w-1 rounded-[1px] bg-emerald-950/60 dark:bg-emerald-100/50" />
          <span
            className="foco-navidad h-2.5 w-[7px] rounded-full bg-current shadow-[0_0_7px_1px_currentColor]"
            style={{ animationDelay: `${((k * 0.37) % 1.8).toFixed(2)}s` }}
          />
        </span>
      ))}
    </div>
  );
}

/** Guirnalda de luces que cuelga del borde inferior de la barra de arriba. */
export function LucesNavidad() {
  if (!esNavidad()) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-8 top-full -mt-1.5 lg:inset-x-12"
    >
      <Tira focos={14} className="sm:hidden" />
      <Tira focos={32} className="hidden sm:block" />
    </div>
  );
}

const CLAVE = "comercia.duende";
const HORA = 3_600_000;

type Visita = { lado: "izquierda" | "derecha"; alto: number; vez: number };

/** Una vez por hora el Grinch se asoma por un costado agarrando el borde y se ríe unos segundos. */
export function DuendeNavidad() {
  const [visita, setVisita] = useState<Visita | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!esNavidad() || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // La primera vez aparece a los 20 segundos; después, una vez por hora entre todas las pestañas.
    if (localStorage.getItem(CLAVE) === null)
      localStorage.setItem(CLAVE, String(Date.now() - HORA + 20_000));
    const revisar = () => {
      if (
        document.visibilityState !== "visible" ||
        Date.now() - Number(localStorage.getItem(CLAVE)) < HORA
      )
        return;
      localStorage.setItem(CLAVE, String(Date.now()));
      setVisita((prev) => ({
        lado: Math.random() < 0.5 ? "izquierda" : "derecha",
        alto: 18 + Math.random() * 16,
        vez: (prev?.vez ?? 0) + 1,
      }));
      const audio = (audioRef.current ??= new Audio("/navidad/risa-grinch.mp3"));
      audio.volume = 0.55;
      audio.currentTime = 0;
      // El navegador bloquea el sonido si todavía no hubo interacción con la página.
      void audio.play().catch(() => {});
    };
    const reloj = window.setInterval(revisar, 10_000);
    return () => {
      window.clearInterval(reloj);
      audioRef.current?.pause();
    };
  }, []);

  if (!visita) return null;
  const derecha = visita.lado === "derecha";
  return (
    <div
      key={visita.vez}
      aria-hidden="true"
      onAnimationEnd={(evento) => {
        if (evento.target === evento.currentTarget) setVisita(null);
      }}
      className={`duende-${visita.lado} pointer-events-none fixed z-50 w-24 sm:w-32 lg:w-36 ${derecha ? "right-0" : "left-0"}`}
      style={{ top: `${visita.alto}%` }}
    >
      <p
        className={`duende-globo absolute top-10 rounded-2xl border border-line bg-surface/95 px-3 py-1.5 text-sm font-bold whitespace-nowrap text-foreground shadow-lg backdrop-blur-md ${
          derecha ? "right-[92%] rounded-br-sm" : "left-[92%] rounded-bl-sm"
        }`}
      >
        ¡Je, je, je!
      </p>
      <div className={derecha ? "" : "-scale-x-100"}>
        {/* eslint-disable-next-line @next/next/no-img-element -- adorno decorativo, no necesita optimización */}
        <img
          src="/navidad/grinch.webp"
          alt=""
          width={110}
          height={285}
          decoding="async"
          className="duende-imagen-risa block h-auto w-full select-none drop-shadow-[0_10px_22px_rgba(0,0,0,0.3)]"
        />
      </div>
    </div>
  );
}

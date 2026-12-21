"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, m } from "motion/react";
import { apiFetch, ApiError } from "@/lib/api";
import { borrarCacheSesion } from "@/lib/cache-sesion";
import {
  borrarSesionSinConexion,
  guardarSesionSinConexion,
  leerSesionSinConexion,
} from "@/lib/sesion-sin-conexion";
import type { UsuarioSesion } from "@/types/usuario";
import type { ModuloMenu } from "@/types/plataforma";
import { BrandMark } from "@/components/auth-shell";
import { BotonTema } from "@/components/boton-tema";
import { BotonInstalarPwa } from "@/components/instalacion-pwa";
import { BadgeNotificaciones } from "@/components/campo/badge-notificaciones";
import { SincronizadorInventario } from "@/components/campo/sincronizador-inventario";
import { SincronizadorTareas } from "@/components/campo/sincronizador-tareas";
import { SincronizadorMarcas } from "@/components/campo/sincronizador-marcas";
import { EmisorUbicacion } from "@/components/campo/emisor-ubicacion";
import { SelectorEquipoGestion } from "@/components/campo/selector-equipo-gestion";
import { esInicioJefatura } from "@/utils/inicio-jefatura";
import { PerfilModal } from "@/components/perfil/perfil-modal";
import { urlFotoPerfil } from "@/lib/api-perfil";
import { PantallaCarga } from "@/components/pantalla-carga";
import { PanelProvider } from "@/components/panel/contexto";
import { IconoModulo, resolverIconoPagina } from "@/components/panel/iconos";
import { IconoCaja } from "@/components/campo/ui/iconos-campo";
import { EVENTO_PLATAFORMA_ACTUALIZADA } from "@/lib/eventos-plataforma";
import { BotonSubir } from "@/components/boton-subir";
import { etiquetaPaginaMenu, sinMisTareas } from "@/utils/nombres-menu";
import { EnlacePanel } from "@/components/panel/enlace-panel";
import { useDisponibilidadTareas } from "@/hooks/use-disponibilidad-tareas";
import { DuendeNavidad, LucesNavidad } from "@/components/navidad";
import { PAGINA_KPI_PEDIDOS, puedeUsarPedidos } from "@/utils/pedidos";

const cargarAnimaciones = () =>
  import("@/lib/funciones-animacion").then((modulo) => modulo.default);

export default function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);
  const [modulos, setModulos] = useState<ModuloMenu[]>([]);
  const [cargando, setCargando] = useState(true);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [masAbierto, setMasAbierto] = useState(false);
  const [datosAbierto, setDatosAbierto] = useState(false);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const tareasDisponibles = useDisponibilidadTareas(
    usuario?.id,
    modulos,
    pathname,
  );

  useEffect(() => {
    Promise.all([
      apiFetch<{ usuario: UsuarioSesion }>("/auth/me"),
      apiFetch<{ modulos: ModuloMenu[] }>("/mi-plataforma").catch(() => null),
    ])
      .then(([me, menu]) => {
        setUsuario(me.usuario);
        setModulos(sinMisTareas(menu?.modulos ?? []));
        if (menu)
          guardarSesionSinConexion({
            usuario: me.usuario,
            modulos: menu.modulos,
          });
      })
      .catch((e: unknown) => {
        // Sin señal (o sin servidor) se abre con la última sesión del equipo.
        const guardada =
          e instanceof ApiError && [0, 502, 503, 504].includes(e.status)
            ? leerSesionSinConexion()
            : null;
        if (guardada) {
          setUsuario(guardada.usuario);
          setModulos(sinMisTareas(guardada.modulos));
          return;
        }
        borrarSesionSinConexion();
        router.replace("/login");
      })
      .finally(() => setCargando(false));
  }, [router]);

  useEffect(() => {
    let vigente = true;
    const actualizarMenu = () => {
      void apiFetch<{ modulos: ModuloMenu[] }>("/mi-plataforma")
        .then((menu) => {
          if (vigente) setModulos(sinMisTareas(menu.modulos));
        })
        .catch(() => undefined);
    };
    window.addEventListener(EVENTO_PLATAFORMA_ACTUALIZADA, actualizarMenu);
    return () => {
      vigente = false;
      window.removeEventListener(EVENTO_PLATAFORMA_ACTUALIZADA, actualizarMenu);
    };
  }, []);

  useEffect(() => {
    if (!menuAbierto) return;
    function fuera(e: MouseEvent | TouchEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMenuAbierto(false);
    }
    document.addEventListener("mousedown", fuera);
    document.addEventListener("touchstart", fuera);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("touchstart", fuera);
    };
  }, [menuAbierto]);

  async function cerrarSesion() {
    if (cerrandoSesion) return;
    setCerrandoSesion(true);
    try {
      await apiFetch("/auth/logout", { method: "POST" }).catch(() => undefined);
      borrarCacheSesion();
      borrarSesionSinConexion();
      router.replace("/login");
    } finally {
      setCerrandoSesion(false);
    }
  }

  // Value estable del contexto: solo cambia cuando cambian usuario o módulos
  const valorPanel = useMemo(
    () => (usuario ? { usuario, modulos, tareasDisponibles } : null),
    [usuario, modulos, tareasDisponibles],
  );

  if (cargando || !usuario || !valorPanel) {
    return <PantallaCarga visible mensaje="Cargando tu panel" />;
  }

  const iniciales =
    `${usuario.nombre[0] ?? ""}${usuario.apellido[0] ?? ""}`.toUpperCase();
  const itemMenu =
    "flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left text-sm transition hover:bg-surface-soft focus-visible:bg-surface-soft focus-visible:outline-none";

  // Avisos y novedades se abren desde la campana de notificaciones (pestañas,
  // alta e historial), así no ocupan lugar en el menú.
  const soloEnCampana = (moduloRuta: string, paginaRuta: string) =>
    (moduloRuta === "gestion-campo" || moduloRuta === "mi-jornada") &&
    (paginaRuta === "avisos" || paginaRuta === "novedades");
  // El catálogo de locales de supervisores, team leaders y back office se abre
  // como "Administración" desde el menú del perfil, no desde la barra.
  const enPerfil = (moduloRuta: string, paginaRuta: string) =>
    !usuario.esSuperadmin &&
    moduloRuta === "gestion-campo" &&
    paginaRuta === "locales";
  const tieneInventarios = modulos.some(
    (m) =>
      m.ruta === "inventarios" && m.paginas.some((p) => p.ruta === "cargas"),
  );
  const tieneAdministracion = modulos.some(
    (m) =>
      m.ruta === "gestion-campo" && m.paginas.some((p) => p.ruta === "locales"),
  );
  const enlaces: {
    href: string;
    nombre: string;
    icono: string;
    disabled: boolean;
    motivo?: string;
  }[] = [
    { href: "/panel", nombre: "Inicio", icono: "inicio", disabled: false },
    ...(usuario.esAdminTi && !usuario.esSuperadmin ? [
      { href: "/panel/organigrama", nombre: "Organigrama", icono: "inicio", disabled: false },
      { href: "/panel/auditoria", nombre: "Auditoría", icono: "inicio", disabled: false },
      { href: "/panel/admin", nombre: "Administración", icono: "inicio", disabled: false },
      { href: "/panel/ubicaciones", nombre: "Ubicaciones", icono: "inicio", disabled: false },
    ] : []),
    // shortcut: Pedidos fijo para Admin TI y usuarios de prueba; quitar al pasarlo a Acceso por empresa.
    ...(puedeUsarPedidos(usuario) && !usuario.esSuperadmin
      ? [{ href: "/panel/pedidos", nombre: "Pedidos", icono: "pedidos", disabled: false }]
      : []),
    ...modulos.flatMap((m) =>
      m.paginas
        .filter(
          (p) =>
            !soloEnCampana(m.ruta, p.ruta) &&
            !enPerfil(m.ruta, p.ruta) &&
            m.ruta !== "inventarios" &&
            // El inventario se carga desde el Itinerario, no desde el menú.
            !(m.ruta === "mi-jornada" && p.ruta === "inventario") &&
            // KPI Pedidos es un permiso: se ve en Inicio.
            p.ruta !== PAGINA_KPI_PEDIDOS,
        )
        .map((p) => ({
          href: `/panel/${m.ruta}/${p.ruta}`,
          nombre: etiquetaPaginaMenu(m.ruta, p.ruta, p.nombre),
          disabled: p.ruta === "tareas" && tareasDisponibles[m.ruta] === false,
          icono: resolverIconoPagina({
            moduloRuta: m.ruta,
            moduloIcono: m.icono,
            paginaRuta: p.ruta,
            paginaIcono: p.icono,
          }),
        })),
    ),
  ];
  // Desempeño (gestion-campo/visitas o, del jefe, jefatura/desempeno) va
  // segundo, después de Inicio.
  const presentismo = enlaces.findIndex(
    (e) =>
      e.href === "/panel/jefatura/desempeno" ||
      e.href === "/panel/gestion-campo/visitas",
  );
  if (presentismo > 1) enlaces.splice(1, 0, ...enlaces.splice(presentismo, 1));
  const tieneInventario = modulos.some(
    (m) =>
      m.ruta === "mi-jornada" && m.paginas.some((p) => p.ruta === "inventario"),
  );
  const esTeamLeader = ["teamleader", "teamleaderimpulsador"].includes(
    usuario.rol?.descripcion.toLowerCase().replace(/[^a-z]/g, "") ?? "",
  );
  const tieneAccesoUbicaciones = modulos.some(
    (m) =>
      (m.ruta === "mi-jornada" &&
        m.paginas.some((p) => p.ruta === "locales" || p.ruta === "tareas")) ||
      (esTeamLeader &&
        m.ruta === "gestion-campo" &&
        m.paginas.some((p) => p.ruta === "locales")),
  );
  const activo = (href: string) =>
    href === "/panel" ? pathname === "/panel" : pathname === href;
  const tieneMasEnlaces = enlaces.length > 5;
  const enlacesIniciales = tieneMasEnlaces
    ? enlaces.slice(0, 4)
    : enlaces.slice(0, 5);
  const enlacesBarra = enlacesIniciales;
  const enlacesMas = tieneMasEnlaces
    ? enlaces.filter((enlace) => !enlacesBarra.includes(enlace))
    : [];
  const masActivo = enlacesMas.some((enlace) => activo(enlace.href));

  return (
    <LazyMotion features={cargarAnimaciones}>
      <PanelProvider value={valorPanel}>
        <div className="relative isolate flex min-h-dvh w-full max-w-full flex-col overflow-x-clip bg-background">
          <div
            aria-hidden
            className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_94%_4%,color-mix(in_srgb,var(--accent)_10%,transparent),transparent_27rem)]"
          />
          {/* Barra superior */}
          <header className="sticky top-0 z-40 flex w-full min-w-0 items-center justify-between gap-2 border-b border-line bg-surface-raised px-3 py-2.5 shadow-[0_8px_28px_rgba(var(--warm-shadow),0.09)] sm:px-5 lg:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarVisible((v) => !v)}
                aria-label={sidebarVisible ? "Ocultar menú" : "Mostrar menú"}
                aria-expanded={sidebarVisible}
                className="hidden h-10 w-10 place-items-center rounded-xl border border-transparent text-muted transition hover:border-line hover:bg-surface-soft hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand-600/40 lg:grid"
              >
                <svg
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="h-5 w-5"
                  aria-hidden
                >
                  <path
                    fillRule="evenodd"
                    d="M2 4.75A.75.75 0 012.75 4h14.5a.75.75 0 010 1.5H2.75A.75.75 0 012 4.75zM2 10a.75.75 0 01.75-.75h14.5a.75.75 0 010 1.5H2.75A.75.75 0 012 10zm0 5.25a.75.75 0 01.75-.75h14.5a.75.75 0 010 1.5H2.75a.75.75 0 01-.75-.75z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
              <Link href="/panel" aria-label="Inicio" className="shrink-0">
                <BrandMark />
              </Link>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              {!usuario.esAdminTi && <BadgeNotificaciones />}
              <BotonTema />
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuAbierto((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={menuAbierto}
                  className="flex min-h-11 items-center gap-1 rounded-xl px-1 py-1 transition hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-brand-600/40 sm:gap-2.5 sm:px-2 sm:py-1.5"
                >
                  {usuario.fotoPerfilVersion ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={urlFotoPerfil(usuario.fotoPerfilVersion)}
                      alt=""
                      className="h-9 w-9 rounded-full border border-brand-700/10 object-cover"
                    />
                  ) : (
                    <span className="grid h-9 w-9 place-items-center rounded-full border border-brand-700/10 bg-brand-100 text-sm font-extrabold text-brand-900 dark:bg-brand-950 dark:text-brand-100">
                      {iniciales}
                    </span>
                  )}
                  <span className="hidden min-w-0 max-w-44 text-left sm:block">
                    <span className="block truncate text-sm font-semibold leading-tight">
                      {usuario.nombre} {usuario.apellido}
                    </span>
                    <span className="block text-xs text-muted">
                      {usuario.esSuperadmin
                        ? "Superadmin"
                        : (usuario.rol?.descripcion ?? "Sin rol asignado")}
                    </span>
                  </span>
                  <svg
                    aria-hidden
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className={`h-4 w-4 text-muted transition-transform ${menuAbierto ? "rotate-180" : ""}`}
                  >
                    <path
                      fillRule="evenodd"
                      d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>

                <AnimatePresence>
                  {menuAbierto && (
                    <m.div
                      initial={{ opacity: 0, scale: 0.95, y: -4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97, y: -4 }}
                      transition={{ duration: 0.14, ease: "easeOut" }}
                      style={{ transformOrigin: "top right" }}
                      role="menu"
                      className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-line bg-surface-raised py-1.5 shadow-[0_20px_55px_rgba(var(--warm-shadow),0.18)]"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuAbierto(false);
                          setDatosAbierto(true);
                        }}
                        className={itemMenu}
                      >
                        <IconoPersona /> Mis Datos
                      </button>
                      {(tieneInventarios || usuario.esSuperadmin) && (
                        <Link
                          role="menuitem"
                          href="/panel/inventarios"
                          onClick={() => setMenuAbierto(false)}
                          className={itemMenu}
                        >
                          <IconoCaja className="h-4 w-4" /> Inventario
                        </Link>
                      )}
                      {tieneAdministracion && !usuario.esSuperadmin && (
                        <Link
                          role="menuitem"
                          href="/panel/gestion-campo/locales"
                          onClick={() => setMenuAbierto(false)}
                          className={itemMenu}
                        >
                          <IconoEngranaje /> Administración
                        </Link>
                      )}
                      {usuario.puedeAdministrarUsuarios && !usuario.esAdminTi && (
                        <Link
                          role="menuitem"
                          href="/panel/usuarios"
                          onClick={() => setMenuAbierto(false)}
                          className={itemMenu}
                        >
                          <IconoPersona /> Usuarios
                        </Link>
                      )}
                      {(usuario.esSuperadmin || usuario.esAdminTi) && (
                        <Link
                          role="menuitem"
                          href="/panel/admin"
                          onClick={() => setMenuAbierto(false)}
                          className={itemMenu}
                        >
                          <IconoEngranaje /> Administración
                        </Link>
                      )}
                      {(usuario.esSuperadmin || usuario.esAdminTi) && (
                        <Link
                          role="menuitem"
                          href="/panel/organigrama"
                          onClick={() => setMenuAbierto(false)}
                          className={itemMenu}
                        >
                          <IconoPersona /> Organigrama
                        </Link>
                      )}
                      {(usuario.esSuperadmin || usuario.esAdminTi) && (
                        <Link
                          role="menuitem"
                          href="/panel/auditoria"
                          onClick={() => setMenuAbierto(false)}
                          className={itemMenu}
                        >
                          <IconoEngranaje /> Auditoría
                        </Link>
                      )}
                      {(usuario.esSuperadmin || usuario.esAdminTi) && (
                        <Link
                          role="menuitem"
                          href="/panel/ubicaciones"
                          onClick={() => setMenuAbierto(false)}
                          className={itemMenu}
                        >
                          <IconoPersona /> Ubicaciones
                        </Link>
                      )}
                      <div className="my-1 border-t border-line" />
                      <BotonInstalarPwa enMenu className={itemMenu} />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={cerrarSesion}
                        className={`${itemMenu} text-red-600 dark:text-red-400`}
                      >
                        <IconoSalir /> Cerrar sesión
                      </button>
                    </m.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
            <LucesNavidad />
          </header>
          {/* En Jefatura (su Inicio y Desempeño) va junto al filtro de responsable. */}
          {usuario.rol?.gestionaEquipos &&
          !usuario.esSuperadmin &&
          !pathname.startsWith("/panel/jefatura/") &&
          !(pathname === "/panel" && esInicioJefatura(false, modulos)) ? (
            <SelectorEquipoGestion equipo={usuario.rol.equipoGestion ?? null} />
          ) : null}

          <div className="flex min-w-0 flex-1">
            {/* Menú lateral (escritorio) */}
            <AnimatePresence initial={false}>
              {sidebarVisible && (
                <m.aside
                  initial={{ x: -24, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: -24, opacity: 0 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="hidden w-60 shrink-0 border-r border-[#315247] bg-commercial-ink p-3.5 text-white shadow-[12px_0_32px_rgba(13,31,25,0.08)] lg:block"
                >
                  <nav className="flex flex-col gap-1">
                    {enlaces.map((e) => (
                      <EnlacePanel
                        key={e.href}
                        href={e.href}
                        disabled={e.disabled}
                        motivo={e.motivo}
                        className={`relative flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition focus-visible:ring-2 focus-visible:ring-[#dea06a]/60 ${
                          activo(e.href)
                            ? "bg-commercial-ink-soft font-bold text-white shadow-sm before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-[#dea06a]"
                            : "text-[#d2ddd8] hover:bg-[#203d34] hover:text-white"
                        }`}
                      >
                        <IconoModulo nombre={e.icono} />
                        {e.nombre}
                      </EnlacePanel>
                    ))}
                  </nav>
                </m.aside>
              )}
            </AnimatePresence>

            {/* Contenido */}
            <main className="panel-contenido min-w-0 w-full flex-1 p-0 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
              {children}
            </main>
          </div>
          <BotonSubir />
          {tieneInventario ? (
            <SincronizadorInventario usuarioId={usuario.id} />
          ) : null}
          {/* También lleva los pedidos guardados sin señal, que no dependen del equipo de campo. */}
          <SincronizadorTareas usuarioId={usuario.id} />
          {usuario.rol?.equipoCampo && !usuario.esSuperadmin ? (
            <SincronizadorMarcas usuarioId={usuario.id} />
          ) : null}
          {tieneAccesoUbicaciones &&
          usuario.rol?.equipoCampo?.activo &&
          !usuario.esSuperadmin ? (
            <EmisorUbicacion usuarioId={usuario.id} />
          ) : null}

          <AnimatePresence>
            {masAbierto && tieneMasEnlaces ? (
              <>
                <m.button
                  type="button"
                  aria-label="Cerrar más opciones"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setMasAbierto(false)}
                  className="fixed inset-0 z-30 bg-black/20 lg:hidden"
                />
                <m.div
                  id="panel-mas-opciones"
                  role="menu"
                  aria-label="Más opciones"
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 max-h-[min(60dvh,28rem)] overflow-y-auto rounded-2xl border border-line bg-surface-raised p-2 shadow-[0_20px_55px_rgba(var(--warm-shadow),0.24)] lg:hidden"
                >
                  <p className="px-3 pb-2 pt-1 text-xs font-bold uppercase tracking-wide text-muted">
                    Más opciones
                  </p>
                  {enlacesMas.map((enlace) => {
                    const esActivo = activo(enlace.href);
                    return (
                      <EnlacePanel
                        key={enlace.href}
                        href={enlace.href}
                        disabled={enlace.disabled}
                        motivo={enlace.motivo}
                        role="menuitem"
                        aria-current={esActivo ? "page" : undefined}
                        onClick={() => setMasAbierto(false)}
                        className={`flex min-h-12 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition focus-visible:ring-2 focus-visible:ring-focus ${
                          esActivo
                            ? "bg-brand-100 font-bold text-brand-900 dark:bg-brand-950 dark:text-brand-100"
                            : "text-foreground hover:bg-surface-soft"
                        }`}
                      >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-soft">
                          <IconoModulo nombre={enlace.icono} />
                        </span>
                        <span className="min-w-0 truncate">
                          {enlace.nombre}
                        </span>
                      </EnlacePanel>
                    );
                  })}
                </m.div>
              </>
            ) : null}
          </AnimatePresence>

          {/* Bottom navbar (mobile) — máximo 5 accesos */}
          <nav
            aria-label="Módulos"
            className="fixed inset-x-0 bottom-0 z-40 w-full max-w-[100vw] border-t border-line bg-surface-raised pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] shadow-[0_-10px_34px_rgba(var(--warm-shadow),0.14)] lg:hidden"
          >
            <div
              className="grid"
              style={{
                gridTemplateColumns: `repeat(${enlacesBarra.length + (tieneMasEnlaces ? 1 : 0)}, minmax(0, 1fr))`,
              }}
            >
              {enlacesBarra.map((e) => {
                const esActivo = activo(e.href);
                return (
                  <EnlacePanel
                    key={e.href}
                    href={e.href}
                    disabled={e.disabled}
                    motivo={e.motivo}
                    title={e.nombre}
                    aria-current={esActivo ? "page" : undefined}
                    onClick={() => setMasAbierto(false)}
                    className={`relative flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 py-1.5 transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus ${
                      esActivo
                        ? "text-brand-800 dark:text-brand-200"
                        : "text-muted hover:bg-surface-soft"
                    }`}
                  >
                    {esActivo ? (
                      <span className="absolute inset-x-1/2 top-0 h-0.5 w-8 -translate-x-1/2 rounded-b-full bg-accent" />
                    ) : null}
                    <span
                      className={`grid h-8 w-10 place-items-center rounded-xl transition ${
                        esActivo
                          ? "bg-brand-100 shadow-sm dark:bg-brand-950"
                          : "bg-surface-soft"
                      }`}
                    >
                      <IconoModulo nombre={e.icono} />
                    </span>
                    <span className="w-full truncate px-0.5 text-center text-[11px] font-semibold leading-tight">
                      {e.nombre}
                    </span>
                  </EnlacePanel>
                );
              })}
              {tieneMasEnlaces ? (
                <button
                  type="button"
                  aria-label="Más opciones"
                  aria-haspopup="menu"
                  aria-expanded={masAbierto}
                  aria-controls="panel-mas-opciones"
                  onClick={() => setMasAbierto((abierto) => !abierto)}
                  className={`relative flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 py-1.5 transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus ${
                    masActivo || masAbierto
                      ? "text-brand-800 dark:text-brand-200"
                      : "text-muted hover:bg-surface-soft"
                  }`}
                >
                  {masActivo || masAbierto ? (
                    <span className="absolute inset-x-1/2 top-0 h-0.5 w-8 -translate-x-1/2 rounded-b-full bg-accent" />
                  ) : null}
                  <span
                    className={`grid h-8 w-10 place-items-center rounded-xl transition ${
                      masActivo || masAbierto
                        ? "bg-brand-100 shadow-sm dark:bg-brand-950"
                        : "bg-surface-soft"
                    }`}
                  >
                    <IconoMas />
                  </span>
                  <span className="w-full truncate px-0.5 text-center text-[11px] font-semibold leading-tight">
                    Más
                  </span>
                </button>
              ) : null}
            </div>
          </nav>

          {datosAbierto ? (
            <PerfilModal
              usuario={usuario}
              onActualizado={setUsuario}
              onCerrar={() => setDatosAbierto(false)}
            />
          ) : null}
          <PantallaCarga
            visible={cerrandoSesion}
            mensaje="Cerrando sesión"
            detalle="Finalizamos tu sesión de forma segura."
          />
          <DuendeNavidad />
        </div>
      </PanelProvider>
    </LazyMotion>
  );
}

function IconoMas() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      className="h-5 w-5"
      aria-hidden
    >
      <circle cx="4" cy="10" r="1.5" />
      <circle cx="10" cy="10" r="1.5" />
      <circle cx="16" cy="10" r="1.5" />
    </svg>
  );
}

function IconoPersona() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      className="h-4 w-4 text-zinc-400"
      aria-hidden
    >
      <path d="M10 8a3 3 0 100-6 3 3 0 000 6zM3.465 14.493a1.23 1.23 0 00.41 1.412A9.957 9.957 0 0010 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 00-13.074.003z" />
    </svg>
  );
}

function IconoEngranaje() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      className="h-4 w-4 text-zinc-400"
      aria-hidden
    >
      <path
        fillRule="evenodd"
        d="M7.84 1.804A1 1 0 018.82 1h2.36a1 1 0 01.98.804l.331 1.652a6.993 6.993 0 011.929 1.115l1.598-.54a1 1 0 011.186.447l1.18 2.044a1 1 0 01-.205 1.251l-1.267 1.113a7.047 7.047 0 010 2.228l1.267 1.113a1 1 0 01.206 1.25l-1.18 2.045a1 1 0 01-1.187.447l-1.598-.54a6.993 6.993 0 01-1.929 1.115l-.33 1.652a1 1 0 01-.98.804H8.82a1 1 0 01-.98-.804l-.331-1.652a6.993 6.993 0 01-1.929-1.115l-1.598.54a1 1 0 01-1.186-.447l-1.18-2.044a1 1 0 01.205-1.251l1.267-1.114a7.05 7.05 0 010-2.227L1.821 7.773a1 1 0 01-.206-1.25l1.18-2.045a1 1 0 011.187-.447l1.598.54A6.993 6.993 0 017.51 3.456l.33-1.652zM10 13a3 3 0 100-6 3 3 0 000 6z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function IconoSalir() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      className="h-4 w-4"
      aria-hidden
    >
      <path
        fillRule="evenodd"
        d="M3 4.25A2.25 2.25 0 015.25 2h5.5A2.25 2.25 0 0113 4.25v2a.75.75 0 01-1.5 0v-2a.75.75 0 00-.75-.75h-5.5a.75.75 0 00-.75.75v11.5c0 .414.336.75.75.75h5.5a.75.75 0 00.75-.75v-2a.75.75 0 011.5 0v2A2.25 2.25 0 0110.75 18h-5.5A2.25 2.25 0 013 15.75V4.25z"
        clipRule="evenodd"
      />
      <path
        fillRule="evenodd"
        d="M19 10a.75.75 0 00-.75-.75H8.704l1.048-.943a.75.75 0 10-1.004-1.114l-2.5 2.25a.75.75 0 000 1.114l2.5 2.25a.75.75 0 101.004-1.114l-1.048-.943h9.546A.75.75 0 0019 10z"
        clipRule="evenodd"
      />
    </svg>
  );
}

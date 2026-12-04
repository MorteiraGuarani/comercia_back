"use client";

import { use, useEffect } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { usePanel } from "@/components/panel/contexto";

const LocalesPanel = dynamic(() =>
  import("@/components/campo/locales-panel").then((m) => m.LocalesPanel),
);
const TareasPanel = dynamic(() =>
  import("@/components/campo/tareas-panel").then((m) => m.TareasPanel),
);
// Nuevos paneles modulares con el diseño editorial y paridad Desktop/Mobile
const SupervisionPanel = dynamic(() =>
  import("@/components/campo/supervision-panel").then(
    (m) => m.SupervisionPanel,
  ),
);
const RutaImpulsadorPanel = dynamic(() =>
  import("@/components/campo/ruta-impulsador-panel").then(
    (m) => m.RutaImpulsadorPanel,
  ),
);
const JornadaPanel = dynamic(() =>
  import("@/components/campo/jornada-panel").then((m) => m.JornadaPanel),
);
const TareasImpulsadorPanel = dynamic(() =>
  import("@/components/campo/tareas-impulsador-panel").then(
    (m) => m.TareasImpulsadorPanel,
  ),
);
const NovedadesPanel = dynamic(() =>
  import("@/components/campo/novedades-panel").then((m) => m.NovedadesPanel),
);
const AvisosPanel = dynamic(() =>
  import("@/components/campo/avisos-panel").then((m) => m.AvisosPanel),
);
// Usa IndexedDB (Dexie): se renderiza solo en el navegador.
const InventarioPanel = dynamic(
  () =>
    import("@/components/campo/inventario-panel").then(
      (m) => m.InventarioPanel,
    ),
  { ssr: false },
);
const PedidosPanel = dynamic(() =>
  import("@/components/campo/pedidos-panel").then((m) => m.PedidosPanel),
);

const AuditoriaRrhhPanel = dynamic(() =>
  import("@/components/rrhh/auditoria-rrhh-panel").then(
    (m) => m.AuditoriaRrhhPanel,
  ),
);
const UsuariosPanel = dynamic(() =>
  import("@/components/usuarios/usuarios-panel").then((m) => m.UsuariosPanel),
);
// Solo en el navegador: arranca con el zoom según el ancho de la pantalla.
const OrganigramaPanel = dynamic(
  () =>
    import("@/components/organigrama/organigrama-panel").then(
      (m) => m.OrganigramaPanel,
    ),
  { ssr: false },
);

// Mapa de Leaflet: solo en el navegador.
const UbicacionesPanel = dynamic(
  () =>
    import("@/components/campo/ubicaciones-panel").then(
      (m) => m.UbicacionesPanel,
    ),
  { ssr: false },
);

export default function PaginaModulo({
  params,
}: {
  params: Promise<{ modulo: string; pagina: string }>;
}) {
  const { modulo, pagina } = use(params);
  const { modulos, usuario } = usePanel();
  // El "+" de la campana abre el alta directamente (?crear=1 / ?redactar=1).
  // El panel abre el formulario al recibirlo y acá se limpia la URL para que
  // un nuevo "+" vuelva a abrirlo.
  const router = useRouter();
  const pathname = usePathname();
  const busqueda = useSearchParams();
  const abrirAlta = busqueda.get("crear") === "1";
  const abrirRedactar = busqueda.get("redactar") === "1";
  useEffect(() => {
    if (abrirAlta || abrirRedactar) router.replace(pathname, { scroll: false });
  }, [abrirAlta, abrirRedactar, pathname, router]);
  const mod = modulos.find((item) => item.ruta === modulo);
  const pag = mod?.paginas.find((item) => item.ruta === pagina);

  if (!mod || !pag) {
    return (
      <div className="m-4 min-w-0 rounded-xl border border-line bg-surface-raised p-6 text-center sm:m-6">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Esta página no está disponible para tu empresa.
        </p>
      </div>
    );
  }

  // Pedidos: en cualquier módulo donde se cree la página desde Módulos y páginas.
  if (pagina === "pedidos") return <PedidosPanel />;

  // MÓDULO: GESTIÓN DE CAMPO (SUPERVISOR / TEAM LEADER)
  if (modulo === "gestion-campo") {
    if (pagina === "visitas") return <SupervisionPanel />;
    if (pagina === "novedades") return <NovedadesPanel esImpulsador={false} />;
    if (pagina === "avisos")
      return <AvisosPanel esImpulsador={false} abrirRedactar={abrirRedactar} />;
    if (pagina === "locales") return <LocalesPanel />;
    if (pagina === "tareas") return <TareasPanel />;
    if (pagina === "ubicaciones") return <UbicacionesPanel />;
    // El líder recorre los locales que hereda de toda su cadena (un jefe sin
    // equipo, solo esos), igual que el repositor en Mi jornada, y marca como
    // él: con la ubicación del teléfono en Ucheck.
    if (pagina === "itinerario")
      return !usuario.rol?.equipoCampo || usuario.rol.equipoCampo.activo ? (
        <JornadaPanel />
      ) : (
        <div className="m-4 min-w-0 rounded-xl border border-line bg-surface-raised p-6 text-center sm:m-6">
          <p className="text-sm text-muted">
            El itinerario es para roles de un equipo operativo. Pedí a un
            administrador que asigne un equipo a tu rol en Roles.
          </p>
        </div>
      );
  }

  // MÓDULO: JEFATURA (desempeño de todo el organigrama del jefe o gerente)
  if (modulo === "jefatura" && pagina === "desempeno")
    return <SupervisionPanel vista="jefatura" />;

  // MÓDULO: ADMINISTRACIÓN (back office…): usuarios y organigrama de su empresa.
  if (modulo === "administracion" && pagina === "usuarios")
    return (
      <div className="w-full min-w-0 p-4 sm:p-6 lg:p-8">
        <UsuariosPanel soloSuperadmin={false} />
      </div>
    );
  // Administración: su rama; Recursos humanos: toda la empresa (lo decide la API).
  if (
    (modulo === "administracion" || modulo === "rrhh") &&
    pagina === "organigrama"
  )
    return <OrganigramaPanel />;
  if (modulo === "rrhh" && pagina === "auditoria") return <AuditoriaRrhhPanel />;

  // MÓDULO: MI JORNADA (IMPULSADOR / REPOSITOR DE CAMPO)
  if (modulo === "mi-jornada") {
    if (pagina === "locales")
      return usuario.rol?.equipoCampo?.activo &&
        usuario.rol.equipoCampo.tipo === "REPOSITOR" ? (
        <JornadaPanel esRepositor />
      ) : (
        <RutaImpulsadorPanel />
      );
    if (pagina === "tareas")
      return (
        <TareasImpulsadorPanel
          esRepositor={
            usuario.rol?.equipoCampo?.activo &&
            usuario.rol.equipoCampo.tipo === "REPOSITOR"
          }
        />
      );
    if (pagina === "novedades")
      return <NovedadesPanel esImpulsador={true} abrirAlta={abrirAlta} />;
    if (pagina === "avisos") return <AvisosPanel esImpulsador={true} />;
    if (pagina === "inventario") return <InventarioPanel />;
    if (pagina === "agenda")
      return usuario.rol?.equipoCampo?.activo &&
        usuario.rol.equipoCampo.tipo === "REPOSITOR" ? (
        <JornadaPanel esRepositor />
      ) : (
        <RutaImpulsadorPanel />
      );
  }

  return (
    <div className="min-w-0 w-full px-4 py-5 sm:px-6 lg:px-8">
      <p className="text-xs font-medium uppercase tracking-wide text-brand-700 dark:text-brand-200">
        {mod.nombre}
      </p>
      <h1 className="mt-1 text-xl font-bold tracking-tight">{pag.nombre}</h1>
      <div className="mt-8 grid place-items-center rounded-xl border border-dashed border-line bg-surface-raised p-12 text-center">
        <div className="max-w-sm">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-brand-100 text-brand-700 dark:bg-brand-950 dark:text-brand-200">
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-6 w-6"
              aria-hidden
            >
              <path d="M15.98 1.804a1 1 0 00-1.96 0l-.24 1.192a1 1 0 01-.784.785l-1.192.238a1 1 0 000 1.962l1.192.238a1 1 0 01.785.785l.238 1.192a1 1 0 001.962 0l.238-1.192a1 1 0 01.785-.785l1.192-.238a1 1 0 000-1.962l-1.192-.238a1 1 0 01-.785-.785l-.238-1.192zM6.949 5.684a1 1 0 00-1.898 0l-.683 2.051a1 1 0 01-.633.633l-2.051.683a1 1 0 000 1.898l2.051.684a1 1 0 01.633.632l.683 2.051a1 1 0 001.898 0l.683-2.051a1 1 0 01.633-.633l2.051-.683a1 1 0 000-1.898l-2.051-.683a1 1 0 01-.633-.633L6.95 5.684z" />
            </svg>
          </div>
          <h2 className="mt-4 font-semibold">Página configurada</h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Configurá sus ejecutables y contenido desde Administración.
          </p>
        </div>
      </div>
    </div>
  );
}

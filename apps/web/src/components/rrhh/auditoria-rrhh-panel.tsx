"use client";

import { AuditoriaPanel } from "@/components/admin/auditoria-panel";

/** Recursos humanos · Auditoría (también la ven superadmin y Admin TI). */
export function AuditoriaRrhhPanel() {
  return (
    <div className="w-full min-w-0 space-y-4 p-4 sm:p-6 lg:p-8">
      <header className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight">Auditoría</h1>
        <p className="mt-1 hidden text-sm text-muted md:block">
          Quién asignó o quitó locales, cambió horarios o editó personas, con el antes y el después de cada cambio.
        </p>
      </header>
      <AuditoriaPanel rrhh />
    </div>
  );
}

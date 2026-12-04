"use client";

import { AuditoriaPanel } from "@/components/admin/auditoria-panel";

/** Recursos humanos · Auditoría (también la ven superadmin y Admin TI). */
export function AuditoriaRrhhPanel() {
  return (
    <div className="w-full min-w-0 space-y-4 p-4 sm:p-6 lg:p-8">
      <header className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-brand-700 dark:text-brand-200">Recursos humanos</p>
        <h1 className="mt-1 text-xl font-bold tracking-tight">Auditoría</h1>
        <p className="mt-1 text-sm text-muted">
          Quién asignó o quitó locales, cambió horarios o editó personas, con el antes y el después de cada cambio.
        </p>
      </header>
      <AuditoriaPanel rrhh />
    </div>
  );
}

"use client";

import { AuditoriaRrhhPanel } from "@/components/rrhh/auditoria-rrhh-panel";

// Acceso fijo de superadmin y Admin TI; el rol RRHH entra por /panel/rrhh/auditoria.
export default function AuditoriaPage() {
  return <AuditoriaRrhhPanel />;
}

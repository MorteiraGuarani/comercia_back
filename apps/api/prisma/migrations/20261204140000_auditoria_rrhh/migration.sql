-- Personas a las que afecta cada cambio del log de auditoría, para filtrarlo
-- por persona, equipo o rol desde Recursos humanos · Auditoría.
ALTER TABLE "auditoria" ADD COLUMN "persona_ids" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
CREATE INDEX "auditoria_persona_ids_idx" ON "auditoria" USING GIN ("persona_ids");

-- Registros anteriores (lo mismo que calcula AuditoriaService al registrar).
UPDATE "auditoria" SET "persona_ids" = ARRAY["entidad_id"::INTEGER]
WHERE "entidad" = 'Usuario' AND "entidad_id" ~ '^[0-9]{1,9}$';

UPDATE "auditoria" a SET "persona_ids" = ARRAY[ca."usuario_id"]
FROM "campo_asignaciones" ca
WHERE a."entidad" = 'Asignación' AND a."entidad_id" ~ '^[0-9]{1,9}$'
  AND ca."id" = a."entidad_id"::INTEGER;

UPDATE "auditoria" SET "persona_ids" = ARRAY[
    (regexp_match("entidad_id", '^traspaso ([0-9]{1,9})→([0-9]{1,9})$'))[1]::INTEGER,
    (regexp_match("entidad_id", '^traspaso ([0-9]{1,9})→([0-9]{1,9})$'))[2]::INTEGER]
WHERE "entidad" = 'Asignación' AND "entidad_id" ~ '^traspaso [0-9]{1,9}→[0-9]{1,9}$';

UPDATE "auditoria" a SET "persona_ids" = ARRAY[ca."usuario_id"]
FROM "campo_horarios" h
JOIN "campo_asignaciones" ca ON ca."id" = h."asignacion_id"
WHERE a."entidad" = 'Horario' AND a."entidad_id" ~ '^[0-9]{1,9}$'
  AND h."id" = a."entidad_id"::INTEGER;

UPDATE "auditoria" a SET "persona_ids" = ARRAY[b."usuario_id", ca."usuario_id"]
FROM "campo_backups" b
JOIN "campo_asignaciones" ca ON ca."id" = b."asignacion_id"
WHERE a."entidad" = 'Backup' AND a."entidad_id" ~ '^[0-9]{1,9}$'
  AND b."id" = a."entidad_id"::INTEGER;

-- Página Recursos humanos · Auditoría. Aparece en Acceso por empresa y, como el
-- módulo da "todas las páginas" al rol RRHH, ya la ve ese rol.
INSERT INTO paginas(modulo_id, nombre, ruta, orden, activo, updated_at, icono)
SELECT m.id, 'Auditoría', 'auditoria', 2, true, CURRENT_TIMESTAMP, 'reportes'
FROM modulos m
WHERE m.ruta = 'rrhh'
ON CONFLICT (modulo_id, ruta) DO NOTHING;

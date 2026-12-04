-- El organigrama se prende y apaga por empresa.
ALTER TABLE "empresas" ADD COLUMN "organigrama_activo" BOOLEAN NOT NULL DEFAULT true;

-- Recursos humanos: el organigrama de TODA la empresa (cada persona y su
-- rama). Administración · Organigrama pasa a mostrar solo la rama propia.
INSERT INTO modulos(nombre, ruta, icono, orden, activo, updated_at)
VALUES ('Recursos humanos', 'rrhh', 'equipo', 35, true, CURRENT_TIMESTAMP)
ON CONFLICT (ruta) DO NOTHING;

INSERT INTO paginas(modulo_id, nombre, ruta, orden, activo, updated_at, icono)
SELECT m.id, 'Organigrama', 'organigrama', 1, true, CURRENT_TIMESTAMP, 'equipo'
FROM modulos m
WHERE m.ruta = 'rrhh'
ON CONFLICT (modulo_id, ruta) DO NOTHING;

-- Rol RRHH en cada empresa, sin equipo operativo, con el módulo habilitado
-- solo para ese rol (rol_ids vacío lo daría a todos).
INSERT INTO roles(descripcion, empresa_id)
SELECT 'RRHH', e.id FROM empresas e
ON CONFLICT (empresa_id, descripcion) DO NOTHING;

INSERT INTO empresa_modulos(empresa_id, modulo_id, todas_las_paginas, rol_ids, created_at)
SELECT r.empresa_id, m.id, true, ARRAY[r.id], CURRENT_TIMESTAMP
FROM roles r
CROSS JOIN modulos m
WHERE r.descripcion = 'RRHH' AND m.ruta = 'rrhh'
ON CONFLICT (empresa_id, modulo_id) DO NOTHING;

-- KPI Pedidos: el objetivo del mes en Inicio (propio y de la cadena con
-- Pedidos). No es una pantalla: se habilita por rol en Acceso por empresa, en
-- Mi jornada (personal de campo) o Gestión de campo (supervisores y jefaturas).
INSERT INTO paginas(modulo_id, nombre, ruta, orden, activo, updated_at, icono)
SELECT m.id, 'KPI Pedidos', 'kpi-pedidos',
  COALESCE((SELECT max(p.orden) FROM paginas p WHERE p.modulo_id = m.id), 0) + 1,
  true, CURRENT_TIMESTAMP, 'pedidos'
FROM modulos m
WHERE m.ruta IN ('mi-jornada', 'gestion-campo')
ON CONFLICT (modulo_id, ruta) DO NOTHING;

-- Arranca habilitado para los roles que hoy tienen Pedidos y los de todos sus
-- superiores en el organigrama, en cada módulo que el rol ya ve.
WITH RECURSIVE pedidos AS (
  SELECT DISTINCT r.id, r.empresa_id
  FROM roles r
  JOIN paginas p ON p.ruta = 'pedidos' AND p.activo
  JOIN modulos m ON m.id = p.modulo_id AND m.activo
  JOIN empresa_modulos em ON em.modulo_id = m.id AND em.empresa_id = r.empresa_id
  LEFT JOIN empresa_paginas ep ON ep.pagina_id = p.id AND ep.empresa_id = r.empresa_id
  WHERE (cardinality(em.rol_ids) = 0 OR r.id = ANY(em.rol_ids))
    AND (em.todas_las_paginas OR (ep.id IS NOT NULL AND (cardinality(ep.rol_ids) = 0 OR r.id = ANY(ep.rol_ids))))
), arriba AS (
  SELECT u.superior_id AS id, 1 AS nivel FROM usuarios u JOIN pedidos pr ON pr.id = u.rol_id
  WHERE u.is_active AND u.superior_id IS NOT NULL
  UNION
  SELECT s.superior_id, a.nivel + 1 FROM arriba a JOIN usuarios s ON s.id = a.id
  WHERE s.superior_id IS NOT NULL AND a.nivel < 20
), destino AS (
  SELECT id AS rol_id, empresa_id FROM pedidos
  UNION
  SELECT u.rol_id, u.empresa_id FROM arriba a JOIN usuarios u ON u.id = a.id
  WHERE u.is_active AND u.rol_id IS NOT NULL AND NOT u.es_superadmin
)
-- Nunca una lista vacía: en empresa_paginas significa todos los roles.
INSERT INTO empresa_paginas (empresa_id, pagina_id, rol_ids)
SELECT d.empresa_id, p.id, array_agg(DISTINCT d.rol_id ORDER BY d.rol_id)
FROM destino d
JOIN paginas p ON p.ruta = 'kpi-pedidos'
JOIN empresa_modulos em ON em.modulo_id = p.modulo_id AND em.empresa_id = d.empresa_id
WHERE cardinality(em.rol_ids) = 0 OR d.rol_id = ANY(em.rol_ids)
GROUP BY d.empresa_id, p.id
ON CONFLICT (empresa_id, pagina_id) DO NOTHING;

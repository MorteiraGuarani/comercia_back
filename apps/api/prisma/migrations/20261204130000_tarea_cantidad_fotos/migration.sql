-- Fotos que pide una tarea: 2 = antes y después (lo de siempre); 1 = una sola.
ALTER TABLE "campo_tareas"
  ADD COLUMN "cantidad_fotos" INTEGER NOT NULL DEFAULT 2,
  ADD CONSTRAINT "campo_tareas_cantidad_fotos_check" CHECK ("cantidad_fotos" IN (1, 2));

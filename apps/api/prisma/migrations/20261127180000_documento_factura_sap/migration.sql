-- DocEntry de cada orden creada en SAP y si SAP ya la facturó. Solo agrega: no toca filas existentes.
ALTER TABLE "campo_documento" ADD COLUMN "factura_sap" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "campo_documento" ADD COLUMN "DocEntry" INTEGER;
CREATE UNIQUE INDEX "campo_documento_empresa_id_DocEntry_key" ON "campo_documento"("empresa_id", "DocEntry");

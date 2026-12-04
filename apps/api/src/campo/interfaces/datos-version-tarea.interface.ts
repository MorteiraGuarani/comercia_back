export interface DatosVersionTarea {
  nombre: string;
  descripcion?: string;
  requiereFotos: boolean;
  fotosObligatorias: boolean;
  cantidadFotos?: number;
  categoria?: string;
  esObligatoria?: boolean;
  version?: number;
}

import type { SortKey } from "@/lib/catalog/queries";

export type CatalogParams = {
  categoria?: string;
  q?: string;
  orden?: SortKey;
  pagina?: number;
};

/** Construye enlaces del catálogo conservando filtros. Omite valores por defecto. */
export function catalogHref(params: CatalogParams): string {
  const sp = new URLSearchParams();
  if (params.categoria) sp.set("categoria", params.categoria);
  if (params.q) sp.set("q", params.q);
  if (params.orden && params.orden !== "recientes") sp.set("orden", params.orden);
  if (params.pagina && params.pagina > 1) sp.set("pagina", String(params.pagina));
  const qs = sp.toString();
  return qs ? `/catalogo?${qs}` : "/catalogo";
}

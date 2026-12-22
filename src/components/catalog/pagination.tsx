import Link from "next/link";
import { catalogHref, type CatalogParams } from "@/lib/catalog/url";

export function Pagination({
  base,
  page,
  totalPages,
}: {
  base: Omit<CatalogParams, "pagina">;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Paginación" className="mt-8 flex items-center justify-center gap-4 text-sm">
      {page > 1 ? (
        <Link className="rounded-full bg-white px-4 py-2 ring-1 ring-black/10" href={catalogHref({ ...base, pagina: page - 1 })}>
          ← Anterior
        </Link>
      ) : (
        <span className="px-4 py-2 opacity-40">← Anterior</span>
      )}
      <span>Página {page} de {totalPages}</span>
      {page < totalPages ? (
        <Link className="rounded-full bg-white px-4 py-2 ring-1 ring-black/10" href={catalogHref({ ...base, pagina: page + 1 })}>
          Siguiente →
        </Link>
      ) : (
        <span className="px-4 py-2 opacity-40">Siguiente →</span>
      )}
    </nav>
  );
}

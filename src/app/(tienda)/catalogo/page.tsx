import { CatalogControls } from "@/components/catalog/catalog-controls";
import { CatalogSidebar } from "@/components/catalog/catalog-sidebar";
import { EmptyState } from "@/components/catalog/empty-state";
import { Pagination } from "@/components/catalog/pagination";
import { ProductGrid } from "@/components/catalog/product-card";
import { getCategories, isSortKey, listProducts, PAGE_SIZE } from "@/lib/catalog/queries";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Catálogo | TeachyPeasy",
  description: "Materiales educativos digitales para docentes.",
};

type SearchParams = Promise<{
  categoria?: string;
  q?: string;
  orden?: string;
  pagina?: string;
}>;

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export default async function CatalogoPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;

  // Se validan los parámetros de la URL antes de usarlos.
  const categoria = sp.categoria && SLUG.test(sp.categoria) ? sp.categoria : undefined;
  const q = sp.q?.slice(0, 100).trim() || undefined;
  const orden = isSortKey(sp.orden) ? sp.orden : "recientes";
  const pagina = Math.max(1, Number.parseInt(sp.pagina ?? "1", 10) || 1);

  const [categories, result] = await Promise.all([
    getCategories(),
    listProducts({ categoria, q, orden, pagina }),
  ]);

  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
  const activeCategory = categories.find((category) => category.slug === categoria);

  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-[220px_1fr]">
      <CatalogSidebar categories={categories} activeSlug={categoria} q={q} />

      <section className="space-y-6">
        <header>
          <h1 className="text-3xl font-semibold text-[var(--color-oliva)]">
            {activeCategory ? activeCategory.name : "Catálogo"}
          </h1>
          <p className="mt-1 text-sm opacity-80">
            {result.total} {result.total === 1 ? "material" : "materiales"}
            {q ? ` para “${q}”` : ""}
          </p>
        </header>

        <CatalogControls categoria={categoria} q={q} orden={orden} />

        {result.items.length > 0 ? (
          <>
            <ProductGrid products={result.items} />
            <Pagination
              base={{ categoria, q, orden }}
              page={result.page}
              totalPages={totalPages}
            />
          </>
        ) : (
          <EmptyState message="No encontramos materiales con esos filtros." />
        )}
      </section>
    </main>
  );
}

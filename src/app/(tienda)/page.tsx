import Link from "next/link";
import { ProductGrid } from "@/components/catalog/product-card";
import { EmptyState } from "@/components/catalog/empty-state";
import { getCategories, getFeaturedProducts } from "@/lib/catalog/queries";

// Caché pública: la página se regenera como máximo cada 5 minutos.
export const revalidate = 300;

export default async function HomePage() {
  const [categories, featured] = await Promise.all([getCategories(), getFeaturedProducts(4)]);
  const niveles = categories.filter((category) => category.kind === "nivel");

  return (
    <main>
      <section className="mx-auto max-w-6xl px-4 pb-12 pt-16 md:pt-24">
        <div className="relative overflow-hidden rounded-3xl bg-[var(--color-durazno)]/60 p-8 md:p-16">
          <div aria-hidden className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-[var(--color-salvia)]/60" />
          <div aria-hidden className="absolute -bottom-12 right-24 h-32 w-32 rounded-full bg-[var(--color-crema)]" />
          <div className="relative max-w-2xl space-y-6">
            <h1 className="text-4xl font-semibold leading-tight text-[var(--color-oliva)] md:text-5xl">
              Más ideas, más recursos y menos trabajo para tus clases de inglés
            </h1>
            <p className="text-lg">
              En TeachyPeasy creemos que enseñar inglés puede ser más fácil y creativo. Encontrá cuadernillos con actividades y ejercicios listos para descargar, imprimir y entregar a tus alumnos.

              Ahorrá tiempo preparando tus clases, incorporá nuevas propuestas y brindales más oportunidades para practicar y aprender inglés.

              Vos te ocupás de enseñar. Nosotros te ayudamos con los materiales.
            </p>
            <Link
              href="/catalogo"
              className="inline-block rounded-full bg-[var(--color-oliva)] px-6 py-3 font-medium text-white"
            >
              Explorar el catálogo
            </Link>
          </div>
        </div>
      </section>

      {niveles.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-12">
          <h2 className="mb-4 text-2xl font-semibold">Elegí tu nivel</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {niveles.map((nivel) => (
              <Link
                key={nivel.id}
                href={`/catalogo?categoria=${nivel.slug}`}
                className="rounded-2xl bg-white p-6 text-lg font-medium shadow-sm ring-1 ring-black/5 transition hover:shadow-md"
              >
                {nivel.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-2xl font-semibold">Novedades</h2>
          <Link href="/catalogo" className="text-sm text-[var(--color-oliva)] underline">
            Ver todo
          </Link>
        </div>
        {featured.length > 0 ? (
          <ProductGrid products={featured} />
        ) : (
          <EmptyState message="Pronto vas a encontrar acá nuestras novedades." />
        )}
      </section>
    </main>
  );
}

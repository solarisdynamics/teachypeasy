import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ProductGrid } from "@/components/catalog/product-card";
import { AddToCartButton } from "@/components/cart/add-to-cart-button";
import { ProductGallery, type GalleryImage } from "@/components/galeria/product-gallery";
import {
  getProductBySlug,
  getProductCategories,
  getProductImages,
  getRelatedProducts,
} from "@/lib/catalog/queries";
import { formatPrice } from "@/lib/format";

// Caché pública por 5 minutos; el precio y la galería se revalidan con la página.
export const revalidate = 300;

type Params = Promise<{ slug: string }>;

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COVERS_BASE_URL = process.env.NEXT_PUBLIC_COVERS_BASE_URL;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  if (!SLUG.test(slug)) return { title: "Material no encontrado | TeachyPeasy" };
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Material no encontrado | TeachyPeasy" };
  return {
    title: `${product.name} | TeachyPeasy`,
    description: product.description.slice(0, 160),
  };
}

export default async function ProductoPage({ params }: { params: Params }) {
  const { slug } = await params;
  if (!SLUG.test(slug)) notFound();

  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const [categories, imagenes] = await Promise.all([
    getProductCategories(product.id),
    getProductImages(product.id),
  ]);
  const related = await getRelatedProducts(product.id, categories.map((c) => c.id));

  // Sin base pública configurada, la galería muestra el respaldo con la inicial.
  const galeria: GalleryImage[] = COVERS_BASE_URL
    ? imagenes.map((imagen) => ({
        id: imagen.id,
        url: `${COVERS_BASE_URL}/${imagen.r2_key}`,
        alt: imagen.alt_text || product.name,
      }))
    : [];

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <nav aria-label="Migas de pan" className="mb-6 text-sm">
        <Link href="/catalogo" className="underline">Catálogo</Link>
        {categories.map((category) => (
          <span key={category.id}>
            {" / "}
            <Link href={`/catalogo?categoria=${category.slug}`} className="underline">{category.name}</Link>
          </span>
        ))}
      </nav>

      <div className="grid gap-10 md:grid-cols-2">
        <ProductGallery images={galeria} fallbackName={product.name} />

        <div className="space-y-6">
          <h1 className="text-3xl font-semibold leading-tight">{product.name}</h1>
          <p className="text-3xl font-semibold text-[var(--color-oliva)]">{formatPrice(product.price_cents)}</p>

          {categories.length > 0 && (
            <ul className="flex flex-wrap gap-2 text-sm">
              {categories.map((category) => (
                <li key={category.id} className="rounded-full bg-[var(--color-salvia)]/40 px-3 py-1">
                  {category.name}
                </li>
              ))}
            </ul>
          )}

          <div className="whitespace-pre-line leading-relaxed">{product.description}</div>

          <div className="space-y-3 rounded-2xl bg-white p-5 text-sm ring-1 ring-black/5">
            <p>Recibís el archivo original, sin marcas de agua, en tu correo después de confirmar el pago.</p>
            <AddToCartButton productId={product.id} />
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-4 text-2xl font-semibold">También te puede interesar</h2>
          <ProductGrid products={related} />
        </section>
      )}
    </main>
  );
}

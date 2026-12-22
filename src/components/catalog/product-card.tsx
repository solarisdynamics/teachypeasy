import Link from "next/link";
import { ProductCover } from "@/components/catalog/product-cover";
import { formatPrice } from "@/lib/format";
import type { ProductSummary } from "@/lib/catalog/queries";

export function ProductCard({ product }: { product: ProductSummary }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-md">
      <Link href={`/producto/${product.slug}`} className="flex flex-1 flex-col">
        <div className="aspect-[4/3] w-full bg-[var(--color-crema)]">
          <ProductCover r2Key={product.cover_r2_key} name={product.name} />
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <h3 className="line-clamp-2 font-medium leading-snug">{product.name}</h3>
          <p className="mt-auto text-lg font-semibold text-[var(--color-oliva)]">
            {formatPrice(product.price_cents)}
          </p>
        </div>
      </Link>
    </article>
  );
}

export function ProductGrid({ products }: { products: ProductSummary[] }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

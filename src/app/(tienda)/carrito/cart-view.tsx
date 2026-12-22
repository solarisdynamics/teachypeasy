"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/lib/cart/cart-context";
import { formatPrice } from "@/lib/format";
import type { ProductSummary } from "@/lib/catalog/queries";
import { obtenerProductosDelCarrito } from "./actions";

export function CartView() {
  const { lines, ready, remove } = useCart();
  const [products, setProducts] = useState<Record<string, ProductSummary>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Clave estable para no volver a consultar en cada render.
  const idsKey = useMemo(() => lines.map((line) => line.productId).join(","), [lines]);

  useEffect(() => {
    if (!ready) return;
    const ids = idsKey ? idsKey.split(",") : [];
    if (ids.length === 0) {
      setProducts({});
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    obtenerProductosDelCarrito(ids)
      .then((items) => {
        if (!active) return;
        setProducts(Object.fromEntries(items.map((item) => [item.id, item])));
      })
      .catch(() => {
        if (active) setError("No pudimos cargar el carrito. Probá de nuevo en unos segundos.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [idsKey, ready]);

  if (!ready) return <p className="p-10 text-center">Cargando carrito…</p>;

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <h1 className="text-3xl font-semibold">Tu carrito está vacío</h1>
        <p>Explorá el catálogo y encontrá materiales para tu aula.</p>
        <Link href="/catalogo" className="inline-block rounded-full bg-[var(--color-oliva)] px-6 py-3 text-white">
          Ir al catálogo
        </Link>
      </div>
    );
  }

  const unavailable = lines.filter((line) => !products[line.productId] && !loading);
  const total = lines.reduce((sum, line) => {
    const product = products[line.productId];
    return product ? sum + product.price_cents : sum;
  }, 0);

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10">
      <h1 className="text-3xl font-semibold">Tu carrito</h1>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}

      <ul className="divide-y divide-black/10 rounded-2xl bg-white ring-1 ring-black/5">
        {lines.map((line) => {
          const product = products[line.productId];
          if (!product) return null;
          return (
            <li key={line.productId} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Link href={`/producto/${product.slug}`} className="font-medium hover:underline">
                  {product.name}
                </Link>
                <p className="text-sm opacity-80">{formatPrice(product.price_cents)}</p>
              </div>
              <div className="flex items-center gap-4">
                <p className="w-28 text-right font-semibold">
                  {formatPrice(product.price_cents)}
                </p>
                <button
                  type="button"
                  onClick={() => remove(line.productId)}
                  className="text-sm underline opacity-80"
                >
                  Quitar
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {unavailable.length > 0 && (
        <div className="rounded-xl bg-[var(--color-durazno)]/40 p-4 text-sm">
          <p>Algunos materiales ya no están disponibles y no se incluyen en el total.</p>
          <button
            type="button"
            className="mt-2 underline"
            onClick={() => unavailable.forEach((line) => remove(line.productId))}
          >
            Quitarlos del carrito
          </button>
        </div>
      )}

      <div className="flex flex-col gap-4 rounded-2xl bg-white p-6 ring-1 ring-black/5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xl font-semibold">
          Total: {loading ? "…" : formatPrice(total)}
        </p>
        <Link
          href="/checkout"
          aria-disabled={unavailable.length > 0 || loading}
          className={`rounded-full bg-[var(--color-oliva)] px-6 py-3 text-center text-white transition hover:opacity-90 ${
            unavailable.length > 0 || loading ? "pointer-events-none opacity-50" : ""
          }`}
        >
          Finalizar compra
        </Link>
      </div>
      <p className="text-xs opacity-70">
        Los precios se confirman en el servidor al registrar el pedido.
      </p>
    </div>
  );
}

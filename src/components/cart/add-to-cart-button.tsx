"use client";

import { useEffect, useState } from "react";
import { useCart } from "@/lib/cart/cart-context";

export function AddToCartButton({ productId }: { productId: string }) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(false), 2000);
    return () => clearTimeout(timer);
  }, [added]);

  return (
    <button
      type="button"
      onClick={() => {
        add(productId, 1);
        setAdded(true);
      }}
      className="rounded-full bg-[var(--color-oliva)] px-6 py-3 text-base font-medium text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      {added ? "Agregado al carrito ✓" : "Agregar al carrito"}
    </button>
  );
}

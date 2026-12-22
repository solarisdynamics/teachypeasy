"use client";

import Link from "next/link";
import { useCart } from "@/lib/cart/cart-context";

export function CartBadge() {
  const { count, ready } = useCart();
  return (
    <Link
      href="/carrito"
      className="relative inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium shadow-sm ring-1 ring-black/5"
    >
      Carrito
      <span
        aria-label={`${count} productos en el carrito`}
        className="min-w-6 rounded-full bg-[var(--color-durazno)] px-2 text-center text-xs"
      >
        {ready ? count : 0}
      </span>
    </Link>
  );
}

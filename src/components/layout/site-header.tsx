import Link from "next/link";
import { CartBadge } from "@/components/cart/cart-badge";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-10 border-b border-black/5 bg-[var(--color-crema)]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="text-xl font-semibold text-[var(--color-oliva)]">
          TeachyPeasy
        </Link>
        <nav aria-label="Principal" className="hidden items-center gap-6 text-sm md:flex">
          <Link href="/catalogo" className="hover:underline">Catálogo</Link>
          <Link href="/contacto" className="hover:underline">Contacto</Link>
        </nav>
        <CartBadge />
      </div>
    </header>
  );
}

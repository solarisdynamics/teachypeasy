import Link from "next/link";
import type { ReactNode } from "react";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--color-crema)]">
      <header className="border-b border-black/5 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/admin/productos" className="font-semibold text-[var(--color-oliva)]">
            TeachyPeasy · Administración
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/admin/pedidos" className="underline">Pedidos</Link>
            <Link href="/admin/reclamos" className="underline">Reclamos</Link>
              <Link href="/admin/entregas" className="underline">Entregas</Link>
            <Link href="/" className="underline">Ver tienda</Link>
          </nav>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-8">{children}</div>
    </div>
  );
}

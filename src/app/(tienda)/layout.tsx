
import type { ReactNode } from "react";
import { CartProvider } from "@/lib/cart/cart-context";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { getAdminSession } from "@/lib/auth/admin";

export default async function TiendaLayout({
  children,
}: {
  children: ReactNode;
}) {
  const admin = await getAdminSession();

  if (!admin) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#fff9f2] px-6">
        <div className="max-w-lg text-center">
          <div className="text-6xl mb-6">🌷</div>
          <h1 className="text-4xl font-bold text-[#68775a] mb-4">
            TeachyPeasy
          </h1>
          <h2 className="text-2xl font-semibold text-[#d78d79] mb-4">
            ¡Estamos preparando algo lindo!
          </h2>
          <p className="text-lg text-gray-600 leading-relaxed">
            Estamos realizando tareas de mantenimiento para mejorar nuestra
            tienda. Muy pronto volveremos con novedades.
          </p>
          <div className="mt-8 text-2xl">📚 ✏️ 🌼</div>
        </div>
      </main>
    );
  }

  return (
    <CartProvider>
      <SiteHeader />
      <div className="min-h-[70vh]">{children}</div>
      <SiteFooter />
    </CartProvider>
  );
}

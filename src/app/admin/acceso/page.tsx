import type { Metadata } from "next";
import { iniciarSesion } from "../actions";

export const metadata: Metadata = { title: "Acceso | Administración", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AccesoPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto mt-16 max-w-sm space-y-6 rounded-2xl bg-white p-8 ring-1 ring-black/5">
      <h1 className="text-2xl font-semibold text-[var(--color-oliva)]">Acceso de administración</h1>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <form action={iniciarSesion} className="space-y-4">
        <label className="block text-sm">Correo
          <input name="email" type="email" required autoComplete="username" className="mt-1 w-full rounded-xl border border-black/10 px-3 py-2" />
        </label>
        <label className="block text-sm">Contraseña
          <input name="password" type="password" required autoComplete="current-password" className="mt-1 w-full rounded-xl border border-black/10 px-3 py-2" />
        </label>
        <button type="submit" className="w-full rounded-full bg-[var(--color-oliva)] px-6 py-3 text-white">Ingresar</button>
      </form>
    </main>
  );
}

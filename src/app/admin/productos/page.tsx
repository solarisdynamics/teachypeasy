import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { formatPrice } from "@/lib/format";
import { crearProducto, cerrarSesion } from "../actions";

export const dynamic = "force-dynamic";

export default async function ProductosAdmin({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase } = await requireAdmin();
  const { data: productos } = await supabase
    .from("products")
    .select("id, name, slug, price_cents, status, cover_r2_key, deleted_at")
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(200);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Productos</h1>
        <form action={cerrarSesion}><button type="submit" className="text-sm underline">Cerrar sesión</button></form>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <form action={crearProducto} className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 ring-1 ring-black/5">
        <label className="flex-1 text-sm">Nombre
          <input name="nombre" required maxLength={200} className="mt-1 w-full rounded-xl border border-black/10 px-3 py-2" />
        </label>
        <label className="text-sm">Precio (ARS)
          <input name="precio" type="number" step="0.01" min="0" required className="mt-1 w-40 rounded-xl border border-black/10 px-3 py-2" />
        </label>
        <button type="submit" className="rounded-full bg-[var(--color-oliva)] px-5 py-2 text-white">Crear borrador</button>
      </form>

      <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-black/5">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-black/10 text-xs uppercase opacity-70">
            <tr>
              <th className="p-3">Producto</th><th className="p-3">Precio</th><th className="p-3">Estado</th><th className="p-3">Portada</th><th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {(productos ?? []).map((p) => (
              <tr key={p.id} className="border-b border-black/5">
                <td className="p-3 font-medium">{p.name}</td>
                <td className="p-3">{formatPrice(p.price_cents)}</td>
                <td className="p-3">{p.status}</td>
                <td className="p-3">{p.cover_r2_key ? "Sí" : "—"}</td>
                <td className="p-3 text-right"><Link href={`/admin/productos/${p.id}`} className="underline">Editar</Link></td>
              </tr>
            ))}
            {(productos ?? []).length === 0 && (
              <tr><td className="p-6 text-center opacity-70" colSpan={5}>Todavía no hay productos.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

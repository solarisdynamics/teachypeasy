import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { formatPrice } from "@/lib/format";
import { actualizarProducto, eliminarImagen, moverImagen } from "../../actions";
import { ReemplazarMuestra, SubidaArchivo, SubidaMuestras } from "./subida";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COVERS_BASE_URL = process.env.NEXT_PUBLIC_COVERS_BASE_URL;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mensaje?: string; error?: string }>;
};

export default async function AdminProducto({ params, searchParams }: Props) {
  const { id } = await params;
  const { mensaje, error } = await searchParams;
  if (!UUID.test(id)) notFound();

  const { supabase } = await requireAdmin();

  const { data: producto } = await supabase.from("products").select("*").eq("id", id).maybeSingle();
  if (!producto) notFound();

  const { data: imagenes, error: errorImagenes } = await supabase
    .from("product_images")
    .select("id, r2_key, alt_text, position")
    .eq("product_id", id)
    .order("position", { ascending: true });

  const { data: vigente } = await supabase
    .from("product_files")
    .select("digital_file_id, version")
    .eq("product_id", id)
    .eq("is_current", true)
    .maybeSingle();

  let archivo: { nombre: string; tamano: number; version: number } | null = null;
  if (vigente) {
    const { data: df } = await supabase
      .from("digital_files")
      .select("original_filename, size_bytes")
      .eq("id", vigente.digital_file_id)
      .maybeSingle();
    if (df) archivo = { nombre: df.original_filename, tamano: df.size_bytes, version: vigente.version };
  }

  const inputClase = "mt-1 w-full rounded-xl border border-black/10 px-3 py-2";

  return (
    <div className="space-y-10">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{producto.name}</h1>
        <p className="text-sm opacity-80">Estado: {producto.status} · {formatPrice(producto.price_cents)}</p>
      </header>

      {mensaje && <p role="status" className="rounded-xl bg-[var(--color-salvia)]/40 p-3 text-sm">{mensaje}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {/* Datos del producto */}
      <section className="space-y-4 rounded-2xl bg-white p-6 ring-1 ring-black/5">
        <h2 className="text-lg font-semibold">Datos</h2>
        <form action={actualizarProducto} className="grid gap-4 md:grid-cols-2">
          <input type="hidden" name="producto_id" value={producto.id} />
          <label className="text-sm md:col-span-2">Nombre
            <input name="nombre" defaultValue={producto.name} required maxLength={200} className={inputClase} />
          </label>
          <label className="text-sm">Precio (ARS)
            <input name="precio" type="number" step="0.01" min="0" required defaultValue={(producto.price_cents / 100).toFixed(2)} className={inputClase} />
          </label>
          <label className="text-sm">Estado
            <select name="estado" defaultValue={producto.status} className={inputClase}>
              <option value="draft">Borrador</option>
              <option value="published">Publicado</option>
              <option value="unpublished">Despublicado</option>
            </select>
          </label>
          <label className="text-sm md:col-span-2">Descripción
            <textarea name="descripcion" rows={5} maxLength={10000} defaultValue={producto.description} className={inputClase} />
          </label>
          <div className="md:col-span-2">
            <button type="submit" className="rounded-full bg-[var(--color-oliva)] px-6 py-2 text-white">Guardar datos</button>
          </div>
        </form>
      </section>

      {/* Archivo descargable: PRIVADO */}
      <section className="space-y-4 rounded-2xl bg-white p-6 ring-1 ring-black/5">
        <h2 className="text-lg font-semibold">Archivo descargable (privado)</h2>
        <p className="text-sm">
          {archivo
            ? <>Versión vigente {archivo.version}: <strong>{archivo.nombre}</strong> ({Math.round(archivo.tamano / 1024)} KB). Se entrega solo después del pago.</>
            : <span className="text-red-800">Este producto todavía no tiene archivo. No se puede publicar sin uno.</span>}
        </p>
        <SubidaArchivo productoId={producto.id} />
      </section>

      {/* Galería de muestras: PÚBLICO, con marca de agua */}
      <section className="space-y-4 rounded-2xl bg-white p-6 ring-1 ring-black/5">
        <h2 className="text-lg font-semibold">Galería de muestras (con marca de agua)</h2>
        <p className="text-sm opacity-80">
          Estas imágenes son solo vista previa. Nunca se entregan al comprador. La primera de la lista es la portada del catálogo.
        </p>

        <SubidaMuestras productoId={producto.id} />
                    {errorImagenes && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
            Error al cargar las imágenes: {errorImagenes.message}
          </p>
        )}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(imagenes ?? []).map((img, i) => {
            const url = COVERS_BASE_URL ? `${COVERS_BASE_URL}/${img.r2_key}` : null;
            return (
              <li key={img.id} className="space-y-2 rounded-xl p-3 ring-1 ring-black/10">
                <div className="aspect-[4/3] overflow-hidden rounded-lg bg-[var(--color-crema)]">
                  {url
                    ? <img src={url} alt="" className="h-full w-full object-cover" />
                    : <p className="p-4 text-xs">Configurá NEXT_PUBLIC_COVERS_BASE_URL para ver la vista previa.</p>}
                </div>
                <p className="text-xs opacity-70">Posición {i + 1}</p>

                <div className="flex gap-2">
                  <form action={moverImagen}>
                    <input type="hidden" name="producto_id" value={producto.id} />
                    <input type="hidden" name="imagen_id" value={img.id} />
                    <button name="direccion" value="arriba" aria-label="Subir" className="rounded-full px-3 py-1 ring-1 ring-black/10">↑</button>
                    <button name="direccion" value="abajo" aria-label="Bajar" className="ml-1 rounded-full px-3 py-1 ring-1 ring-black/10">↓</button>
                  </form>
                  <form action={eliminarImagen}>
                    <input type="hidden" name="producto_id" value={producto.id} />
                    <input type="hidden" name="imagen_id" value={img.id} />
                    <button type="submit" className="rounded-full px-3 py-1 text-red-800 ring-1 ring-red-200">Eliminar</button>
                  </form>
                </div>

                <ReemplazarMuestra productoId={producto.id} imagenId={img.id} />
              </li>
            );
          })}
        </ul>
        {(imagenes ?? []).length === 0 && <p className="text-sm opacity-70">Todavía no hay muestras.</p>}
      </section>
    </div>
  );
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { getBuckets } from "@/lib/cloudflare/r2";
import { moverId, type Direccion } from "@/lib/galeria/orden";
import { sincronizarPortada } from "@/lib/admin/galeria";
import { createServerSupabase } from "@/lib/supabase/server-client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ESTADOS = ["draft", "published", "unpublished"] as const;
type Estado = (typeof ESTADOS)[number];

function esEstado(valor: string): valor is Estado {
  return (ESTADOS as readonly string[]).includes(valor);
}

const texto = (formData: FormData, campo: string) => String(formData.get(campo) ?? "").trim();
const enc = (mensaje: string) => encodeURIComponent(mensaje);

function volver(productoId: string, params: { mensaje?: string; error?: string }): never {
  const qs = new URLSearchParams();
  if (params.mensaje) qs.set("mensaje", params.mensaje);
  if (params.error) qs.set("error", params.error);
  redirect(`/admin/productos/${productoId}?${qs.toString()}`);
}

function refrescarTienda() {
  revalidatePath("/", "page");
  revalidatePath("/catalogo", "page");
  revalidatePath("/producto/[slug]", "page");
}

/** "1500.5" (formato de input numérico) -> centavos enteros. */
function pesosACentavos(valor: string): number | null {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(valor)) return null;
  return Math.round(Number(valor) * 100);
}

function slugify(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

// ---------- Sesión ----------

export async function iniciarSesion(formData: FormData) {
  const email = texto(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const supabase = await createServerSupabase();

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(`/admin/acceso?error=${enc("Correo o contraseña incorrectos.")}`);

  const { data: esAdmin } = await supabase.rpc("is_admin");
  if (!esAdmin) {
    await supabase.auth.signOut();
    redirect(`/admin/acceso?error=${enc("Esta cuenta no tiene acceso de administración.")}`);
  }
  redirect("/admin/productos");
}

export async function cerrarSesion() {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect("/admin/acceso");
}

// ---------- Productos ----------

export async function crearProducto(formData: FormData) {
  const { supabase } = await requireAdmin();
  const nombre = texto(formData, "nombre");
  const precio = pesosACentavos(texto(formData, "precio"));
  const slug = slugify(nombre);

  if (!nombre || nombre.length > 200 || !slug || precio === null) {
    redirect(`/admin/productos?error=${enc("Revisá el nombre y el precio.")}`);
  }

  const { data, error } = await supabase
    .from("products")
    .insert({ name: nombre, slug, price_cents: precio, status: "draft" })
    .select("id")
    .single();
  if (error || !data) {
    const duplicado = error?.message.includes("duplicate") ?? false;
    redirect(`/admin/productos?error=${enc(duplicado ? "Ya existe un producto con un nombre parecido." : "No se pudo crear el producto.")}`);
  }

  revalidatePath("/admin/productos");
  redirect(`/admin/productos/${data.id}?mensaje=${enc("Producto creado como borrador.")}`);
}

export async function actualizarProducto(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = texto(formData, "producto_id");
  if (!UUID.test(id)) redirect("/admin/productos");

  const nombre = texto(formData, "nombre");
  const descripcion = String(formData.get("descripcion") ?? "").slice(0, 10000);
  const precio = pesosACentavos(texto(formData, "precio"));
  const estado = texto(formData, "estado");

  if (!nombre || nombre.length > 200 || precio === null || !esEstado(estado)) {
    volver(id, { error: "Revisá nombre, precio y estado." });
  }

  const { data: actual } = await supabase
    .from("products")
    .select("published_at")
    .eq("id", id)
    .maybeSingle();

  let publicadoEn: string | null = actual?.published_at ?? null;
  if (estado === "published") {
    // Regla de negocio: no se publica un producto sin archivo descargable.
    const { data: vigente } = await supabase
      .from("product_files")
      .select("id")
      .eq("product_id", id)
      .eq("is_current", true)
      .limit(1)
      .maybeSingle();
    if (!vigente) volver(id, { error: "Subí el archivo descargable antes de publicar." });
    publicadoEn = publicadoEn ?? new Date().toISOString();
  } else if (estado === "draft") {
    publicadoEn = null;
  }

  const { error } = await supabase
    .from("products")
    .update({ name: nombre, description: descripcion, price_cents: precio, status: estado, published_at: publicadoEn })
    .eq("id", id);
  if (error) volver(id, { error: "No se pudieron guardar los cambios." });

  refrescarTienda();
  volver(id, { mensaje: "Cambios guardados." });
}

// ---------- Galería de muestras (bucket público, con marca de agua) ----------

export async function eliminarImagen(formData: FormData) {
  const { supabase } = await requireAdmin();
  const productoId = texto(formData, "producto_id");
  const imagenId = texto(formData, "imagen_id");
  if (!UUID.test(productoId) || !UUID.test(imagenId)) redirect("/admin/productos");

  const { data: actual } = await supabase
    .from("product_images")
    .select("r2_key")
    .eq("id", imagenId)
    .maybeSingle();

  const { error } = await supabase.from("product_images").delete().eq("id", imagenId);
  if (error) volver(productoId, { error: "No se pudo eliminar la imagen." });

  if (actual) {
    const { portadas } = await getBuckets();
    await portadas.delete(actual.r2_key);
  }
  await sincronizarPortada(supabase, productoId);
  refrescarTienda();
  volver(productoId, { mensaje: "Imagen eliminada." });
}

export async function moverImagen(formData: FormData) {
  const { supabase } = await requireAdmin();
  const productoId = texto(formData, "producto_id");
  const imagenId = texto(formData, "imagen_id");
  const direccion = texto(formData, "direccion");
  if (!UUID.test(productoId) || !UUID.test(imagenId)) redirect("/admin/productos");
  if (direccion !== "arriba" && direccion !== "abajo") volver(productoId, { error: "Dirección no válida." });

  const { data: filas } = await supabase
    .from("product_images")
    .select("id")
    .eq("product_id", productoId)
    .order("position", { ascending: true });

  const nuevoOrden = moverId((filas ?? []).map((f) => f.id), imagenId, direccion as Direccion);
  if (!nuevoOrden) volver(productoId, { error: "No se puede mover la imagen en esa dirección." });

  // Reordenado atómico en la base (función reorder_product_images).
  const { error } = await supabase.rpc("reorder_product_images", {
    p_product_id: productoId,
    p_ids: nuevoOrden,
  });
  if (error) volver(productoId, { error: "No se pudo reordenar la galería." });

  await sincronizarPortada(supabase, productoId);
  refrescarTienda();
  volver(productoId, { mensaje: "Orden actualizado." });
}

// ---------- Archivo descargable (bucket PRIVADO, sin marca de agua) ----------

import { revalidatePath } from "next/cache";
import { autorizarSubida } from "@/lib/admin/guard";
import { sincronizarPortada } from "@/lib/admin/galeria";
import { leerCuerpo } from "@/lib/admin/leer-cuerpo";
import { getBuckets } from "@/lib/cloudflare/r2";
import { claveMuestra, detectarImagen, LIMITE_IMAGEN_BYTES } from "@/lib/storage/magic";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CACHE_MUESTRA = "public, max-age=31536000, immutable";

/**
 * POST /api/admin/muestras?producto=ID            -> agrega una muestra al final de la galería
 * POST /api/admin/muestras?producto=ID&imagen=ID  -> reemplaza una muestra existente
 * Cuerpo: bytes crudos de UNA imagen (PNG, JPG o WebP), Content-Length obligatorio.
 */
export async function POST(request: Request) {
  const auth = await autorizarSubida(request);
  if (auth instanceof Response) return auth;
  const { supabase } = auth;

  const url = new URL(request.url);
  const productoId = url.searchParams.get("producto") ?? "";
  const imagenId = url.searchParams.get("imagen");
  if (!UUID.test(productoId) || (imagenId !== null && !UUID.test(imagenId))) {
    return Response.json({ error: "Solicitud no válida." }, { status: 400 });
  }

  const cuerpo = await leerCuerpo(request, LIMITE_IMAGEN_BYTES);
  if (!cuerpo.ok) return Response.json({ error: cuerpo.error }, { status: cuerpo.status });

  const bytes = cuerpo.bytes;
  const tipo = detectarImagen(bytes);
  if (!tipo) {
    return Response.json({ error: "El archivo no es una imagen PNG, JPG o WebP válida." }, { status: 415 });
  }

  const { portadas } = await getBuckets();
  const key = claveMuestra(productoId, crypto.randomUUID(), tipo.ext);
  await portadas.put(key, bytes, {
    httpMetadata: { contentType: tipo.mime, cacheControl: CACHE_MUESTRA },
  });

  if (imagenId !== null) {
    const { data: actual } = await supabase
      .from("product_images")
      .select("r2_key")
      .eq("id", imagenId)
      .eq("product_id", productoId)
      .maybeSingle();
    if (!actual) {
      await portadas.delete(key);
      return Response.json({ error: "La imagen ya no existe." }, { status: 404 });
    }

    const { error } = await supabase
      .from("product_images")
      .update({ r2_key: key, mime_type: tipo.mime, size_bytes: bytes.byteLength })
      .eq("id", imagenId);
    if (error) {
      await portadas.delete(key);
      return Response.json({ error: "No se pudo reemplazar la imagen." }, { status: 500 });
    }

    await portadas.delete(actual.r2_key);
    await sincronizarPortada(supabase, productoId);
    revalidatePath("/");
    revalidatePath("/catalogo");
    return Response.json({ ok: true, reemplazada: imagenId }, { status: 200 });
  }

  const { data: ultima } = await supabase
    .from("product_images")
    .select("position")
    .eq("product_id", productoId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: fila, error } = await supabase
    .from("product_images")
    .insert({
      product_id: productoId,
      r2_key: key,
      position: (ultima?.position ?? 0) + 1,
      mime_type: tipo.mime,
      size_bytes: bytes.byteLength,
      alt_text: "",
    })
    .select("id, position")
    .single();
  if (error || !fila) {
    await portadas.delete(key);
    return Response.json({ error: "No se pudo guardar la imagen." }, { status: 500 });
  }

  await sincronizarPortada(supabase, productoId);
  revalidatePath("/");
  revalidatePath("/catalogo");
  return Response.json({ ok: true, id: fila.id, position: fila.position }, { status: 201 });
}

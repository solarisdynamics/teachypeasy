import { autorizarSubida } from "@/lib/admin/guard";
import { leerCuerpo } from "@/lib/admin/leer-cuerpo";
import { getBuckets } from "@/lib/cloudflare/r2";
import { claveArchivo, esPdf, LIMITE_PDF_BYTES, nombreSeguro } from "@/lib/storage/magic";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/admin/archivo?producto=ID&nombre=NOMBRE.pdf
 * Cuerpo: bytes crudos del PDF limpio. Se guarda en el bucket PRIVADO y se activa como
 * nueva versión vigente. Las compras anteriores conservan su versión (snapshot).
 */
export async function POST(request: Request) {
  const auth = await autorizarSubida(request);
  if (auth instanceof Response) return auth;
  const { supabase } = auth;

  const url = new URL(request.url);
  const productoId = url.searchParams.get("producto") ?? "";
  if (!UUID.test(productoId)) {
    return Response.json({ error: "Solicitud no válida." }, { status: 400 });
  }
  const nombre = nombreSeguro(url.searchParams.get("nombre") ?? "archivo.pdf");

  const cuerpo = await leerCuerpo(request, LIMITE_PDF_BYTES);
  if (!cuerpo.ok) return Response.json({ error: cuerpo.error }, { status: cuerpo.status });

  const bytes = cuerpo.bytes;
  if (!esPdf(bytes)) {
    return Response.json({ error: "El archivo no es un PDF válido." }, { status: 415 });
  }

  // bytes se reservó con el tamaño exacto, así que bytes.buffer es el archivo completo.
  const digest = await crypto.subtle.digest("SHA-256", bytes.buffer as ArrayBuffer);
  const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");

  const { privado } = await getBuckets();
  const key = claveArchivo(productoId, crypto.randomUUID());
  await privado.put(key, bytes, { httpMetadata: { contentType: "application/pdf" } });

  const { data: fila, error } = await supabase
    .from("digital_files")
    .insert({
      r2_key: key,
      original_filename: nombre,
      mime_type: "application/pdf",
      size_bytes: bytes.byteLength,
      sha256,
    })
    .select("id")
    .single();
  if (error || !fila) {
    await privado.delete(key);
    return Response.json({ error: "No se pudo registrar el archivo." }, { status: 500 });
  }

  const { data: version, error: errorVigente } = await supabase.rpc("set_current_product_file", {
    p_product_id: productoId,
    p_digital_file_id: fila.id,
  });
  if (errorVigente) {
    await privado.delete(key);
    return Response.json({ error: "No se pudo activar el archivo como versión vigente." }, { status: 500 });
  }

  return Response.json({ ok: true, version }, { status: 201 });
}

import { createAdminClient } from "@/lib/supabase/admin-client";
import { getBuckets } from "@/lib/cloudflare/r2";

export const dynamic = "force-dynamic";

async function hash(text: string) {
  const bytes = new TextEncoder().encode(text);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

function noDisponible() {
  return new Response("El enlace no está disponible o venció.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  if (!/^[a-f0-9]{64}$/.test(token)) return noDisponible();

  const fileId = new URL(request.url).searchParams.get("file");
  if (!fileId) return noDisponible();

  const db: any = createAdminClient();
  const tokenHash = await hash(token);

  const { data: link } = await db
    .from("download_links")
    .select("id,order_id,expires_at,max_downloads,downloads_count,revoked_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!link || link.revoked_at || Date.parse(link.expires_at) <= Date.now() ||
      link.downloads_count >= link.max_downloads) return noDisponible();

  const { data: order } = await db
    .from("orders")
    .select("id,status")
    .eq("id", link.order_id)
    .maybeSingle();

  if (!order || !["paid", "fulfilled"].includes(order.status)) return noDisponible();

  const { data: items } = await db
    .from("order_items")
    .select("id")
    .eq("order_id", order.id);

  if (!items?.length) return noDisponible();

  const { data: snapshot } = await db
    .from("order_item_files")
    .select("digital_file_id,original_filename_snapshot,mime_type_snapshot,sha256_snapshot")
    .eq("digital_file_id", fileId)
    .in("order_item_id", items.map((item: any) => item.id))
    .maybeSingle();

  if (!snapshot) return noDisponible();

  const { data: digital } = await db
    .from("digital_files")
    .select("r2_key,mime_type,sha256")
    .eq("id", fileId)
    .maybeSingle();

  if (!digital || digital.sha256 !== snapshot.sha256_snapshot) return noDisponible();

  const { privado } = await getBuckets();
  const object = await privado.get(digital.r2_key);
  if (!object) return noDisponible();

  const { data: consumed, error: consumeError } = await db.rpc("consume_download_link", {
    p_token_hash: tokenHash,
    p_digital_file_id: fileId,
    p_user_agent: request.headers.get("user-agent") || null,
  });

  if (consumeError || consumed !== link.order_id) return noDisponible();

  const filename = snapshot.original_filename_snapshot.replace(/[\r\n"]/g, "_");
  const headers = new Headers();
  headers.set("Content-Type", snapshot.mime_type_snapshot || digital.mime_type || "application/octet-stream");
  headers.set("Content-Length", String(object.size));
  headers.set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
  headers.set("Cache-Control", "private, no-store, max-age=0");
  headers.set("X-Content-Type-Options", "nosniff");

  return new Response(object.body, { status: 200, headers });
}

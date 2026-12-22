import type { createServerSupabase } from "@/lib/supabase/server-client";

type SupabaseServidor = Awaited<ReturnType<typeof createServerSupabase>>;

/** La portada de las tarjetas es siempre la primera muestra de la galería. */
export async function sincronizarPortada(supabase: SupabaseServidor, productoId: string) {
  const { data } = await supabase
    .from("product_images")
    .select("r2_key")
    .eq("product_id", productoId)
    .order("position", { ascending: true })
    .limit(1)
    .maybeSingle();
  await supabase.from("products").update({ cover_r2_key: data?.r2_key ?? null }).eq("id", productoId);
}

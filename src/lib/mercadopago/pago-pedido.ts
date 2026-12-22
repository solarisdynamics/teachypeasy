import type { createAdminClient } from "@/lib/supabase/admin-client";
import { crearOrden } from "@/lib/mercadopago/client";
import { extraerUrlDePago } from "@/lib/mercadopago/orden";

type Admin = ReturnType<typeof createAdminClient>;

/** URL de pago de un pedido. Reutiliza la orden existente: reintentar no crea órdenes duplicadas. */
export async function obtenerUrlDePago(admin: Admin, pedidoId: string): Promise<string> {
  const { data: pedido, error } = await admin
    .from("orders")
    .select("id, status, customer_email, total_cents, mp_checkout_url")
    .eq("id", pedidoId)
    .single();
  if (error || !pedido) throw new Error("PEDIDO_NO_ENCONTRADO");
  if (pedido.status !== "pending_payment" && pedido.status !== "payment_failed") {
    throw new Error("PEDIDO_NO_PAGABLE");
  }
  if (pedido.mp_checkout_url) return pedido.mp_checkout_url;

  const { data: lineas, error: errorLineas } = await admin
    .from("order_items")
    .select("product_name_snapshot, unit_price_cents_snapshot, quantity")
    .eq("order_id", pedidoId);
  if (errorLineas || !lineas || lineas.length === 0) throw new Error("PEDIDO_SIN_LINEAS");

  const orden = await crearOrden({
    pedidoId,
    email: pedido.customer_email,
    totalCents: pedido.total_cents,
    items: lineas.map((l) => ({
      titulo: l.product_name_snapshot,
      cantidad: l.quantity,
      precioCents: l.unit_price_cents_snapshot,
    })),
  });
  const url = extraerUrlDePago(orden);

  // Guarda solo si nadie lo hizo antes (dos reintentos simultáneos).
  const { data: guardado } = await admin
    .from("orders")
    .update({ mp_order_id: orden.id, mp_checkout_url: url })
    .eq("id", pedidoId)
    .is("mp_checkout_url", null)
    .select("mp_checkout_url");

  if (guardado && guardado.length > 0) {
    await admin.from("order_events").insert({
      order_id: pedidoId,
      event_type: "orden_mp_creada",
      actor: "system",
      data: { mp_order_id: orden.id },
    });
    return url;
  }
  const { data: existente } = await admin.from("orders").select("mp_checkout_url").eq("id", pedidoId).single();
  return existente?.mp_checkout_url ?? url;
}

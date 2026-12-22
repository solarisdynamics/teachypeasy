import { leerCuerpo } from "@/lib/admin/leer-cuerpo";
import { obtenerOrden, obtenerPago, type PagoMP } from "@/lib/mercadopago/client";
import { verificarFirma } from "@/lib/mercadopago/firma";
import { pagosDeOrden } from "@/lib/mercadopago/orden";
import { normalizarEstado, referenciaDePedido } from "@/lib/mercadopago/mapeo";
import type { Json } from "@/lib/database.types";
import { createAdminClient } from "@/lib/supabase/admin-client";

export const dynamic = "force-dynamic";

const LIMITE_WEBHOOK = 16 * 1024;
const ID_VALIDO = /^[0-9A-Za-z_-]{1,100}$/;
const ERRORES_PERMANENTES = /PEDIDO_INEXISTENTE|PAGO_DE_OTRO_PEDIDO|ORDEN_MP_NO_CORRESPONDE/;

type Admin = ReturnType<typeof createAdminClient>;
type Estado = "received" | "processing" | "processed" | "ignored" | "failed";

async function marcar(admin: Admin, clave: string, estado: Estado, error?: string) {
  await admin
    .from("payment_webhook_events")
    .update({
      status: estado,
      last_error: error ? error.slice(0, 2000) : null,
      processed_at: estado === "processed" ? new Date().toISOString() : null,
    })
    .eq("dedupe_key", clave);
}

/** Reserva la notificación para procesarla una sola vez. */
async function reservar(admin: Admin, clave: string, topic: string, recurso: string, payload: unknown) {
  const { data: insertado } = await admin
    .from("payment_webhook_events")
    .upsert(
      { provider: "mercadopago", dedupe_key: clave, topic, resource_id: recurso, payload: payload as Json, status: "processing", attempts: 1 },
      { onConflict: "dedupe_key", ignoreDuplicates: true },
    )
    .select("id");
  if (insertado && insertado.length > 0) return "nueva" as const;

  const { data: previo } = await admin.from("payment_webhook_events").select("status").eq("dedupe_key", clave).single();
  if (previo?.status === "processed" || previo?.status === "ignored") return "duplicada" as const;
  if (previo?.status === "processing") return "ocupada" as const;
  await admin.from("payment_webhook_events").update({ status: "processing" }).eq("dedupe_key", clave);
  return "nueva" as const;
}

/** Aplica un pago verificado en la API mediante la función SQL atómica. */
async function aplicarPago(admin: Admin, pago: PagoMP): Promise<"aplicado" | "ignorado"> {
  const estado = normalizarEstado(pago.status);
  const pedidoId = referenciaDePedido(pago.external_reference);
  if (!estado || !pedidoId) return "ignorado";

  const { data, error } = await admin.rpc("registrar_pago_mercadopago", {
    p_order_id: pedidoId,
    p_payment: {
      id: String(pago.id),
      status: estado,
      status_detail: pago.status_detail ?? null,
      transaction_amount: pago.transaction_amount,
      currency_id: pago.currency_id,
      payment_type_id: pago.payment_type_id ?? null,
      date_approved: pago.date_approved ?? null,
      refunds: (pago.refunds ?? []).map((r) => ({ id: String(r.id), amount: r.amount, status: r.status })),
    },
  });
  if (error) throw Object.assign(new Error(error.message), { permanente: ERRORES_PERMANENTES.test(error.message) });
  const resultado = data as { result?: unknown } | null;
  if (resultado?.result === "inconsistent") return "ignorado";
  return "aplicado";
}

/** Actualiza el pedido según los reembolsos confirmados por Orders API. */
async function sincronizarEstadoReembolsos(admin: Admin, pedidoId: string) {
  const { data: pagos, error: pagosError } = await admin
    .from("payments")
    .select("id, amount_cents")
    .eq("order_id", pedidoId);

  if (pagosError || !pagos?.length) return;

  const ids = pagos.map((p: any) => p.id);
  const { data: reembolsos, error: reembolsosError } = await admin
    .from("refunds")
    .select("payment_id, amount_cents, status")
    .in("payment_id", ids)
    .eq("kind", "refund")
    .eq("status", "approved");

  if (reembolsosError || !reembolsos?.length) return;

  const totalPagado = pagos.reduce(
    (s: number, p: any) => s + Number(p.amount_cents || 0), 0
  );
  const totalReembolsado = reembolsos.reduce(
    (s: number, r: any) => s + Number(r.amount_cents || 0), 0
  );

  if (totalReembolsado <= 0) return;

  const nuevoEstado = totalReembolsado >= totalPagado
    ? "refunded"
    : "partially_refunded";

  const { error } = await admin
    .from("orders")
    .update({ status: nuevoEstado })
    .eq("id", pedidoId)
    .in("status", ["paid", "fulfilled", "partially_refunded", "refunded"]);

  if (error) throw new Error("No se pudo actualizar el estado del pedido reembolsado.");
}

/** Encola la entrega después de confirmar el pago. La función SQL es idempotente. */
async function encolarEntrega(admin: Admin, pedidoId: string) {
  const { error } = await admin.rpc("encolar_entrega_pedido", {
    p_order_id: pedidoId,
  });
  if (error) throw new Error(`No se pudo encolar la entrega: ${error.message}`);
}

/**
 * POST /api/webhooks/mercadopago
 * topic "order": consulta la orden, la vincula al pedido y aplica cada pago de transactions.payments.
 * topic "payment": consulta el pago y lo aplica.
 * Siempre verifica la firma y consulta la API: el cuerpo del mensaje nunca decide el estado.
 */
export async function POST(request: Request) {
  const cuerpo = await leerCuerpo(request, LIMITE_WEBHOOK);
  if (!cuerpo.ok) return Response.json({ error: cuerpo.error }, { status: cuerpo.status });

  let mensaje: { type?: string; topic?: string; action?: string; data?: { id?: string | number } };
  try {
    mensaje = JSON.parse(new TextDecoder().decode(cuerpo.bytes));
  } catch {
    return Response.json({ error: "Cuerpo JSON no válido." }, { status: 400 });
  }

  const url = new URL(request.url);
  const idEnUrl = url.searchParams.get("data.id");
  const idEnCuerpo = mensaje.data?.id !== undefined ? String(mensaje.data.id) : null;
  const recurso = idEnUrl ?? idEnCuerpo;
  if (!recurso || (idEnUrl && idEnCuerpo && idEnUrl.toLowerCase() !== idEnCuerpo.toLowerCase())) {
    return Response.json({ error: "data.id ausente o inconsistente." }, { status: 400 });
  }

  // VERIFICAR contra la documentación: el manifiesto de firma usa data.id tal como llega.
  const firmaValida = await verificarFirma({
    firma: request.headers.get("x-signature"),
    requestId: request.headers.get("x-request-id"),
    dataId: recurso,
    secreto: process.env.MERCADOPAGO_WEBHOOK_SECRET ?? "",
  });
  if (!firmaValida) return Response.json({ error: "Firma no válida." }, { status: 401 });

  const topic = mensaje.type ?? mensaje.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const tipoNormalizado = topic === "orders" ? "order" : topic;
  if (tipoNormalizado !== "order" && tipoNormalizado !== "payment") {
    return Response.json({ ok: true, ignorado: true }, { status: 200 });
  }
  if (!ID_VALIDO.test(recurso)) return Response.json({ error: "Identificador no válido." }, { status: 400 });

  const admin = createAdminClient();
  const clave = `${tipoNormalizado}:${recurso}:${mensaje.action ?? "update"}`;
  const reserva = await reservar(admin, clave, tipoNormalizado, recurso, mensaje);
  if (reserva === "duplicada") return Response.json({ ok: true, duplicado: true }, { status: 200 });
  if (reserva === "ocupada") return Response.json({ error: "En proceso." }, { status: 503 });

  try {
    let aplicados = 0;

    if (tipoNormalizado === "order") {
      const orden = await obtenerOrden(recurso);
      const pedidoId = referenciaDePedido(orden.external_reference);
      if (!pedidoId) {
        await marcar(admin, clave, "ignored", "La orden no referencia un pedido de TeachyPeasy");
        return Response.json({ ok: true, ignorado: true }, { status: 200 });
      }

      const { error: errorOrden } = await admin.rpc("registrar_orden_mercadopago", {
        p_order_id: pedidoId,
        p_mp_order_id: recurso,
        p_status: orden.status ?? "desconocido",
      });
      if (errorOrden) {
        throw Object.assign(new Error(errorOrden.message), { permanente: ERRORES_PERMANENTES.test(errorOrden.message) });
      }

      // En Orders API los pagos vienen embebidos en transactions.payments.
      // Sus IDs PAY... pertenecen a Orders y no se consultan en /v1/payments/{id}.
      const moneda = orden.currency ?? orden.currency_id;
      for (const pagoOrden of pagosDeOrden(orden)) {
        const pago: PagoMP = {
          id: pagoOrden.id,
          status: pagoOrden.status,
          status_detail: pagoOrden.status_detail ?? null,
          transaction_amount: Number(pagoOrden.amount),
          currency_id: moneda ?? "",
          payment_type_id: pagoOrden.payment_method?.type ?? null,
          date_approved: pagoOrden.date_approved ?? null,
          external_reference: orden.external_reference ?? null,
          refunds: (orden.transactions?.refunds ?? [])
            .filter((r) => String(r.transaction_id) === String(pagoOrden.id))
            .flatMap((r) => {
              if (r.id === undefined || r.amount === undefined) return [];
              const estadoReembolso =
                r.status === "processed" ? "approved" :
                r.status === "rejected" ? "rejected" :
                r.status === "cancelled" ? "cancelled" : "pending";
              return [{
                id: r.id,
                amount: Number(r.amount),
                status: estadoReembolso,
              }];
            }),
        };
        if (!Number.isFinite(pago.transaction_amount)) {
          throw new Error("La order contiene un monto de pago inválido");
        }
        const resultadoPago = await aplicarPago(admin, pago);
        if (resultadoPago === "aplicado") {
          aplicados++;
          if (normalizarEstado(pago.status) === "approved") {
            await encolarEntrega(admin, pedidoId);
          }
        }
      }

      if (orden.transactions?.refunds?.length) {
        await sincronizarEstadoReembolsos(admin, pedidoId);
      }
    } else {
      const pago = await obtenerPago(recurso);
      const resultadoPago = await aplicarPago(admin, pago);
      if (resultadoPago === "aplicado") {
        aplicados++;
        if (normalizarEstado(pago.status) === "approved") {
          const pedidoId = referenciaDePedido(pago.external_reference);
          if (pedidoId) await encolarEntrega(admin, pedidoId);
        }
      }
    }

    await marcar(admin, clave, aplicados > 0 ? "processed" : "ignored");
    return Response.json({ ok: true, aplicados }, { status: 200 });
  } catch (error) {
    const permanente = error instanceof Error && "permanente" in error && error.permanente === true;
    const texto = error instanceof Error ? error.message : "Error desconocido";
    await marcar(admin, clave, permanente ? "ignored" : "failed", texto);
    return permanente
      ? Response.json({ ok: true, ignorado: true }, { status: 200 })
      : Response.json({ error: "No se pudo procesar la notificación." }, { status: 500 });
  }
}

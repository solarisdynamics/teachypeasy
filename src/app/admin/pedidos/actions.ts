"use server";

import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin-client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function agregarNotaPedido(formData: FormData) {
  const session = await requireAdmin();
  const db: any = createAdminClient();

  const orderId = String(formData.get("order_id") || "");
  const body = String(formData.get("body") || "").trim();

  if (!/^[0-9a-f-]{36}$/i.test(orderId) || body.length < 1 || body.length > 5000) {
    throw new Error("Datos de nota inválidos");
  }

  const { data: pedido } = await db
    .from("orders")
    .select("id")
    .eq("id", orderId)
    .maybeSingle();

  if (!pedido) throw new Error("Pedido inexistente");

  const { data: note, error } = await db
    .from("order_notes")
    .insert({
      order_id: orderId,
      admin_user_id: session.user.id,
      body,
    })
    .select("*")
    .single();

  if (error) throw new Error(`No se pudo guardar la nota: ${error.message}`);

  const { error: auditError } = await db.from("audit_log").insert({
    actor_user_id: session.user.id,
    table_name: "order_notes",
    record_id: note.id,
    action: "insert",
    after_data: note,
  });

  if (auditError) console.error("Error de auditoría de nota:", auditError.message);

  revalidatePath(`/admin/pedidos/${orderId}`);
  revalidatePath("/admin/reclamos");
  redirect(`/admin/pedidos/${orderId}#notas-internas`);
}

import {
  obtenerOrden,
  reembolsarOrden,
  MercadoPagoError,
} from "@/lib/mercadopago/client";
import { montoEnTexto } from "@/lib/mercadopago/orden";

async function ejecutarReembolso(refundId: string, orderId: string) {
  const session = await requireAdmin();
  const db: any = createAdminClient();

  const { data: refund, error: refundError } = await db
    .from("refunds")
    .select("*")
    .eq("id", refundId)
    .single();

  if (refundError || !refund || refund.kind !== "refund") {
    throw new Error("Solicitud de reembolso inexistente.");
  }
  if (refund.status !== "pending") {
    throw new Error("Esta solicitud ya no está pendiente.");
  }

  const { data: payment } = await db
    .from("payments")
    .select("*")
    .eq("id", refund.payment_id)
    .single();

  const { data: order } = await db
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .single();

  if (
    !payment ||
    !order ||
    payment.order_id !== orderId ||
    payment.status !== "approved" ||
    !order.mp_order_id ||
    !refund.idempotency_key
  ) {
    throw new Error("No se pudo validar el pedido y el pago para reembolsar.");
  }

  const { data: anteriores } = await db
    .from("refunds")
    .select("amount_cents")
    .eq("payment_id", payment.id)
    .eq("kind", "refund")
    .in("status", ["pending", "approved"])
    .neq("id", refundId);

  const reservadoAntes = (anteriores || []).reduce(
    (s: number, r: any) => s + Number(r.amount_cents || 0),
    0
  );

  if (Number(refund.amount_cents) + reservadoAntes > Number(payment.amount_cents)) {
    throw new Error("El importe supera el saldo disponible.");
  }

  try {
    const ordenMP = await obtenerOrden(order.mp_order_id);
    const transaccion = ordenMP.transactions?.payments?.find(
      (p: any) => String(p.id) === String(payment.provider_payment_id)
    );

    if (!transaccion?.id) {
      throw new Error("No se encontró la transacción del pago en Mercado Pago.");
    }

    const total = Number(payment.amount_cents);
    const importe = Number(refund.amount_cents);
    const esTotal = importe === total && reservadoAntes === 0;

    const respuesta = await reembolsarOrden({
      ordenId: order.mp_order_id,
      idempotencyKey: refund.idempotency_key,
      ...(esTotal
        ? {}
        : {
            transaccionId: String(transaccion.id),
            monto: montoEnTexto(importe),
          }),
    });

    const reembolsoMP = respuesta.transactions?.refunds?.find(
      (r) => r.id !== undefined
    );

    const estadoMP = String(reembolsoMP?.status || "").toLowerCase();
    const estado = ["approved", "processed"].includes(estadoMP)
      ? "approved"
      : ["rejected", "cancelled"].includes(estadoMP)
        ? estadoMP
        : "pending";

    const { error: updateError } = await db
      .from("refunds")
      .update({
        provider_refund_id: reembolsoMP?.id ? String(reembolsoMP.id) : null,
        status: estado,
        request_error: null,
      })
      .eq("id", refundId);

    if (updateError) throw new Error("Mercado Pago respondió, pero no se pudo actualizar el registro.");

    if (estado === "approved") {
      const { data: acumulados } = await db
        .from("refunds")
        .select("amount_cents")
        .eq("payment_id", payment.id)
        .eq("kind", "refund")
        .eq("status", "approved");

      const reembolsado = (acumulados || []).reduce(
        (s: number, r: any) => s + Number(r.amount_cents || 0),
        0
      );

      if (reembolsado >= total) {
        await db.from("payments").update({ status: "refunded" }).eq("id", payment.id);
        await db.from("orders")
          .update({ status: "refunded" })
          .eq("id", orderId)
          .in("status", ["paid", "fulfilled", "partially_refunded"]);
      } else {
        await db.from("orders")
          .update({ status: "partially_refunded" })
          .eq("id", orderId)
          .in("status", ["paid", "fulfilled", "partially_refunded"]);
      }
    }
  } catch (error) {
    const permanente =
      error instanceof MercadoPagoError &&
      [400, 401, 403, 404, 422].includes(error.status);

    await db.from("refunds").update({
      status: permanente ? "rejected" : "pending",
      request_error: error instanceof Error ? error.message.slice(0, 1000) : "Error desconocido",
    }).eq("id", refundId);

    if (permanente) {
      throw new Error("Mercado Pago rechazó el reembolso. La solicitud quedó registrada como rechazada.");
    }

    throw new Error("No se pudo confirmar el resultado. La solicitud sigue pendiente; reintentá la misma solicitud, no crees otra.");
  }

  revalidatePath(`/admin/pedidos/${orderId}`);
  redirect(`/admin/pedidos/${orderId}#pagos`);
}

export async function solicitarReembolso(formData: FormData) {
  const session = await requireAdmin();
  const db: any = createAdminClient();

  const orderId = String(formData.get("order_id") || "");
  const paymentId = String(formData.get("payment_id") || "");
  const motivo = String(formData.get("reason") || "").trim();
  const importeTexto = String(formData.get("amount") || "").trim().replace(",", ".");

  if (
    !/^[0-9a-f-]{36}$/i.test(orderId) ||
    !/^[0-9a-f-]{36}$/i.test(paymentId) ||
    !/^\d+(\.\d{1,2})?$/.test(importeTexto) ||
    motivo.length < 3 ||
    motivo.length > 500
  ) {
    throw new Error("Completá un importe válido y un motivo de al menos 3 caracteres.");
  }

  const importe = Math.round(Number(importeTexto) * 100);
  if (!Number.isSafeInteger(importe) || importe <= 0) {
    throw new Error("El importe del reembolso no es válido.");
  }

  const { data: payment } = await db
    .from("payments")
    .select("id, order_id, status")
    .eq("id", paymentId)
    .single();

  if (!payment || payment.order_id !== orderId || payment.status !== "approved") {
    throw new Error("El pago no está aprobado o no corresponde a este pedido.");
  }

  const { data: reserva, error } = await db.rpc("reservar_reembolso", {
    p_payment_id: paymentId,
    p_amount_cents: importe,
    p_reason: motivo,
    p_actor_user_id: session.user.id,
  });

  if (error || !reserva?.refund_id || !reserva?.idempotency_key) {
    throw new Error(error?.message || "No se pudo reservar el importe del reembolso.");
  }

  await ejecutarReembolso(String(reserva.refund_id), orderId);
}

export async function reintentarReembolso(formData: FormData) {
  const refundId = String(formData.get("refund_id") || "");
  const orderId = String(formData.get("order_id") || "");

  if (
    !/^[0-9a-f-]{36}$/i.test(refundId) ||
    !/^[0-9a-f-]{36}$/i.test(orderId)
  ) {
    throw new Error("Solicitud inválida.");
  }

  await ejecutarReembolso(refundId, orderId);
}

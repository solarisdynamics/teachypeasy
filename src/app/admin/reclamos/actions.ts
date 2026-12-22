"use server";

import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin-client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const ESTADOS = ["open", "in_review", "resolved", "rejected"];
const REMITENTE = "TeachyPeasy <entregas@teachypeasy.com.ar>";

export async function actualizarReclamo(formData: FormData) {
  const session = await requireAdmin();
  const db: any = createAdminClient();

  const id = String(formData.get("claim_id") || "");
  const status = String(formData.get("status") || "");

  if (!/^[0-9a-f-]{36}$/i.test(id) || !ESTADOS.includes(status)) {
    redirect("/admin/reclamos?error=datos");
  }

  const { data: before, error: readError } = await db
    .from("claims").select("*").eq("id", id).maybeSingle();

  if (readError || !before) redirect("/admin/reclamos?error=no_encontrado");

  const closed = ["resolved", "rejected"].includes(status);
  const { data: after, error } = await db
    .from("claims")
    .update({
      status,
      closed_at: closed ? before.closed_at || new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    console.error("Error actualizando reclamo:", error.message);
    redirect("/admin/reclamos?error=actualizar");
  }

  const { error: auditError } = await db.from("audit_log").insert({
    actor_user_id: session.user.id,
    table_name: "claims",
    record_id: id,
    action: "update",
    before_data: before,
    after_data: after,
  });

  if (auditError) console.error("Error de auditoría del reclamo:", auditError.message);

  revalidatePath("/admin/reclamos");
}

export async function responderReclamo(formData: FormData) {
  const session = await requireAdmin();
  const db: any = createAdminClient();

  const id = String(formData.get("claim_id") || "");
  const body = String(formData.get("response") || "").trim();

  if (!/^[0-9a-f-]{36}$/i.test(id) || body.length < 1 || body.length > 5000) {
    redirect("/admin/reclamos?error=respuesta");
  }

  const { data: claim, error: claimError } = await db
    .from("claims")
    .select("id,order_id,customer_email,subject")
    .eq("id", id)
    .maybeSingle();

  if (claimError || !claim) redirect("/admin/reclamos?error=no_encontrado");

  const { data: before } = await db
    .from("claims").select("*").eq("id", id).single();

  const { error: saveError } = await db
    .from("claims")
    .update({ resolution: body, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (saveError) {
    console.error("Error guardando respuesta:", saveError.message);
    redirect("/admin/reclamos?error=respuesta");
  }

  const subject = `Respuesta a tu reclamo: ${claim.subject}`;

  const { data: message, error: insertError } = await db
    .from("claim_messages")
    .insert({
      claim_id: claim.id,
      order_id: claim.order_id,
      recipient: claim.customer_email,
      subject,
      body,
      status: "pending",
    })
    .select("*")
    .single();

  if (insertError || !message) {
    console.error("Error registrando respuesta:", insertError?.message);
    redirect("/admin/reclamos?error=correo");
  }

  let response: Response | null = null;
  let providerMessageId: string | null = null;
  let sendError: string | null = null;

  try {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) throw new Error("Falta configurar RESEND_API_KEY");

    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: REMITENTE,
        to: [claim.customer_email],
        subject,
        text: `Hola,\n\nRecibimos tu reclamo sobre "${claim.subject}".\n\n${body}\n\nSaludos,\nEquipo TeachyPeasy`,
      }),
    });

    const result = await response.json().catch(() => ({})) as { id?: string; message?: string };

    if (!response.ok) {
      throw new Error(
        typeof result.message === "string"
          ? result.message
          : `Resend respondió ${response.status}`
      );
    }

    providerMessageId =
      typeof result.id === "string" ? result.id : null;

    if (!providerMessageId) {
      throw new Error("Resend no devolvió el identificador del correo");
    }
  } catch (err) {
    sendError = err instanceof Error ? err.message : "Error desconocido";
  }

  const sent = !sendError && !!providerMessageId;

  const { error: updateError } = await db
    .from("claim_messages")
    .update({
      status: sent ? "sent" : "failed",
      provider_message_id: providerMessageId,
      error: sendError,
      sent_at: sent ? new Date().toISOString() : null,
    })
    .eq("id", message.id);

  if (updateError) {
    console.error("Error actualizando historial de correo:", updateError.message);
  }

  const { error: auditError } = await db.from("audit_log").insert({
    actor_user_id: session.user.id,
    table_name: "claim_messages",
    record_id: message.id,
    action: sent ? "email_sent" : "email_failed",
    before_data: null,
    after_data: {
      claim_id: claim.id,
      recipient: claim.customer_email,
      subject,
      status: sent ? "sent" : "failed",
      provider_message_id: providerMessageId,
      error: sendError,
    },
  });

  if (auditError) console.error("Error de auditoría del correo:", auditError.message);

  if (!sent) {
    console.error("No se pudo enviar respuesta al reclamo:", sendError);
    redirect("/admin/reclamos?error=correo");
  }

  revalidatePath("/admin/reclamos");
  redirect("/admin/reclamos?enviado=ok");
}

export async function agregarNota(formData: FormData) {
  const session = await requireAdmin();
  const db: any = createAdminClient();

  const orderId = String(formData.get("order_id") || "");
  const claimId = String(formData.get("claim_id") || "");
  const body = String(formData.get("body") || "").trim();

  if (!/^[0-9a-f-]{36}$/i.test(orderId) ||
      !/^[0-9a-f-]{36}$/i.test(claimId) ||
      body.length < 1 || body.length > 5000) {
    redirect("/admin/reclamos?error=nota");
  }

  const { data: claim } = await db
    .from("claims").select("id,order_id").eq("id", claimId).maybeSingle();

  if (!claim || claim.order_id !== orderId) {
    redirect("/admin/reclamos?error=no_encontrado");
  }

  const { data: note, error } = await db.from("order_notes").insert({
    order_id: orderId,
    admin_user_id: session.user.id,
    body,
  }).select("*").single();

  if (error) {
    console.error("Error agregando nota:", error.message);
    redirect("/admin/reclamos?error=nota");
  }

  const { error: auditError } = await db.from("audit_log").insert({
    actor_user_id: session.user.id,
    table_name: "order_notes",
    record_id: note.id,
    action: "insert",
    after_data: note,
  });

  if (auditError) console.error("Error de auditoría de nota:", auditError.message);

  revalidatePath("/admin/reclamos");
}

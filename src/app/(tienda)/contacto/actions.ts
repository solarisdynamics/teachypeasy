"use server";

import { createAdminClient } from "@/lib/supabase/admin-client";
import { redirect } from "next/navigation";
import { permitirIntentoPublico } from "@/lib/security/rate-limit";

const DESTINATARIO_ADMIN = "teachypeasy@gmail.com";
const REMITENTE = "TeachyPeasy <entregas@teachypeasy.com.ar>";

export async function enviarReclamo(formData: FormData) {
  const orderNumber = Number(String(formData.get("order_number") || "").trim());
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const subject = String(formData.get("subject") || "").trim();
  const message = String(formData.get("message") || "").trim();
  const website = String(formData.get("website") || "");

  const confirmar = () => redirect("/contacto?reclamo=recibido");
  const error = () => redirect("/contacto?reclamo=error");

  if (website) confirmar();
  if (!(await permitirIntentoPublico("reclamo", 3, 3600))) error();

  if (
    !Number.isSafeInteger(orderNumber) ||
    orderNumber <= 0 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    subject.length < 3 ||
    subject.length > 200 ||
    message.length < 1 ||
    message.length > 5000
  ) confirmar();

  let claimId: string | null = null;

  try {
    const db: any = createAdminClient();

    const { data: order, error: orderError } = await db
      .from("orders")
      .select("id,user_id")
      .eq("order_number", orderNumber)
      .eq("customer_email", email)
      .in("status", ["paid", "fulfilled"])
      .maybeSingle();

    if (orderError) throw orderError;

    if (order) {
      const { data: existing, error: existingError } = await db
        .from("claims")
        .select("id")
        .eq("order_id", order.id)
        .eq("customer_email", email)
        .in("status", ["open", "in_review"])
        .limit(1);

      if (existingError) throw existingError;

      if (!existing?.length) {
        const { data: claim, error: insertError } = await db
          .from("claims")
          .insert({
            order_id: order.id,
            user_id: order.user_id,
            customer_email: email,
            subject,
            message,
            status: "open",
          })
          .select("id")
          .single();

        if (insertError) throw insertError;
        claimId = claim.id;
      }
    }
  } catch (err) {
    console.error("Error procesando reclamo:", err);
    error();
  }

  if (!claimId) error();

  // La notificación administrativa no debe impedir el registro del reclamo.
  try {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) throw new Error("Falta RESEND_API_KEY");

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: REMITENTE,
        to: [DESTINATARIO_ADMIN],
        subject: `Nuevo reclamo recibido · Pedido #${orderNumber}`,
        text: [
          "Se recibió un nuevo reclamo en TeachyPeasy.",
          "",
          `Pedido: #${orderNumber}`,
          `Cliente: ${email}`,
          `Asunto: ${subject}`,
          "",
          "Mensaje del cliente:",
          message,
          "",
          "Administrar reclamos:",
          "https://teachypeasy.com.ar/admin/reclamos",
        ].join("\n"),
      }),
    });

    if (!response.ok) {
      throw new Error(`Resend respondió ${response.status}: ${await response.text()}`);
    }
  } catch (err) {
    console.error("No se pudo enviar la notificación del reclamo:", err);
  }

  confirmar();
}

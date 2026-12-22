"use server";

import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin-client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function reenviarEntrega(formData: FormData) {
  const session = await requireAdmin();
  const orderId = String(formData.get("order_id") || "");

  if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
    redirect("/admin/entregas?error=pedido");
  }

  const db: any = createAdminClient();

  const { data: order } = await db
    .from("orders")
    .select("id,status")
    .eq("id", orderId)
    .maybeSingle();

  if (!order || !["paid", "fulfilled"].includes(order.status)) {
    redirect("/admin/entregas?error=no_pagado");
  }

  const { data: job, error } = await db
    .from("delivery_jobs")
    .insert({
      order_id: order.id,
      reason: "admin_resend",
      requested_by: session.user.id,
      method: "link",
      status: "queued",
      attempts: 0,
      max_attempts: 8,
      next_attempt_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      redirect("/admin/entregas?error=activo");
    }
    console.error("Error creando reenvío:", error.message);
    redirect("/admin/entregas?error=interno");
  }

  const { error: auditError } = await db.from("order_events").insert({
    order_id: order.id,
    event_type: "entrega_reenvio_solicitado",
    actor: "admin",
    actor_user_id: session.user.id,
    data: { delivery_job_id: job.id },
  });

  if (auditError) {
    console.error("Error registrando auditoría del reenvío:", auditError.message);
  }

  revalidatePath("/admin/entregas");
  redirect("/admin/entregas?reenvio=ok");
}

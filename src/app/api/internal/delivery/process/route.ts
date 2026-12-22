import { createAdminClient } from "@/lib/supabase/admin-client";

export const dynamic = "force-dynamic";

const MAX_JOBS = 3;
const DIAS_VIGENCIA = 14;

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function hash(text: string) {
  const bytes = new TextEncoder().encode(text);
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}

function escapar(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]!);
}

export async function POST(request: Request) {
  const secret = process.env.DELIVERY_CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }

  const db: any = createAdminClient();
  const worker = crypto.randomUUID();

  const { data: jobs, error: claimError } = await db.rpc("claim_delivery_jobs", {
    p_worker: worker,
    p_limit: MAX_JOBS,
  });

  if (claimError) {
    console.error("No se pudieron reclamar entregas:", claimError.message);
    return Response.json({ error: "Error al reclamar entregas" }, { status: 500 });
  }

  let enviados = 0;
  let fallidos = 0;

  for (const job of (jobs ?? []) as any[]) {
    try {
      const { data: order, error: orderError } = await db
        .from("orders")
        .select("id,order_number,customer_email,customer_name,status")
        .eq("id", job.order_id)
        .single();

      if (orderError || !order || !["paid", "fulfilled"].includes(order.status)) {
        throw new Error("El pedido no existe o no está pagado");
      }

      const { data: items, error: itemsError } = await db
        .from("order_items")
        .select("id,product_name_snapshot")
        .eq("order_id", order.id);

      if (itemsError || !items?.length) throw new Error("El pedido no tiene productos");

      const { data: snapshots, error: filesError } = await db
        .from("order_item_files")
        .select("order_item_id,digital_file_id,product_version,original_filename_snapshot,mime_type_snapshot,size_bytes_snapshot,sha256_snapshot")
        .in("order_item_id", items.map((item: any) => item.id));

      if (filesError || !snapshots?.length) throw new Error("El pedido no tiene archivos adquiridos");

      const { data: files, error: digitalError } = await db
        .from("digital_files")
        .select("id,r2_key,mime_type,size_bytes,sha256")
        .in("id", snapshots.map((file: any) => file.digital_file_id));

      if (digitalError || !files?.length) throw new Error("No se encontraron los archivos originales");

      const digitalById = new Map(files.map((file: any) => [file.id, file]));
      const expires = new Date(Date.now() + DIAS_VIGENCIA * 86400000).toISOString();

      const links: any[] = [];
      const emailFiles: any[] = [];

      for (const snapshot of snapshots as any[]) {
        const digital: any = digitalById.get(snapshot.digital_file_id);
        if (!digital || digital.sha256 !== snapshot.sha256_snapshot) {
          throw new Error(`Archivo faltante o hash inconsistente: ${snapshot.original_filename_snapshot}`);
        }

        const raw = crypto.getRandomValues(new Uint8Array(32));
        const token = hex(raw);
        const tokenHash = await hash(token);

        links.push({
          order_id: order.id,
          token_hash: tokenHash,
          expires_at: expires,
          max_downloads: 5,
        });

        emailFiles.push({
          name: snapshot.original_filename_snapshot,
          version: snapshot.product_version,
          size: Number(snapshot.size_bytes_snapshot),
          url: `https://teachypeasy.com.ar/api/descargas/${token}?file=${encodeURIComponent(snapshot.digital_file_id)}`,
        });
      }

      const { error: linkError } = await db.from("download_links").insert(links);
      if (linkError) throw new Error(`No se pudieron crear los enlaces: ${linkError.message}`);

      const list = emailFiles.map((file: any) =>
        `<li style="margin:12px 0"><a href="${file.url}">${escapar(file.name)}</a> — versión ${file.version}</li>`
      ).join("");

      const html = `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#333">
          <h2>¡Tu compra está lista!</h2>
          <p>Hola ${escapar(order.customer_name || "¡gracias por tu compra!")},</p>
          <p>El pago del pedido <strong>#${order.order_number}</strong> fue confirmado.</p>
          <p>Estos son tus archivos originales:</p>
          <ul>${list}</ul>
          <p>Los enlaces vencen en ${DIAS_VIGENCIA} días y permiten hasta 5 descargas cada uno.</p>
          <p>¡Gracias por comprar en TeachyPeasy!</p>
        </div>`;

      const resendKey = process.env.RESEND_API_KEY;
      if (!resendKey) throw new Error("Falta RESEND_API_KEY");

      const mailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "TeachyPeasy <entregas@teachypeasy.com.ar>",
          to: [order.customer_email],
          subject: `Tus archivos del pedido #${order.order_number}`,
          html,
        }),
      });

      const mailResult: any = await mailResponse.json().catch(() => ({}));
      if (!mailResponse.ok || !mailResult.id) {
        throw new Error(`Resend ${mailResponse.status}: ${JSON.stringify(mailResult).slice(0, 1000)}`);
      }

      const totalBytes = snapshots.reduce(
        (sum: number, file: any) => sum + Number(file.size_bytes_snapshot), 0,
      );

      const { error: emailError } = await db.from("delivery_emails").insert({
        delivery_job_id: job.id,
        recipient: order.customer_email,
        provider: "resend",
        provider_message_id: mailResult.id,
        status: "accepted",
        attachments_count: 0,
        total_bytes: totalBytes,
        files_snapshot: snapshots.map((file: any) => ({
          filename: file.original_filename_snapshot,
          version: file.product_version,
          size_bytes: Number(file.size_bytes_snapshot),
          sha256: file.sha256_snapshot,
        })),
      });

      if (emailError) throw new Error(`Correo enviado pero no registrado: ${emailError.message}`);

      await db.from("delivery_email_events").insert({
        delivery_email_id: (await db.from("delivery_emails").select("id").eq("provider_message_id", mailResult.id).single()).data.id,
        event_type: "accepted",
        provider_event_id: mailResult.id,
        raw: mailResult,
      });

      const { error: finishError } = await db.from("delivery_jobs").update({
        status: "sent",
        completed_at: new Date().toISOString(),
        locked_by: null,
        locked_until: null,
        last_error: null,
        updated_at: new Date().toISOString(),
      }).eq("id", job.id);

      if (finishError) throw new Error(`No se pudo cerrar la tarea: ${finishError.message}`);

      await db.from("order_events").insert({
        order_id: order.id,
        event_type: "entrega_email_aceptado",
        actor: "system",
        data: { delivery_job_id: job.id, resend_message_id: mailResult.id },
      });

      enviados++;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error desconocido";
      const agotado = Number(job.attempts) >= Number(job.max_attempts);

      await db.from("delivery_jobs").update({
        status: agotado ? "failed" : "queued",
        next_attempt_at: new Date(Date.now() + Math.min(60, 2 ** Number(job.attempts)) * 60000).toISOString(),
        locked_by: null,
        locked_until: null,
        last_error: message.slice(0, 2000),
        updated_at: new Date().toISOString(),
      }).eq("id", job.id);

      console.error(`Entrega ${job.id} fallida:`, message);
      fallidos++;
    }
  }

  return Response.json({ ok: true, reclamados: jobs?.length ?? 0, enviados, fallidos });
}

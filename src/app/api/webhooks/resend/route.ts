import { createAdminClient } from "@/lib/supabase/admin-client";

export const dynamic = "force-dynamic";

const TOLERANCIA_SEGUNDOS = 300;

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function comparar(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function verificarFirma(
  secret: string,
  id: string,
  timestamp: string,
  body: string,
  signatures: string,
) {
  const segundos = Number(timestamp);
  if (!Number.isFinite(segundos)) return false;
  if (Math.abs(Date.now() / 1000 - segundos) > TOLERANCIA_SEGUNDOS) {
    return false;
  }

  const encodedSecret = secret.replace(/^whsec_/, "");
  let keyBytes: Uint8Array;

  try {
    keyBytes = decodeBase64(encodedSecret);
  } catch {
    return false;
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new Uint8Array(keyBytes).buffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signedContent = `${id}.${timestamp}.${body}`;
  const expected = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(signedContent),
    ),
  );

  return signatures.split(" ").some((part) => {
    const [version, signature] = part.split(",");
    if (version !== "v1" || !signature) return false;

    try {
      return comparar(expected, decodeBase64(signature));
    } catch {
      return false;
    }
  });
}

const ESTADOS: Record<string, "delivered" | "opened" | "bounced" | "complained" | "failed"> = {
  "email.delivered": "delivered",
  "email.opened": "opened",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.failed": "failed",
};

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    console.error("Falta RESEND_WEBHOOK_SECRET");
    return Response.json({ error: "Configuración incompleta" }, { status: 500 });
  }

  const id = request.headers.get("svix-id");
  const timestamp = request.headers.get("svix-timestamp");
  const signature = request.headers.get("svix-signature");

  if (!id || !timestamp || !signature) {
    return Response.json({ error: "Faltan cabeceras de firma" }, { status: 401 });
  }

  const body = await request.text();

  const valid = await verificarFirma(secret, id, timestamp, body, signature);
  if (!valid) {
    return Response.json({ error: "Firma inválida" }, { status: 401 });
  }

  let payload: any;
  try {
    payload = JSON.parse(body);
  } catch {
    return Response.json({ error: "JSON inválido" }, { status: 400 });
  }

  const estado = ESTADOS[payload.type];
  if (!estado) {
    return Response.json({ ok: true, ignored: true });
  }

  const messageId = payload.data?.email_id;
  if (!messageId) {
    return Response.json({ error: "Falta email_id" }, { status: 400 });
  }

  const db: any = createAdminClient();

  const { data: email, error: lookupError } = await db
    .from("delivery_emails")
    .select("id,status,delivery_job_id")
    .eq("provider_message_id", messageId)
    .maybeSingle();

  if (lookupError) {
    console.error("Error buscando correo:", lookupError.message);
    return Response.json({ error: "Error interno" }, { status: 500 });
  }

  if (!email) {
    // Resend reintentará el webhook si el correo aún no fue registrado.
    return Response.json({ error: "Correo todavía no registrado" }, { status: 500 });
  }

  const occurred = payload.data?.created_at
    ? new Date(payload.data.created_at)
    : new Date();

  const occurredAt = Number.isNaN(occurred.getTime())
    ? new Date().toISOString()
    : occurred.toISOString();

  const { error: eventError } = await db.from("delivery_email_events").insert({
    delivery_email_id: email.id,
    event_type: estado,
    provider_event_id: id,
    occurred_at: occurredAt,
    raw: payload,
  });

  if (eventError) {
    if (eventError.code === "23505") {
      return Response.json({ ok: true, duplicate: true });
    }

    console.error("Error registrando evento Resend:", eventError.message);
    return Response.json({ error: "No se pudo registrar el evento" }, { status: 500 });
  }

  // Un evento atrasado no puede hacer retroceder el estado del correo.
  const prioridad: Record<string, number> = {
    pending: 0,
    accepted: 1,
    delivered: 2,
    opened: 3,
    failed: 4,
    bounced: 5,
    complained: 6,
  };

  const terminales = ["bounced", "complained", "failed"];
  const actual = email.status;

  const debeActualizar =
    !terminales.includes(actual) &&
    (
      terminales.includes(estado) ||
      (prioridad[estado] ?? 0) > (prioridad[actual] ?? 0)
    );

  if (debeActualizar) {
    const { error: updateError } = await db
      .from("delivery_emails")
      .update({ status: estado })
      .eq("id", email.id);

    if (updateError) {
      console.error("Error actualizando estado del correo:", updateError.message);
      return Response.json({ error: "No se pudo actualizar el correo" }, { status: 500 });
    }
  }

  await db.from("order_events").insert({
    order_id: (
      await db.from("delivery_jobs")
        .select("order_id")
        .eq("id", email.delivery_job_id)
        .single()
    ).data?.order_id,
    event_type: `correo_${estado}`,
    actor: "system",
    data: {
      resend_message_id: messageId,
      resend_event_id: id,
    },
  });

  return Response.json({ ok: true, status: estado });
}

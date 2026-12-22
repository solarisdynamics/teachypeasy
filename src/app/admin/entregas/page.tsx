import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin-client";
import { reenviarEntrega } from "./actions";

export const dynamic = "force-dynamic";

function fecha(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

const estadoCorreo: Record<string, string> = {
  pending: "Pendiente",
  accepted: "Aceptado por Resend",
  delivered: "Entregado",
  opened: "Abierto",
  bounced: "Rebotado",
  complained: "Marcado como spam",
  failed: "Fallido",
};

const estadoEntrega: Record<string, string> = {
  queued: "En cola",
  processing: "Procesando",
  sent: "Enviado",
  failed: "Fallido",
  cancelled: "Cancelado",
};

export default async function EntregasPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; reenvio?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const db: any = createAdminClient();

  const { data: jobs, error } = await db
    .from("delivery_jobs")
    .select("id,order_id,reason,status,attempts,last_error,created_at,completed_at")
    .order("created_at", { ascending: false })
    .limit(100);

  const orderIds = [...new Set((jobs || []).map((j: any) => j.order_id))];

  const [{ data: orders }, { data: emails }, { data: downloads }] =
    orderIds.length
      ? await Promise.all([
          db.from("orders")
            .select("id,order_number,customer_email,status,total_cents,currency")
            .in("id", orderIds),
          db.from("delivery_emails")
            .select("id,delivery_job_id,recipient,status,provider_message_id,created_at")
            .in("delivery_job_id", (jobs || []).map((j: any) => j.id))
            .order("created_at", { ascending: false }),
          db.from("download_events")
            .select("id,order_id,digital_file_id,occurred_at")
            .in("order_id", orderIds)
            .order("occurred_at", { ascending: false }),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

  const orderMap = new Map((orders || []).map((o: any) => [o.id, o]));
  const emailMap = new Map<string, any[]>();
  for (const email of emails || []) {
    const list = emailMap.get(email.delivery_job_id) || [];
    list.push(email);
    emailMap.set(email.delivery_job_id, list);
  }

  const downloadMap = new Map<string, any[]>();
  for (const item of downloads || []) {
    const list = downloadMap.get(item.order_id) || [];
    list.push(item);
    downloadMap.set(item.order_id, list);
  }

  // Las descargas pertenecen al pedido: mostrarlas solo en su entrega más reciente.
  const ultimaEntregaPorPedido = new Map<string, string>();
  for (const job of jobs || []) {
    if (!ultimaEntregaPorPedido.has(job.order_id)) {
      ultimaEntregaPorPedido.set(job.order_id, job.id);
    }
  }

  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/productos" className="text-sm underline">← Administración</Link>
          <h1 className="mt-2 text-2xl font-semibold text-[var(--color-oliva)]">
            Entregas y descargas
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Últimos 100 trabajos de entrega, estados de correo e historial de descargas.
          </p>
        </div>
      </div>

      {params.reenvio === "ok" && (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
          Reenvío agregado a la cola. Se procesará automáticamente.
        </p>
      )}
      {params.error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {params.error === "activo"
            ? "Ese pedido ya tiene una entrega pendiente o en proceso."
            : params.error === "no_pagado"
              ? "Solo se pueden reenviar pedidos pagados."
              : "No se pudo crear el reenvío. Revisá el pedido e intentá nuevamente."}
        </p>
      )}
      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          No se pudieron cargar las entregas.
        </p>
      )}

      <section className="space-y-4">
        {!jobs?.length && !error && (
          <p className="rounded-xl border border-black/10 bg-white p-5">
            Todavía no hay trabajos de entrega.
          </p>
        )}

        {(jobs || []).map((job: any) => {
          const order: any = orderMap.get(job.order_id);
          const jobEmails = emailMap.get(job.id) || [];
          const jobDownloads = ultimaEntregaPorPedido.get(job.order_id) === job.id
            ? downloadMap.get(job.order_id) || []
            : null;

          return (
            <article key={job.id} className="space-y-3 rounded-xl border border-black/10 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">
                    Pedido #{order?.order_number ?? "—"} · {order?.customer_email ?? "Sin correo"}
                  </h2>
                  <p className="text-sm text-gray-600">
                    Entrega: {estadoEntrega[job.status] || job.status} ·
                    {" "}{job.reason === "admin_resend" ? "Reenvío manual" : "Entrega inicial"}
                  </p>
                  <p className="text-xs text-gray-500">
                    Creada: {fecha(job.created_at)} · Intentos: {job.attempts}
                  </p>
                </div>

                <form action={reenviarEntrega}>
                  <input type="hidden" name="order_id" value={job.order_id} />
                  <button
                    type="submit"
                    disabled={!["paid", "fulfilled"].includes(order?.status)}
                    className="rounded-lg border border-[var(--color-oliva)] px-3 py-2 text-sm font-medium text-[var(--color-oliva)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Reenviar enlace
                  </button>
                </form>
              </div>

              {job.last_error && (
                <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">
                  Error: {job.last_error}
                </p>
              )}

              <div className="border-t border-black/5 pt-3">
                <h3 className="mb-2 text-sm font-semibold">Correos</h3>
                {jobEmails.length ? jobEmails.map((email: any) => (
                  <div key={email.id} className="mb-2 text-sm">
                    <p>
                      {email.recipient} · <strong>{estadoCorreo[email.status] || email.status}</strong>
                    </p>
                    <p className="text-xs text-gray-500">
                      {fecha(email.created_at)} · ID: {email.provider_message_id || "—"}
                    </p>
                  </div>
                )) : <p className="text-sm text-gray-500">Todavía no hay correos registrados.</p>}
              </div>

              {jobDownloads !== null && (
                <div className="border-t border-black/5 pt-3">
                  <h3 className="mb-2 text-sm font-semibold">
                    Descargas del pedido ({jobDownloads.length})
                  </h3>
                  {jobDownloads.length ? (
                    <ul className="space-y-1 text-sm text-gray-600">
                      {jobDownloads.map((download: any) => (
                        <li key={download.id}>
                          Archivo {download.digital_file_id.slice(0, 8)}… · {fecha(download.occurred_at)}
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-sm text-gray-500">Todavía no hay descargas registradas.</p>}
                </div>
              )}
            </article>
          );
        })}
      </section>
    </main>
  );
}

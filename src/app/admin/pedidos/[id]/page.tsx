import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin-client";
import { agregarNotaPedido, solicitarReembolso, reintentarReembolso } from "../actions";

export const dynamic = "force-dynamic";

function fecha(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

function dinero(centavos: number) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
  }).format(Number(centavos || 0) / 100);
}

function tamano(bytes: number) {
  if (!bytes) return "—";
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(2)} MB`
    : `${(bytes / 1024).toFixed(1)} KB`;
}

const estados: Record<string, string> = {
  pending_payment: "Pendiente de pago",
  paid: "Pagado",
  fulfilled: "Entregado",
  payment_failed: "Pago rechazado",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
  partially_refunded: "Reembolso parcial",
  disputed: "Contracargo",
  pending: "Pendiente",
  in_process: "En proceso",
  approved: "Aprobado",
  rejected: "Rechazado",
  queued: "En cola",
  processing: "Procesando",
  sent: "Enviado",
  failed: "Fallido",
  delivered: "Entregado",
  opened: "Abierto",
  bounced: "Rebotado",
  complained: "Marcado como spam",
  resolved: "Resuelto",
  in_review: "En revisión",
};

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-black/10 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-[var(--color-oliva)]">{titulo}</h2>
      {children}
    </section>
  );
}

function Vacio({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-gray-500">{children}</p>;
}

export default async function PedidoDetalle({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();

  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }

  const db: any = createAdminClient();

  const { data: pedido, error } = await db
    .from("orders")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error || !pedido) notFound();

  const [
    itemsR,
    pagosR,
    entregasR,
    reclamosR,
    notasR,
    eventosR,
    descargasR,
    archivosPedidoR,
  ] = await Promise.all([
    db.from("order_items")
      .select("*")
      .eq("order_id", id),
    db.from("payments")
      .select("*")
      .eq("order_id", id)
      .order("created_at", { ascending: false }),
    db.from("delivery_jobs")
      .select("*")
      .eq("order_id", id)
      .order("created_at", { ascending: false }),
    db.from("claims")
      .select("*")
      .eq("order_id", id)
      .order("opened_at", { ascending: false }),
    db.from("order_notes")
      .select("*")
      .eq("order_id", id)
      .order("created_at", { ascending: false }),
    db.from("order_events")
      .select("*")
      .eq("order_id", id)
      .order("occurred_at", { ascending: false }),
    db.from("download_events")
      .select("*")
      .eq("order_id", id)
      .order("occurred_at", { ascending: false }),
    db.from("order_item_files")
      .select("*")
      .in(
        "order_item_id",
        (await db.from("order_items").select("id").eq("order_id", id)).data?.map((x: any) => x.id) || ["00000000-0000-0000-0000-000000000000"]
      ),
  ]);

  const items = itemsR.data || [];
  const pagos = pagosR.data || [];
  const entregas = entregasR.data || [];
  const reclamos = reclamosR.data || [];
  const notas = notasR.data || [];
  const eventos = eventosR.data || [];
  const descargas = descargasR.data || [];
  const archivos = archivosPedidoR.data || [];

  const paymentIds = pagos.map((p: any) => p.id);
  const jobIds = entregas.map((j: any) => j.id);
  const emailIds: string[] = [];

  const [reembolsosR, correosR] = await Promise.all([
    paymentIds.length
      ? db.from("refunds").select("*").in("payment_id", paymentIds).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    jobIds.length
      ? db.from("delivery_emails").select("*").in("delivery_job_id", jobIds).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const reembolsos = reembolsosR.data || [];
  const correos = correosR.data || [];
  emailIds.push(...correos.map((e: any) => e.id));

  const [eventosCorreoR, archivosDigitalesR] = await Promise.all([
    emailIds.length
      ? db.from("delivery_email_events").select("*").in("delivery_email_id", emailIds).order("occurred_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    descargas.length
      ? db.from("digital_files").select("id,original_filename").in("id", [...new Set(descargas.map((d: any) => d.digital_file_id))])
      : Promise.resolve({ data: [] }),
  ]);

  const eventosCorreo = eventosCorreoR.data || [];
  const archivosDigitales = archivosDigitalesR.data || [];
  const nombresArchivos = new Map<string, string>(archivosDigitales.map((f: any) => [String(f.id), String(f.original_filename)]));
  const itemsMap = new Map(items.map((item: any) => [item.id, item]));
  const pagosMap = new Map(pagos.map((p: any) => [p.id, p]));
  const jobsMap = new Map(entregas.map((j: any) => [j.id, j]));

  return (
    <main className="space-y-6">
      <div>
        <Link href="/admin/pedidos" className="text-sm underline">← Volver a pedidos</Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-[var(--color-oliva)]">
              Pedido #{pedido.order_number}
            </h1>
            <p className="text-sm text-gray-600">{pedido.customer_email}</p>
            <p className="text-xs text-gray-500">Creado: {fecha(pedido.created_at)}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-semibold">{dinero(pedido.total_cents)}</p>
            <p className="text-sm">{estados[pedido.status] || pedido.status}</p>
          </div>
        </div>
      </div>

      <Seccion titulo="Datos de la compra">
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <p><b>Cliente:</b> {pedido.customer_name || "Sin nombre"}</p>
          <p><b>Correo:</b> {pedido.customer_email}</p>
          <p><b>Estado:</b> {estados[pedido.status] || pedido.status}</p>
          <p><b>Moneda:</b> {pedido.currency}</p>
          <p><b>Subtotal:</b> {dinero(pedido.subtotal_cents)}</p>
          <p><b>Descuento:</b> {dinero(pedido.discount_cents)}</p>
          <p><b>Total:</b> {dinero(pedido.total_cents)}</p>
          <p><b>Fecha de pago:</b> {fecha(pedido.paid_at)}</p>
          <p><b>ID de orden MP:</b> {pedido.mp_order_id || "—"}</p>
          <p><b>Estado de orden MP:</b> {pedido.mp_order_status || "—"}</p>
        </div>
      </Seccion>

      <Seccion titulo="Productos adquiridos">
        {items.length ? items.map((item: any) => {
          const archivosItem = archivos.filter((f: any) => f.order_item_id === item.id);
          return (
            <div key={item.id} className="border-b border-gray-100 pb-3 last:border-0">
              <p className="font-medium">{item.quantity} × {item.product_name_snapshot}</p>
              <p className="text-sm text-gray-600">
                Unitario: {dinero(item.unit_price_cents_snapshot)} · Total: {dinero(item.line_total_cents)}
              </p>
              {archivosItem.map((archivo: any) => (
                <p key={archivo.id} className="mt-1 text-xs text-gray-500">
                  Archivo: {archivo.original_filename_snapshot} · Versión {archivo.product_version} · {tamano(archivo.size_bytes_snapshot)}
                </p>
              ))}
            </div>
          );
        }) : <Vacio>No hay productos registrados.</Vacio>}
      </Seccion>

      <Seccion titulo="Pagos de Mercado Pago">
        <div id="pagos" />
        {pagos.length ? pagos.map((p: any) => (
          <div key={p.id} className="border-b border-gray-100 pb-3 last:border-0">
            <p className="font-medium">{estados[p.status] || p.status} · {dinero(p.amount_cents)}</p>
            <p className="text-sm text-gray-600">ID de pago: {p.provider_payment_id || "—"}</p>
            <p className="text-sm text-gray-600">Medio: {p.payment_method_type || "—"} · Detalle: {p.status_detail || "—"}</p>
            <p className="text-xs text-gray-500">Creado: {fecha(p.created_at)} · Aprobado: {fecha(p.approved_at)}</p>
            {reembolsos.filter((r: any) => r.payment_id === p.id).map((r: any) => (
              <div key={r.id} className="mt-2 rounded-lg bg-amber-50 p-3 text-sm">
                <p>
                  {r.kind === "refund" ? "Reembolso" : "Contracargo"}: {dinero(r.amount_cents)} · {estados[r.status] || r.status}
                  {r.reason ? ` · ${r.reason}` : ""}
                </p>
                {r.status === "pending" && r.kind === "refund" && (
                  <form action={reintentarReembolso} className="mt-2">
                    <input type="hidden" name="refund_id" value={r.id} />
                    <input type="hidden" name="order_id" value={pedido.id} />
                    <button className="rounded-lg border border-amber-700 px-3 py-1.5 font-medium text-amber-900 hover:bg-amber-100">
                      Reintentar solicitud pendiente
                    </button>
                  </form>
                )}
                {r.request_error && <p className="mt-1 text-red-700">{r.request_error}</p>}
              </div>
            ))}
            {p.status === "approved" && pedido.mp_order_id && (
              <form action={solicitarReembolso} className="mt-4 space-y-3 rounded-lg border border-gray-200 p-3">
                <input type="hidden" name="order_id" value={pedido.id} />
                <input type="hidden" name="payment_id" value={p.id} />
                <p className="font-medium">Solicitar reembolso</p>
                <label className="block text-sm">
                  Importe en pesos (máximo {dinero(p.amount_cents)})
                  <input
                    name="amount"
                    type="number"
                    min="0.01"
                    max={(Number(p.amount_cents) / 100).toFixed(2)}
                    step="0.01"
                    required
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                    placeholder="Ej.: 2500.00"
                  />
                </label>
                <label className="block text-sm">
                  Motivo
                  <textarea
                    name="reason"
                    minLength={3}
                    maxLength={500}
                    required
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                    rows={2}
                    placeholder="Explicá el motivo del reembolso"
                  />
                </label>
                <button className="rounded-lg bg-[var(--color-oliva)] px-4 py-2 font-medium text-white hover:opacity-90">
                  Solicitar reembolso
                </button>
                <p className="text-xs text-gray-500">
                  La solicitud se registra y se envía a Mercado Pago. Verificá el importe antes de confirmar.
                </p>
              </form>
            )}
          </div>
        )) : <Vacio>No hay pagos registrados.</Vacio>}
      </Seccion>

      <Seccion titulo="Entregas y correos">
        {entregas.length ? entregas.map((job: any) => (
          <div key={job.id} className="space-y-2 border-b border-gray-100 pb-3 last:border-0">
            <p className="font-medium">
              Entrega: {estados[job.status] || job.status} · {job.reason === "admin_resend" ? "Reenvío administrativo" : "Entrega inicial"}
            </p>
            <p className="text-sm text-gray-600">
              Intentos: {job.attempts}/{job.max_attempts} · Método: {job.method || "—"}
            </p>
            <p className="text-xs text-gray-500">Creada: {fecha(job.created_at)} · Completada: {fecha(job.completed_at)}</p>
            {job.last_error && <p className="text-sm text-red-700">Error: {job.last_error}</p>}
            {correos.filter((e: any) => e.delivery_job_id === job.id).map((email: any) => (
              <div key={email.id} className="ml-3 rounded-lg bg-gray-50 p-3">
                <p className="text-sm font-medium">{email.recipient}</p>
                <p className="text-sm">Correo: {estados[email.status] || email.status}</p>
                <p className="break-all text-xs text-gray-500">ID Resend: {email.provider_message_id || "—"}</p>
                {eventosCorreo.filter((ev: any) => ev.delivery_email_id === email.id).map((ev: any) => (
                  <p key={ev.id} className="text-xs text-gray-500">
                    {estados[ev.event_type] || ev.event_type} · {fecha(ev.occurred_at)}
                  </p>
                ))}
              </div>
            ))}
          </div>
        )) : <Vacio>No hay entregas registradas.</Vacio>}
      </Seccion>

      <Seccion titulo="Historial de descargas">
        {descargas.length ? descargas.map((d: any) => (
          <div key={d.id} className="border-b border-gray-100 pb-2 last:border-0">
            <p className="text-sm font-medium">{nombresArchivos.get(d.digital_file_id) || "Archivo"}</p>
            <p className="text-xs text-gray-500">Fecha: {fecha(d.occurred_at)}</p>
            <p className="break-all text-xs text-gray-500">User-Agent: {d.user_agent || "No disponible"}</p>
          </div>
        )) : <Vacio>No hay descargas registradas.</Vacio>}
      </Seccion>

      <Seccion titulo="Reclamos">
        {reclamos.length ? reclamos.map((r: any) => (
          <div key={r.id} className="border-b border-gray-100 pb-3 last:border-0">
            <p className="font-medium">{r.subject} · {estados[r.status] || r.status}</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{r.message}</p>
            {r.resolution && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-green-50 p-2 text-sm">Respuesta: {r.resolution}</p>}
            <p className="mt-1 text-xs text-gray-500">Abierto: {fecha(r.opened_at)} · Cerrado: {fecha(r.closed_at)}</p>
            <Link href={`/admin/reclamos#reclamo-${r.id}`} className="mt-2 inline-block text-sm underline">Abrir este reclamo →</Link>
          </div>
        )) : <Vacio>No hay reclamos registrados.</Vacio>}
      </Seccion>

      <div id="notas-internas">
        <Seccion titulo="Notas internas">
          {notas.length ? notas.map((nota: any) => (
            <div key={nota.id} className="border-b border-gray-100 pb-2 last:border-0">
              <p className="whitespace-pre-wrap text-sm">{nota.body}</p>
              <p className="text-xs text-gray-500">{fecha(nota.created_at)}</p>
            </div>
          )) : <Vacio>Todavía no hay notas internas.</Vacio>}

          <form action={agregarNotaPedido} className="space-y-2 border-t border-black/5 pt-3">
            <input type="hidden" name="order_id" value={id} />
            <label className="block text-sm font-medium">
              Nueva nota interna
              <textarea
                name="body"
                required
                minLength={1}
                maxLength={5000}
                rows={3}
                className="mt-1 block w-full rounded-lg border border-gray-300 p-2"
                placeholder="Escribí una nota privada para administración..."
              />
            </label>
            <button className="rounded-lg bg-[var(--color-oliva)] px-4 py-2 text-sm font-medium text-white">
              Guardar nota
            </button>
          </form>
        </Seccion>
      </div>

      <Seccion titulo="Historial de actividad">
        {eventos.length ? eventos.map((evento: any) => {
          const nombresEventos: Record<string, string> = {
            pedido_creado: "Pedido creado",
            orden_mp_creada: "Orden de Mercado Pago creada",
            orden_mp_estado: "Estado de Mercado Pago actualizado",
            pago_approved: "Pago aprobado",
            entrega_encolada: "Entrega programada",
            entrega_email_aceptado: "Correo de entrega aceptado",
            correo_delivered: "Correo entregado",
            correo_opened: "Correo abierto",
            correo_bounced: "Correo rechazado",
            correo_complained: "Correo marcado como spam",
          };

          const nombresCampos: Record<string, string> = {
            payment_id: "ID de pago",
            mp_order_id: "ID de orden de Mercado Pago",
            estado_pedido: "Estado del pedido",
            estado_pago_anterior: "Estado de pago anterior",
            estado_orden: "Estado de la orden",
            delivery_job_id: "ID de entrega",
            resend_message_id: "ID del correo",
            resend_event_id: "ID del evento de correo",
            lineas: "Cantidad de productos",
            total_cents: "Total en centavos",
          };

          const estados: Record<string, string> = {
            paid: "Pagado",
            pending_payment: "Pendiente de pago",
            processed: "Procesado",
            approved: "Aprobado",
            rejected: "Rechazado",
            null: "Sin estado previo",
          };

          const actor = {
            system: "Sistema",
            webhook: "Mercado Pago",
            customer: "Cliente",
          }[evento.actor as "system" | "webhook" | "customer"] || evento.actor;

          return (
            <div key={evento.id} className="border-b border-gray-100 pb-3 last:border-0">
              <p className="text-sm font-medium">
                {nombresEventos[evento.event_type] || evento.event_type.replaceAll("_", " ")}
              </p>
              <p className="text-xs text-gray-500">
                {fecha(evento.occurred_at)} · {actor}
              </p>
              {evento.data && Object.entries(evento.data).length > 0 && (
                <div className="mt-2 space-y-1">
                  {Object.entries(evento.data).map(([clave, valor]) => (
                    <p key={clave} className="text-xs text-gray-600 break-all">
                      <span className="font-medium text-gray-700">
                        {nombresCampos[clave] || clave.replaceAll("_", " ")}:
                      </span>{" "}
                      {valor === null
                        ? "Sin datos previos"
                        : typeof valor === "boolean"
                          ? valor ? "Sí" : "No"
                          : estados[String(valor)] || String(valor)}
                    </p>
                  ))}
                </div>
              )}
            </div>
          );
        }) : <Vacio>No hay eventos registrados.</Vacio>}
      </Seccion>
    </main>
  );
}

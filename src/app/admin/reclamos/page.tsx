import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin-client";
import { actualizarReclamo, agregarNota, responderReclamo } from "./actions";

export const dynamic = "force-dynamic";

const estados: Record<string, string> = {
  open: "Abierto",
  in_review: "En revisión",
  resolved: "Resuelto",
  rejected: "Rechazado",
};

function fecha(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

export default async function ReclamosPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; enviado?: string }>;
}) {
  await requireAdmin();
  const db: any = createAdminClient();
  const params = await searchParams;

  const { data: claims, error } = await db
    .from("claims")
    .select("*")
    .order("opened_at", { ascending: false })
    .limit(200);

  const orderIds = [...new Set((claims || []).map((c: any) => c.order_id))];

  const [{ data: orders }, { data: notes }] = await Promise.all([
    orderIds.length
      ? db.from("orders").select("id,order_number,customer_email,status,total_cents,currency").in("id", orderIds)
      : Promise.resolve({ data: [] }),
    orderIds.length
      ? db.from("order_notes").select("*").in("order_id", orderIds).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const { data: messages } = claims?.length
    ? await db.from("claim_messages")
        .select("*")
        .in("claim_id", claims.map((c: any) => c.id))
        .order("created_at", { ascending: false })
    : { data: [] };

  const messagesMap = new Map<string, any[]>();
  for (const message of messages || []) {
    const list = messagesMap.get(message.claim_id) || [];
    list.push(message);
    messagesMap.set(message.claim_id, list);
  }

  const orderMap = new Map((orders || []).map((o: any) => [o.id, o]));
  const notesMap = new Map<string, any[]>();
  for (const note of notes || []) {
    const list = notesMap.get(note.order_id) || [];
    list.push(note);
    notesMap.set(note.order_id, list);
  }

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Reclamos y soporte</h1>
        <p className="text-sm text-gray-600">
          Reclamos de compradores, resoluciones y notas internas.
        </p>
      </div>

      {params.enviado === "ok" && (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
          La respuesta se envió correctamente al correo del comprador.
        </p>
      )}

      {params.error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          No se pudo completar la operación. Revisá los datos e intentá nuevamente.
        </p>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          No se pudieron cargar los reclamos.
        </p>
      )}

      {!claims?.length && !error && (
        <p className="rounded-xl border border-black/10 bg-white p-5">
          Todavía no hay reclamos registrados.
        </p>
      )}

      {(claims || []).map((claim: any) => {
        const order: any = orderMap.get(claim.order_id);
        const orderNotes = notesMap.get(claim.order_id) || [];
        const claimMessages = messagesMap.get(claim.id) || [];

        return (
          <article id={`reclamo-${claim.id}`} key={claim.id} className="space-y-4 rounded-xl border border-black/10 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold">{claim.subject}</h2>
                <p className="text-sm text-gray-600">
                  Pedido #{order?.order_number ?? "—"} · {claim.customer_email}
                </p>
                <p className="text-xs text-gray-500">
                  Recibido: {fecha(claim.opened_at)} · Estado: {estados[claim.status] || claim.status}
                </p>
              </div>
              <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">
                {estados[claim.status] || claim.status}
              </span>
            </div>

            <div className="rounded-lg bg-gray-50 p-3 text-sm whitespace-pre-wrap">
              {claim.message}
            </div>

            <p className="text-xs text-gray-500">
              Pedido: {order?.status || "—"} · Total: {order
                ? new Intl.NumberFormat("es-AR", { style: "currency", currency: order.currency || "ARS" }).format((order.total_cents || 0) / 100)
                : "—"}
            </p>

            <form action={actualizarReclamo} className="space-y-3 border-t border-black/5 pt-4">
              <input type="hidden" name="claim_id" value={claim.id} />
              <label className="block text-sm font-medium">
                Estado
                <select name="status" defaultValue={claim.status}
                  className="mt-1 block w-full rounded-lg border border-gray-300 bg-white p-2">
                  <option value="open">Abierto</option>
                  <option value="in_review">En revisión</option>
                  <option value="resolved">Resuelto</option>
                  <option value="rejected">Rechazado</option>
                </select>
              </label>
              <button className="rounded-lg bg-[var(--color-oliva)] px-4 py-2 text-sm font-medium text-white">
                Guardar estado
              </button>
            </form>

            <form action={responderReclamo} className="space-y-3">
              <input type="hidden" name="claim_id" value={claim.id} />
              <label className="block text-sm font-medium">
                Respuesta para el comprador
                <textarea name="response" defaultValue={claim.resolution || ""}
                  required minLength={1} maxLength={5000} rows={4}
                  className="mt-1 block w-full rounded-lg border border-gray-300 p-2"
                  placeholder="Escribí la respuesta que recibirá el comprador por correo..." />
              </label>
              <button className="rounded-lg bg-[var(--color-oliva)] px-4 py-2 text-sm font-medium text-white">
                Guardar y enviar respuesta por correo
              </button>
            </form>

            <div className="space-y-2 border-t border-black/5 pt-4">
              <h3 className="font-semibold">Historial de respuestas por correo</h3>
              {claimMessages.length ? claimMessages.map((message: any) => (
                <div key={message.id} className="rounded-lg bg-gray-50 p-3 text-sm">
                  <p className="font-medium">{message.subject}</p>
                  <p className="whitespace-pre-wrap">{message.body}</p>
                  <p className="mt-2 text-xs text-gray-500">
                    {fecha(message.created_at)} · {message.recipient} · {
                      message.status === "sent" ? "Enviado" :
                      message.status === "pending" ? "Pendiente" : "Fallido"
                    }
                  </p>
                  {message.error && (
                    <p className="mt-1 text-xs text-red-700">{message.error}</p>
                  )}
                </div>
              )) : (
                <p className="text-sm text-gray-500">Todavía no se enviaron respuestas.</p>
              )}
            </div>

            <div className="space-y-3 border-t border-black/5 pt-4">
              <h3 className="font-semibold">Notas internas del pedido</h3>
              {orderNotes.length ? orderNotes.map((note: any) => (
                <div key={note.id} className="rounded-lg bg-gray-50 p-3 text-sm">
                  <p className="whitespace-pre-wrap">{note.body}</p>
                  <p className="mt-1 text-xs text-gray-500">{fecha(note.created_at)}</p>
                </div>
              )) : (
                <p className="text-sm text-gray-500">Todavía no hay notas internas.</p>
              )}

              <form action={agregarNota} className="space-y-2">
                <input type="hidden" name="order_id" value={claim.order_id} />
                <input type="hidden" name="claim_id" value={claim.id} />
                <textarea
                  name="body"
                  required
                  minLength={1}
                  maxLength={5000}
                  rows={2}
                  className="block w-full rounded-lg border border-gray-300 p-2 text-sm"
                  placeholder="Agregar nota interna (solo visible para administración)..."
                />
                <button className="rounded-lg border border-[var(--color-oliva)] px-4 py-2 text-sm font-medium text-[var(--color-oliva)]">
                  Agregar nota
                </button>
              </form>
            </div>
          </article>
        );
      })}
    </main>
  );
}

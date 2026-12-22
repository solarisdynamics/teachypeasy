import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin-client";

export const dynamic = "force-dynamic";

const estadosPedido: Record<string, string> = {
  pending_payment: "Pendiente de pago",
  paid: "Pagado",
  fulfilled: "Entregado",
  payment_failed: "Pago rechazado",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
  partially_refunded: "Reembolso parcial",
  disputed: "Contracargo",
};

const estadosPago: Record<string, string> = {
  pending: "Pendiente",
  in_process: "En proceso",
  approved: "Aprobado",
  rejected: "Rechazado",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
  charged_back: "Contracargo",
};

const estadosEntrega: Record<string, string> = {
  queued: "En cola",
  processing: "Procesando",
  sent: "Enviado",
  failed: "Fallido",
  cancelled: "Cancelado",
};

const estadosReclamo: Record<string, string> = {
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

function dinero(centavos: number) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
  }).format(centavos / 100);
}

export default async function PedidosPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    estado?: string;
    desde?: string;
    hasta?: string;
  }>;
}) {
  await requireAdmin();

  const params = await searchParams;
  const q = (params.q || "").trim().slice(0, 200);
  const estado = params.estado || "";
  const desde = params.desde || "";
  const hasta = params.hasta || "";

  const db: any = createAdminClient();

  let consulta = db
    .from("orders")
    .select("id,order_number,customer_email,customer_name,status,currency,subtotal_cents,discount_cents,total_cents,paid_at,created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  if (estado && Object.hasOwn(estadosPedido, estado)) {
    consulta = consulta.eq("status", estado);
  }
  if (desde && /^\d{4}-\d{2}-\d{2}$/.test(desde)) {
    consulta = consulta.gte("created_at", `${desde}T00:00:00-03:00`);
  }
  if (hasta && /^\d{4}-\d{2}-\d{2}$/.test(hasta)) {
    consulta = consulta.lt("created_at", `${hasta}T00:00:00-03:00`);
  }

  const { data: pedidos, error } = await consulta;

  if (error) {
    return <main><h1 className="text-2xl font-semibold">Pedidos</h1><p className="mt-4 text-red-700">No se pudieron cargar los pedidos.</p></main>;
  }

  const ids = (pedidos || []).map((p: any) => p.id);

  const [itemsR, pagosR, entregasR, reclamosR] = ids.length
    ? await Promise.all([
        db.from("order_items").select("id,order_id,product_name_snapshot,quantity,line_total_cents").in("order_id", ids),
        db.from("payments").select("id,order_id,status,amount_cents,provider_payment_id,approved_at").in("order_id", ids),
        db.from("delivery_jobs").select("id,order_id,status,created_at,completed_at").in("order_id", ids).order("created_at", { ascending: false }),
        db.from("claims").select("id,order_id,status,subject,opened_at").in("order_id", ids).order("opened_at", { ascending: false }),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];

  const items = itemsR.data || [];
  const pagos = pagosR.data || [];
  const entregas = entregasR.data || [];
  const reclamos = reclamosR.data || [];

  const itemsMap = new Map<string, any[]>();
  for (const item of items) {
    const lista = itemsMap.get(item.order_id) || [];
    lista.push(item);
    itemsMap.set(item.order_id, lista);
  }

  const pagosMap = new Map<string, any[]>();
  for (const pago of pagos) {
    const lista = pagosMap.get(pago.order_id) || [];
    lista.push(pago);
    pagosMap.set(pago.order_id, lista);
  }

  const entregaMap = new Map<string, any>();
  for (const entrega of entregas) {
    if (!entregaMap.has(entrega.order_id)) entregaMap.set(entrega.order_id, entrega);
  }

  const reclamoMap = new Map<string, any>();
  for (const reclamo of reclamos) {
    if (!reclamoMap.has(reclamo.order_id)) reclamoMap.set(reclamo.order_id, reclamo);
  }

  const termino = q.toLocaleLowerCase();
  const filtrados = (pedidos || []).filter((pedido: any) => {
    if (!termino) return true;

    const coincidePedido = String(pedido.order_number).includes(termino);
    const coincideEmail = pedido.customer_email.toLocaleLowerCase().includes(termino);
    const coincideNombre = (pedido.customer_name || "").toLocaleLowerCase().includes(termino);
    const coincideProducto = (itemsMap.get(pedido.id) || []).some((item: any) =>
      item.product_name_snapshot.toLocaleLowerCase().includes(termino)
    );

    return coincidePedido || coincideEmail || coincideNombre || coincideProducto;
  });

  return (
    <main className="space-y-6">
      <div>
        <Link href="/admin/productos" className="text-sm underline">← Administración</Link>
        <h1 className="mt-2 text-2xl font-semibold text-[var(--color-oliva)]">Pedidos</h1>
        <p className="mt-1 text-sm text-gray-600">
          Historial de compras, pagos, entregas y reclamos. Se muestran los últimos 200 pedidos.
        </p>
      </div>

      <form method="GET" className="grid gap-3 rounded-xl border border-black/10 bg-white p-4 md:grid-cols-2 lg:grid-cols-5">
        <input
          name="q"
          defaultValue={q}
          placeholder="N.º, correo, cliente o producto"
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm lg:col-span-2"
        />
        <select name="estado" defaultValue={estado} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">Todos los estados</option>
          {Object.entries(estadosPedido).map(([valor, etiqueta]) => (
            <option key={valor} value={valor}>{etiqueta}</option>
          ))}
        </select>
        <input name="desde" type="date" defaultValue={desde} aria-label="Desde" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <input name="hasta" type="date" defaultValue={hasta} aria-label="Hasta" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <div className="flex gap-2 lg:col-span-5">
          <button className="rounded-lg bg-[var(--color-oliva)] px-4 py-2 text-sm font-medium text-white">Buscar</button>
          <Link href="/admin/pedidos" className="rounded-lg border px-4 py-2 text-sm">Limpiar filtros</Link>
        </div>
      </form>

      <div>
        <Link
          href={`/admin/pedidos/export?q=${encodeURIComponent(q)}&estado=${encodeURIComponent(estado)}&desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`}
          className="inline-flex rounded-lg border border-[var(--color-oliva)] px-4 py-2 text-sm font-medium text-[var(--color-oliva)] hover:bg-white"
        >
          Exportar resultados a CSV ↓
        </Link>
      </div>

      <p className="text-sm text-gray-600">
        {filtrados.length} {filtrados.length === 1 ? "pedido encontrado" : "pedidos encontrados"}
      </p>

      <div className="space-y-4">
        {filtrados.map((pedido: any) => {
          const productos = itemsMap.get(pedido.id) || [];
          const pagosPedido = pagosMap.get(pedido.id) || [];
          const entrega = entregaMap.get(pedido.id);
          const reclamo = reclamoMap.get(pedido.id);

          return (
            <article key={pedido.id} className="rounded-xl border border-black/10 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">Pedido #{pedido.order_number}</h2>
                  <p className="text-sm text-gray-600">{pedido.customer_name || "Sin nombre"} · {pedido.customer_email}</p>
                  <p className="mt-1 text-xs text-gray-500">Creado: {fecha(pedido.created_at)}</p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold">{dinero(pedido.total_cents)}</p>
                  <p className="text-sm">{estadosPedido[pedido.status] || pedido.status}</p>
                </div>
              </div>

              <div className="my-3 border-t border-gray-100" />

              <div className="grid gap-4 text-sm md:grid-cols-2">
                <div>
                  <p className="mb-1 font-semibold">Productos</p>
                  {productos.length ? productos.map((item: any) => (
                    <p key={item.id} className="text-gray-700">
                      {item.quantity} × {item.product_name_snapshot} — {dinero(item.line_total_cents)}
                    </p>
                  )) : <p className="text-gray-500">Sin productos registrados</p>}
                </div>

                <div className="space-y-2">
                  <div>
                    <span className="font-semibold">Pagos: </span>
                    {pagosPedido.length
                      ? pagosPedido.map((p: any) => (
                          <span key={p.id} className="mr-2">
                            {estadosPago[p.status] || p.status} ({dinero(p.amount_cents)})
                          </span>
                        ))
                      : <span className="text-gray-500">Sin pagos registrados</span>}
                  </div>
                  <p>
                    <span className="font-semibold">Entrega: </span>
                    {entrega ? estadosEntrega[entrega.status] || entrega.status : "Sin entrega"}
                  </p>
                  <p>
                    <span className="font-semibold">Reclamo: </span>
                    {reclamo ? estadosReclamo[reclamo.status] || reclamo.status : "Sin reclamos"}
                  </p>
                  <p><span className="font-semibold">Fecha de pago: </span>{fecha(pedido.paid_at)}</p>
                </div>
              </div>

              {reclamo && (
                <p className="mt-3 rounded-lg bg-amber-50 p-2 text-sm">
                  Reclamo: {reclamo.subject} · {estadosReclamo[reclamo.status] || reclamo.status}
                </p>
              )}

              <div className="mt-4 border-t border-gray-100 pt-3">
                <Link
                  href={`/admin/pedidos/${pedido.id}`}
                  className="inline-flex rounded-lg bg-[var(--color-oliva)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                >
                  Ver historial completo →
                </Link>
              </div>
            </article>
          );
        })}

        {!filtrados.length && (
          <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-gray-500">
            No se encontraron pedidos con esos filtros.
          </div>
        )}
      </div>
    </main>
  );
}

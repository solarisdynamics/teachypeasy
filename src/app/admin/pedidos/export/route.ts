import { getAdminSession } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin-client";

export const dynamic = "force-dynamic";

const ESTADOS = [
  "pending_payment", "paid", "fulfilled", "payment_failed",
  "cancelled", "refunded", "partially_refunded", "disputed",
];

function csv(value: unknown) {
  let text = String(value ?? "");
  // Evita que Excel interprete datos como fórmulas.
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function fecha(value: string | null) {
  return value ? new Date(value).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
  }) : "";
}

function dinero(value: number) {
  return (Number(value || 0) / 100).toFixed(2);
}

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const q = (params.get("q") || "").trim().slice(0, 200).toLocaleLowerCase();
  const estado = params.get("estado") || "";
  const desde = params.get("desde") || "";
  const hasta = params.get("hasta") || "";

  const db: any = createAdminClient();

  let consulta = db.from("orders")
    .select("id,order_number,customer_email,customer_name,status,currency,subtotal_cents,discount_cents,total_cents,paid_at,created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  if (ESTADOS.includes(estado)) consulta = consulta.eq("status", estado);
  if (/^\d{4}-\d{2}-\d{2}$/.test(desde)) {
    consulta = consulta.gte("created_at", `${desde}T00:00:00-03:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(hasta)) {
    const siguiente = new Date(`${hasta}T00:00:00-03:00`);
    siguiente.setDate(siguiente.getDate() + 1);
    consulta = consulta.lt("created_at", siguiente.toISOString());
  }

  const { data: pedidos, error } = await consulta;
  if (error) {
    console.error("Error exportando pedidos:", error);
    return Response.json({ error: "No se pudieron cargar los pedidos." }, { status: 500 });
  }

  const ids = (pedidos || []).map((p: any) => p.id);

  const [itemsR, pagosR, entregasR, reclamosR] = ids.length
    ? await Promise.all([
        db.from("order_items").select("order_id,product_name_snapshot,quantity,unit_price_cents_snapshot,line_total_cents").in("order_id", ids),
        db.from("payments").select("order_id,status,provider_payment_id,amount_cents,payment_method_type").in("order_id", ids),
        db.from("delivery_jobs").select("order_id,status,attempts,created_at,completed_at").in("order_id", ids).order("created_at", { ascending: false }),
        db.from("claims").select("order_id,status,subject,opened_at").in("order_id", ids).order("opened_at", { ascending: false }),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];

  for (const result of [itemsR, pagosR, entregasR, reclamosR]) {
    if (result.error) {
      console.error("Error consultando datos de exportación:", result.error);
      return Response.json({ error: "No se pudo completar la exportación." }, { status: 500 });
    }
  }

  const items = itemsR.data || [];
  const pagos = pagosR.data || [];
  const entregas = entregasR.data || [];
  const reclamos = reclamosR.data || [];

  const filtrados = (pedidos || []).filter((p: any) => {
    if (!q) return true;
    return String(p.order_number).includes(q)
      || (p.customer_email || "").toLowerCase().includes(q)
      || (p.customer_name || "").toLowerCase().includes(q)
      || items.some((i: any) =>
        i.order_id === p.id && (i.product_name_snapshot || "").toLowerCase().includes(q)
      );
  });

  const filas: unknown[][] = [[
    "Número de pedido", "Fecha de compra", "Fecha de pago",
    "Cliente", "Correo", "Estado del pedido", "Moneda",
    "Subtotal", "Descuento", "Total",
    "Producto", "Cantidad", "Precio unitario", "Subtotal del producto",
    "Estado del pago", "ID de pago", "Medio de pago", "Importe pagado",
    "Estado de entrega", "Intentos de entrega",
    "Estado del reclamo", "Asunto del reclamo",
  ]];

  for (const p of filtrados) {
    const productos = items.filter((i: any) => i.order_id === p.id);
    const pagosPedido = pagos.filter((x: any) => x.order_id === p.id);
    const entrega = entregas.find((x: any) => x.order_id === p.id);
    const reclamo = reclamos.find((x: any) => x.order_id === p.id);

    const lineas = productos.length ? productos : [null];
    const pagosLineas = pagosPedido.length ? pagosPedido : [null];

    for (const item of lineas) {
      for (const pago of pagosLineas) {
        filas.push([
          p.order_number,
          fecha(p.created_at),
          fecha(p.paid_at),
          p.customer_name || "",
          p.customer_email,
          p.status,
          p.currency,
          dinero(p.subtotal_cents),
          dinero(p.discount_cents),
          dinero(p.total_cents),
          item?.product_name_snapshot || "",
          item?.quantity ?? "",
          item ? dinero(item.unit_price_cents_snapshot) : "",
          item ? dinero(item.line_total_cents) : "",
          pago?.status || "",
          pago?.provider_payment_id || "",
          pago?.payment_method_type || "",
          pago ? dinero(pago.amount_cents) : "",
          entrega?.status || "",
          entrega?.attempts ?? "",
          reclamo?.status || "",
          reclamo?.subject || "",
        ]);
      }
    }
  }

  const contenido = "\uFEFF" + filas.map(fila => fila.map(csv).join(";")).join("\r\n");

  return new Response(contenido, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="teachypeasy-pedidos.csv"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

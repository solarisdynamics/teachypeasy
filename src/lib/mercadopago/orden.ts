// Funciones puras de la API de Órdenes de Mercado Pago (Checkout Pro). Sin dependencias: se prueban con node --test.
// Contrato confirmado con la documentación de Checkout Pro vía Orders API.

export type ItemPedido = { titulo: string; cantidad: number; precioCents: number };

/** Centavos enteros -> texto "1500.00", formato de montos de la API. */
export function montoEnTexto(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) throw new Error("Monto inválido");
  const pesos = Math.floor(cents / 100);
  const resto = String(cents % 100).padStart(2, "0");
  return `${pesos}.${resto}`;
}

export function construirCuerpoOrden(params: {
  pedidoId: string;
  email: string;
  totalCents: number;
  items: ItemPedido[];
}) {
  return {
    type: "online",
    processing_mode: "manual",
    total_amount: montoEnTexto(params.totalCents),
    external_reference: params.pedidoId,
    payer: { email: params.email },
    items: params.items.map((item) => ({
      title: item.titulo.slice(0, 256),
      quantity: item.cantidad,
      unit_price: montoEnTexto(item.precioCents),
    })),
  };
}

/** URL de pago que devuelve la orden. Debe ser HTTPS. */
export function extraerUrlDePago(orden: { checkout_url?: unknown }): string {
  const url = orden.checkout_url;
  if (typeof url !== "string" || !url.startsWith("https://")) {
    throw new Error("La orden no devolvió checkout_url");
  }
  return url;
}

export type PagoDeOrden = {
  id: string;
  amount: number | string;
  status: string;
  status_detail?: string | null;
  payment_method?: { type?: string | null } | null;
  date_approved?: string | null;
};

/**
 * Payments de Orders son transacciones embebidas en la propia order.
 * Sus IDs (p.ej. PAY...) NO son IDs de Payments API: no consultar /v1/payments/{id}.
 */
export function pagosDeOrden(orden: {
  transactions?: { payments?: Array<{
    id?: unknown;
    amount?: unknown;
    status?: unknown;
    status_detail?: unknown;
    payment_method?: { type?: unknown } | null;
    date_approved?: unknown;
  }> };
}): PagoDeOrden[] {
  const pagos = orden.transactions?.payments ?? [];
  return pagos.flatMap((p) => {
    const id = p.id === undefined || p.id === null ? "" : String(p.id);
    const amount = p.amount;
    const status = p.status;
    if (!/^[0-9A-Za-z_-]{1,100}$/.test(id)) return [];
    if (!(typeof amount === "number" || (typeof amount === "string" && amount.trim() !== ""))) return [];
    if (typeof status !== "string" || status.length === 0) return [];
    return [{
      id,
      amount: amount as number | string,
      status,
      status_detail: typeof p.status_detail === "string" ? p.status_detail : null,
      payment_method: p.payment_method && typeof p.payment_method.type === "string"
        ? { type: p.payment_method.type }
        : null,
      date_approved: typeof p.date_approved === "string" ? p.date_approved : null,
    }];
  });
}

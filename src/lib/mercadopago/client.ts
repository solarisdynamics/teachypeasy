// Cliente de la API de Órdenes de Mercado Pago. Solo servidor.
import { construirCuerpoOrden, type ItemPedido } from "@/lib/mercadopago/orden";

const API = "https://api.mercadopago.com";

export class MercadoPagoError extends Error {
  constructor(public readonly status: number, mensaje: string) {
    super(mensaje);
    this.name = "MercadoPagoError";
  }
}

function token(): string {
  const valor = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!valor) throw new Error("Falta configurar MERCADOPAGO_ACCESS_TOKEN");
  return valor;
}

async function llamar<T>(ruta: string, init: { method: "GET" | "POST"; body?: unknown; idempotencyKey?: string }): Promise<T> {
  const cabeceras: Record<string, string> = {
    Authorization: `Bearer ${token()}`,
    "Content-Type": "application/json",
  };
  if (init.idempotencyKey) cabeceras["X-Idempotency-Key"] = init.idempotencyKey;

  const respuesta = await fetch(`${API}${ruta}`, {
    method: init.method,
    headers: cabeceras,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!respuesta.ok) throw new MercadoPagoError(respuesta.status, `Mercado Pago respondió ${respuesta.status}`);
  return (await respuesta.json()) as T;
}

export type OrdenMP = {
  id: string;
  status?: string;
  external_reference?: string | null;
  checkout_url?: string;
  currency?: string;
  currency_id?: string;
  total_amount?: string;
  total_paid_amount?: string;
  transactions?: {
    payments?: {
      id?: string | number;
      amount?: number | string;
      status?: string;
      status_detail?: string;
      payment_method?: { type?: string };
      date_approved?: string;
    }[];
    refunds?: {
      id?: string | number;
      transaction_id?: string;
      reference_id?: string;
      amount?: number | string;
      status?: string;
    }[];
  };
};

export type PagoMP = {
  id: number | string;
  status: string;
  status_detail?: string | null;
  transaction_amount: number;
  currency_id: string;
  payment_type_id?: string | null;
  date_approved?: string | null;
  external_reference?: string | null;
  refunds?: { id: number | string; amount: number; status: string }[] | null;
};

/** Crea la orden. X-Idempotency-Key = id del pedido (UUID estable): los reintentos no crean otra orden. */
export async function crearOrden(params: {
  pedidoId: string;
  email: string;
  totalCents: number;
  items: ItemPedido[];
}): Promise<OrdenMP> {
  return llamar<OrdenMP>("/v1/orders", {
    method: "POST",
    idempotencyKey: params.pedidoId,
    body: construirCuerpoOrden(params),
  });
}

export async function obtenerOrden(ordenId: string): Promise<OrdenMP> {
  return llamar<OrdenMP>(`/v1/orders/${encodeURIComponent(ordenId)}`, { method: "GET" });
}

/** Fuente de verdad para el estado de cada pago. */
export async function obtenerPago(pagoId: string): Promise<PagoMP> {
  return llamar<PagoMP>(`/v1/payments/${encodeURIComponent(pagoId)}`, { method: "GET" });
}


export type RespuestaReembolsoMP = {
  id?: string;
  status?: string;
  status_detail?: string;
  transactions?: {
    refunds?: {
      id: string | number;
      transaction_id?: string;
      amount?: number | string;
      status?: string;
    }[];
  };
};

/** Solicita un reembolso total o parcial de una orden de Checkout Pro. */
export async function reembolsarOrden(params: {
  ordenId: string;
  idempotencyKey: string;
  transaccionId?: string;
  monto?: string;
}): Promise<RespuestaReembolsoMP> {
  const parcial = params.transaccionId !== undefined && params.monto !== undefined;

  return llamar<RespuestaReembolsoMP>(
    `/v1/orders/${encodeURIComponent(params.ordenId)}/refund`,
    {
      method: "POST",
      idempotencyKey: params.idempotencyKey,
      ...(parcial
        ? { body: { transactions: [{ id: params.transaccionId, amount: params.monto }] } }
        : {}),
    }
  );
}

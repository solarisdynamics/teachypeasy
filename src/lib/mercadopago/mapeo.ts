// Funciones puras: normalización de estados, montos en centavos y referencias de pedido.

export type EstadoPago =
  | "pending"
  | "in_process"
  | "approved"
  | "rejected"
  | "cancelled"
  | "refunded"
  | "charged_back";

/** Traduce los estados de Mercado Pago a los estados internos. Desconocidos -> null. */
export function normalizarEstado(estado: string | undefined | null): EstadoPago | null {
  switch (estado) {
    case "pending":
    case "authorized":
      return "pending";
    case "in_process":
    case "in_mediation":
      return "in_process";
    case "approved":
    case "processed": // Orders API: transacción procesada y acreditada.
      return "approved";
    case "failed":
      return "rejected";
    case "rejected":
    case "cancelled":
    case "refunded":
    case "charged_back":
      return estado;
    default:
      return null;
  }
}

/** Pesos (número o texto con punto decimal) -> centavos enteros. Null si no es un monto válido. */
export function aCentavos(monto: number | string | undefined | null): number | null {
  if (monto === undefined || monto === null || monto === "") return null;
  const numero = typeof monto === "number" ? monto : Number(monto);
  if (!Number.isFinite(numero) || numero < 0) return null;
  return Math.round(numero * 100);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** La referencia externa del pago debe ser el UUID del pedido. */
export function referenciaDePedido(referencia: string | undefined | null): string | null {
  return referencia && UUID.test(referencia) ? referencia.toLowerCase() : null;
}

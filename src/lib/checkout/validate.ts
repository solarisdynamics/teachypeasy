// Validación pura del formulario de compra. La validación definitiva la repite PostgreSQL.
import type { CartLine } from "../cart/cart";

export type CheckoutInput = {
  email: string;
  emailConfirm: string;
  name: string;
  lines: CartLine[];        // ya parseadas con parseCart en el servidor
  idempotencyKey: string;
};

export type CheckoutErrors = Partial<Record<"email" | "emailConfirm" | "name" | "carrito" | "clave", string>>;

export type CheckoutData = {
  email: string;
  name: string | null;
  items: { product_id: string; quantity: number }[];
  idempotencyKey: string;
};

export type CheckoutValidation =
  | { ok: true; data: CheckoutData }
  | { ok: false; errors: CheckoutErrors };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const UUID_V4_LIKE = /^[0-9a-f-]{36}$/i;

export function validateCheckoutInput(input: CheckoutInput): CheckoutValidation {
  const errors: CheckoutErrors = {};

  const email = input.email.trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL.test(email)) {
    errors.email = "Ingresá un correo electrónico válido.";
  }

  if (input.emailConfirm.trim().toLowerCase() !== email) {
    errors.emailConfirm = "Los correos no coinciden.";
  }

  const name = input.name.trim();
  if (name.length > 200) {
    errors.name = "El nombre es demasiado largo.";
  }

  const lines = input.lines;
  if (lines.length === 0) {
    errors.carrito = "Tu carrito está vacío o contiene datos no válidos.";
  }

  if (!UUID_V4_LIKE.test(input.idempotencyKey)) {
    errors.clave = "La solicitud no es válida. Recargá la página e intentá de nuevo.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    data: {
      email,
      name: name || null,
      items: lines.map((line) => ({ product_id: line.productId, quantity: 1 })),
      idempotencyKey: input.idempotencyKey,
    },
  };
}

/** Traduce los códigos de error de PostgreSQL a mensajes para el usuario. */
export function mensajeDeError(codigo: string): string {
  if (codigo.includes("PRODUCTO_NO_DISPONIBLE")) {
    return "Uno de los materiales ya no está disponible. Quitalo del carrito e intentá de nuevo.";
  }
  if (codigo.includes("PRODUCTO_SIN_ARCHIVO")) {
    return "Uno de los materiales todavía no tiene archivo disponible. Quitalo del carrito e intentá de nuevo.";
  }
  if (codigo.includes("CLAVE_DUPLICADA_DISTINTA")) {
    return "Los datos del pedido cambiaron mientras lo enviabas. Revisá el carrito y volvé a intentar.";
  }
  if (codigo.includes("CORREO_INVALIDO")) return "Ingresá un correo electrónico válido.";
  return "No pudimos registrar tu pedido. Probá de nuevo en unos minutos.";
}

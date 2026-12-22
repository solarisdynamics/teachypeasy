// Tipos y estado inicial del formulario de compra. Fuera de "use server" porque esos archivos
// solo pueden exportar funciones async.
export type CheckoutErrors = Partial<Record<"email" | "emailConfirm" | "name" | "carrito" | "clave", string>>;

export type CheckoutState = {
  status: "idle" | "ok" | "error";
  errors?: CheckoutErrors;
  formError?: string;
  orderNumber?: number;
  totalCents?: number;
  email?: string;
  checkoutUrl?: string;
};

export const ESTADO_INICIAL: CheckoutState = { status: "idle" };

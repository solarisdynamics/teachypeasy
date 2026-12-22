"use server";

import { parseCart } from "@/lib/cart/cart";
import { mensajeDeError, validateCheckoutInput } from "@/lib/checkout/validate";
import type { CheckoutState } from "@/lib/checkout/estado";
import { createAdminClient } from "@/lib/supabase/admin-client";
import { obtenerUrlDePago } from "@/lib/mercadopago/pago-pedido";
import { permitirIntentoPublico } from "@/lib/security/rate-limit";

const texto = (formData: FormData, campo: string) => String(formData.get(campo) ?? "");

/**
 * Registra un pedido de invitado. El precio, el archivo vigente y el total se
 * calculan en PostgreSQL (función create_guest_order); el navegador solo envía IDs y cantidades.
 * Luego crea (o reutiliza) la preferencia de Mercado Pago y devuelve la URL de pago.
 * El pedido NO se marca como pagado aquí: solo el webhook verificado lo hace.
 */
export async function crearPedido(_previo: CheckoutState, formData: FormData): Promise<CheckoutState> {
  if (!(await permitirIntentoPublico("checkout", 5, 600))) {
    return { status: "error", formError: "Alcanzaste el límite de intentos. Esperá unos minutos y volvé a probar." };
  }

  const lineas = parseCart(texto(formData, "lineas"));

  const validacion = validateCheckoutInput({
    email: texto(formData, "email"),
    emailConfirm: texto(formData, "emailConfirm"),
    name: texto(formData, "name"),
    lines: lineas,
    idempotencyKey: texto(formData, "clave"),
  });
  if (!validacion.ok) return { status: "error", errors: validacion.errors };

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("create_guest_order", {
    p_email: validacion.data.email,
    p_name: validacion.data.name,
    p_items: validacion.data.items,
    p_idempotency_key: validacion.data.idempotencyKey,
  });

  if (error) {
    return { status: "error", formError: mensajeDeError(error.message) };
  }

  const resultado = data as unknown as {
    order_id: string;
    order_number: number;
    total_cents: number;
    customer_email: string;
  };

  try {
    const checkoutUrl = await obtenerUrlDePago(admin, resultado.order_id);
    return {
      status: "ok",
      orderNumber: resultado.order_number,
      totalCents: resultado.total_cents,
      email: resultado.customer_email,
      checkoutUrl,
    };
  } catch {
    // El pedido queda registrado. Reintentar con el mismo carrito reutiliza el pedido.
    return {
      status: "error",
      formError: `Tu pedido #${resultado.order_number} quedó registrado, pero no pudimos iniciar el pago. Volvé a intentar.`,
    };
  }
}

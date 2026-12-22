"use server";

import { getProductsByIds } from "@/lib/catalog/queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Devuelve los productos del carrito con precios ACTUALES del servidor.
 * El navegador solo envía IDs; nunca precios.
 */
export async function obtenerProductosDelCarrito(ids: string[]) {
  const validos = ids.filter((id) => UUID.test(id)).slice(0, 50);
  return getProductsByIds(validos);
}

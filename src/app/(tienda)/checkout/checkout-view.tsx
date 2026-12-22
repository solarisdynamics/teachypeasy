"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { useCart } from "@/lib/cart/cart-context";
import { formatPrice } from "@/lib/format";
import type { ProductSummary } from "@/lib/catalog/queries";
import { obtenerProductosDelCarrito } from "../carrito/actions";
import { crearPedido } from "./actions";
import { ESTADO_INICIAL, type CheckoutState } from "@/lib/checkout/estado";

export function CheckoutView() {
  const { lines, ready, clear } = useCart();
  const [clave, setClave] = useState<string>("");
  const [products, setProducts] = useState<Record<string, ProductSummary>>({});
  const [state, formAction, pendiente] = useActionState<CheckoutState, FormData>(
    crearPedido,
    ESTADO_INICIAL,
  );

  // Clave de idempotencia por intento: evita pedidos duplicados si se reenvía el formulario.
  useEffect(() => {
    setClave(crypto.randomUUID());
  }, []);

  const idsKey = useMemo(() => lines.map((line) => line.productId).join(","), [lines]);

  useEffect(() => {
    if (!ready || !idsKey) return;
    let activo = true;
    obtenerProductosDelCarrito(idsKey.split(",")).then((items) => {
      if (activo) setProducts(Object.fromEntries(items.map((item) => [item.id, item])));
    });
    return () => {
      activo = false;
    };
  }, [idsKey, ready]);

  // Al registrar el pedido correctamente, el carrito se vacía una sola vez.
  // Con la preferencia creada: se vacía el carrito y se redirige a Mercado Pago.
  useEffect(() => {
    if (state.status === "ok" && state.checkoutUrl) {
      clear();
      window.location.assign(state.checkoutUrl);
    }
  }, [state.status, state.checkoutUrl, clear]);

  if (!ready) return <p className="p-10 text-center">Cargando…</p>;

  if (state.status === "ok" && state.checkoutUrl) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <h1 className="text-3xl font-semibold text-[var(--color-oliva)]">Redirigiendo a Mercado Pago…</h1>
        <p>
          Pedido #{state.orderNumber} por <strong>{formatPrice(state.totalCents ?? 0)}</strong>.
        </p>
        <a href={state.checkoutUrl} className="inline-block text-[var(--color-oliva)] underline">
          Si no se abre automáticamente, tocá aquí
        </a>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <h1 className="text-3xl font-semibold">Tu carrito está vacío</h1>
        <Link href="/catalogo" className="inline-block rounded-full bg-[var(--color-oliva)] px-6 py-3 text-white">
          Ir al catálogo
        </Link>
      </div>
    );
  }

  const total = lines.reduce((suma, line) => {
    const producto = products[line.productId];
    return producto ? suma + producto.price_cents : suma;
  }, 0);
  const errores = state.errors ?? {};

  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 md:grid-cols-[1fr_340px]">
      <form action={formAction} className="space-y-6 rounded-2xl bg-white p-6 ring-1 ring-black/5">
        <h1 className="text-2xl font-semibold">Tus datos</h1>
        <p className="text-sm opacity-80">Comprás como invitado. No necesitás crear una cuenta.</p>

        <input type="hidden" name="lineas" value={JSON.stringify(lines)} />
        <input type="hidden" name="clave" value={clave} />

        <div className="space-y-1">
          <label htmlFor="email" className="block text-sm font-medium">Correo electrónico</label>
          <input id="email" name="email" type="email" autoComplete="email" required maxLength={254}
            className="w-full rounded-xl border border-black/10 px-4 py-2" aria-invalid={!!errores.email} />
          {errores.email && <p className="text-sm text-red-700">{errores.email}</p>}
          <p className="text-xs opacity-70">Ahí te enviaremos los archivos después del pago.</p>
        </div>

        <div className="space-y-1">
          <label htmlFor="emailConfirm" className="block text-sm font-medium">Repetí el correo</label>
          <input id="emailConfirm" name="emailConfirm" type="email" autoComplete="off" required maxLength={254}
            className="w-full rounded-xl border border-black/10 px-4 py-2" aria-invalid={!!errores.emailConfirm} />
          {errores.emailConfirm && <p className="text-sm text-red-700">{errores.emailConfirm}</p>}
        </div>

        <div className="space-y-1">
          <label htmlFor="name" className="block text-sm font-medium">Nombre (opcional)</label>
          <input id="name" name="name" type="text" autoComplete="name" maxLength={200}
            className="w-full rounded-xl border border-black/10 px-4 py-2" />
          {errores.name && <p className="text-sm text-red-700">{errores.name}</p>}
        </div>

        {(errores.carrito || errores.clave || state.formError) && (
          <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
            {errores.carrito ?? errores.clave ?? state.formError}
          </p>
        )}

        <button type="submit" disabled={pendiente || !clave}
          className="w-full rounded-full bg-[var(--color-oliva)] px-6 py-3 font-medium text-white disabled:opacity-50">
          {pendiente ? "Registrando pedido…" : "Registrar pedido"}
        </button>
      </form>

      <aside className="h-fit space-y-4 rounded-2xl bg-white p-6 ring-1 ring-black/5">
        <h2 className="text-lg font-semibold">Resumen</h2>
        <ul className="space-y-2 text-sm">
          {lines.map((line) => {
            const producto = products[line.productId];
            return (
              <li key={line.productId} className="flex justify-between gap-4">
                <span>{producto ? producto.name : "Cargando…"}</span>
                <span>{producto ? formatPrice(producto.price_cents) : ""}</span>
              </li>
            );
          })}
        </ul>
        <div className="flex justify-between border-t border-black/10 pt-4 text-lg font-semibold">
          <span>Total</span>
          <span>{formatPrice(total)}</span>
        </div>
        <p className="text-xs opacity-70">Precios en pesos argentinos (ARS), confirmados por el servidor.</p>
        <Link href="/carrito" className="block text-center text-sm underline">Volver al carrito</Link>
      </aside>
    </div>
  );
}

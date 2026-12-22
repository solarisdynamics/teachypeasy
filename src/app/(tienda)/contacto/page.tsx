import type { Metadata } from "next";
import { CONTACTO_EMAIL } from "@/lib/contacto";
import { enviarReclamo } from "./actions";

export const metadata: Metadata = {
  title: "Contacto y reclamos | TeachyPeasy",
  description: "Contactanos o enviá un reclamo sobre tu compra en TeachyPeasy.",
};

export default async function ContactoPage({
  searchParams,
}: {
  searchParams: Promise<{ reclamo?: string }>;
}) {
  const params = await searchParams;

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-12">
      <h1 className="text-3xl font-semibold text-[var(--color-oliva)]">
        Contacto y reclamos
      </h1>

      <p>
        ¿Tenés una consulta sobre un material, un pedido o una entrega?
        Estamos para ayudarte.
      </p>

      {params.reclamo === "recibido" && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">
          Recibimos tu solicitud si los datos de compra coinciden.
          Revisaremos el caso y nos comunicaremos por correo electrónico.
        </div>
      )}
            {params.reclamo === "error" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          No pudimos registrar el reclamo. Revisá los datos o escribinos al correo oficial.
        </div>
      )}

      <section className="rounded-2xl bg-white p-6 ring-1 ring-black/5">
        <h2 className="mb-4 text-xl font-semibold">Enviar un reclamo</h2>

        <form action={enviarReclamo} className="space-y-4">
          <label className="block text-sm font-medium">
            Número de pedido
            <input
              name="order_number"
              type="number"
              min="1"
              required
              className="mt-1 block w-full rounded-lg border border-gray-300 p-3"
              placeholder="Ej.: 123"
            />
          </label>

          <label className="block text-sm font-medium">
            Correo utilizado en la compra
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              className="mt-1 block w-full rounded-lg border border-gray-300 p-3"
              placeholder="tu@correo.com"
            />
          </label>

          <label className="block text-sm font-medium">
            Motivo del reclamo
            <select
              name="subject"
              required
              defaultValue=""
              className="mt-1 block w-full rounded-lg border border-gray-300 bg-white p-3"
            >
              <option value="" disabled>Seleccioná un motivo</option>
              <option value="No recibí el correo">No recibí el correo</option>
              <option value="No puedo descargar mi compra">No puedo descargar mi compra</option>
              <option value="El archivo tiene un problema">El archivo tiene un problema</option>
              <option value="Problema con el pago">Problema con el pago</option>
              <option value="Otro problema con mi pedido">Otro problema con mi pedido</option>
            </select>
          </label>

          <label className="block text-sm font-medium">
            Contanos qué ocurrió
            <textarea
              name="message"
              required
              minLength={1}
              maxLength={5000}
              rows={5}
              className="mt-1 block w-full rounded-lg border border-gray-300 p-3"
              placeholder="Describí el problema con el mayor detalle posible..."
            />
          </label>

          <div className="absolute -left-[10000px]" aria-hidden="true">
            <label>
              No completar
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-[var(--color-oliva)] px-5 py-3 font-medium text-white"
          >
            Enviar reclamo
          </button>
        </form>
      </section>

      <section className="rounded-2xl bg-white p-6 ring-1 ring-black/5">
        <p className="text-sm opacity-80">También podés escribirnos a nuestro correo oficial:</p>
        <a
          href={`mailto:${CONTACTO_EMAIL}`}
          className="text-lg font-medium text-[var(--color-oliva)] underline"
        >
          {CONTACTO_EMAIL}
        </a>
      </section>
    </main>
  );
}

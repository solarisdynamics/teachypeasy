import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Estado del pago | TeachyPeasy",
  robots: { index: false, follow: false },
};

// Esta página es solo informativa: el estado real llega por el webhook verificado de Mercado Pago.
const MENSAJES: Record<string, { titulo: string; texto: string }> = {
  aprobado: {
    titulo: "Recibimos tu pago",
    texto: "Mercado Pago está confirmando la operación. Te avisamos por correo cuando quede acreditada.",
  },
  pendiente: {
    titulo: "Tu pago está pendiente",
    texto: "Mercado Pago todavía no confirmó el pago. Te avisamos por correo cuando se acredite.",
  },
  rechazado: {
    titulo: "El pago no se completó",
    texto: "Podés volver a intentarlo desde el carrito con el mismo pedido.",
  },
};

export default async function ResultadoPago({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  const { estado } = await searchParams;
  const mensaje = MENSAJES[estado ?? ""] ?? {
    titulo: "Estado del pago",
    texto: "Si realizaste un pago, te avisamos por correo cuando esté confirmado.",
  };

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
      <h1 className="text-3xl font-semibold text-[var(--color-oliva)]">{mensaje.titulo}</h1>
      <p>{mensaje.texto}</p>
      <Link href="/catalogo" className="inline-block text-[var(--color-oliva)] underline">
        Volver al catálogo
      </Link>
    </main>
  );
}

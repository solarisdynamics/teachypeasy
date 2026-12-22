import Link from "next/link";

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-2xl bg-white p-8 text-center ring-1 ring-black/5">
      <p className="text-lg">{message}</p>
      <Link href="/catalogo" className="mt-4 inline-block text-[var(--color-oliva)] underline">
        Ver todo el catálogo
      </Link>
    </div>
  );
}

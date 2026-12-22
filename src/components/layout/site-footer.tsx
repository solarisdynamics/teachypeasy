import Link from "next/link";
import { CONTACTO_EMAIL } from "@/lib/contacto";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-black/5 bg-white/50">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-[color:var(--color-texto)]/80 md:flex-row md:items-center md:justify-between">
        <p>© {new Date().getFullYear()} TeachyPeasy. Recursos educativos digitales.</p>
        <p>
          Contacto:{" "}
          <a href={`mailto:${CONTACTO_EMAIL}`} className="underline">{CONTACTO_EMAIL}</a>
          {" · "}
          <Link href="/contacto" className="underline">Contacto</Link>
        </p>
      </div>
      <p className="mx-auto max-w-6xl px-4 pb-8 text-xs opacity-70">
        Los archivos se entregan por correo tras confirmar el pago.
      </p>
    </footer>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

// Subida por fetch con cuerpo binario: no usa Server Actions ni multipart/form-data,
// por eso el WAF de Cloudflare no la inspecciona con la regla de Server Functions.
const LIMITE_IMAGEN = 8 * 1024 * 1024;
const LIMITE_PDF = 90 * 1024 * 1024;

type Resultado = { ok: true } | { ok: false; error: string };

async function enviar(url: string, archivo: File): Promise<Resultado> {
  try {
    const respuesta = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": archivo.type || "application/octet-stream" },
      body: archivo,
    });
    if (respuesta.ok) return { ok: true };
    const data: unknown = await respuesta.json().catch(() => null);

const errorServidor =
  typeof data === "object" &&
  data !== null &&
  "error" in data &&
  typeof data.error === "string"
    ? data.error
    : undefined;

return {
  ok: false,
  error: errorServidor ?? `El servidor respondió ${respuesta.status}.`,
};
  } catch {
    return { ok: false, error: "Se perdió la conexión durante la subida." };
  }
}

function Errores({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <ul role="alert" className="space-y-1 rounded-xl bg-red-50 p-3 text-sm text-red-800">
      {items.map((texto) => (
        <li key={texto}>{texto}</li>
      ))}
    </ul>
  );
}

/** Agrega una o varias muestras. Cada imagen es una solicitud independiente. */
export function SubidaMuestras({ productoId }: { productoId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [seleccion, setSeleccion] = useState<File[]>([]);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [errores, setErrores] = useState<string[]>([]);

  async function subir(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (seleccion.length === 0) return;
    setErrores([]);
    const fallidas: string[] = [];

    for (let i = 0; i < seleccion.length; i++) {
      const archivo = seleccion[i];
      setProgreso(`Subiendo ${i + 1} de ${seleccion.length}: ${archivo.name}`);
      if (archivo.size > LIMITE_IMAGEN) {
        fallidas.push(`${archivo.name}: supera 8 MB.`);
        continue;
      }
      const resultado = await enviar(`/api/admin/muestras?producto=${productoId}`, archivo);
      if (!resultado.ok) fallidas.push(`${archivo.name}: ${resultado.error}`);
    }

    setProgreso(null);
    setErrores(fallidas);
    setSeleccion([]);
    formRef.current?.reset();
    router.refresh();
  }

  return (
    <form ref={formRef} onSubmit={subir} className="flex flex-wrap items-end gap-3">
      <label className="text-sm">
        Agregar imágenes (PNG, JPG o WebP)
        <input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          className="mt-1 block text-sm"
          onChange={(e) => setSeleccion(Array.from(e.target.files ?? []))}
        />
      </label>
      <button
        type="submit"
        disabled={seleccion.length === 0 || progreso !== null}
        className="rounded-full bg-[var(--color-oliva)] px-4 py-2 text-white disabled:opacity-50"
      >
        {progreso ? "Subiendo…" : `Subir${seleccion.length ? ` (${seleccion.length})` : ""}`}
      </button>
      {progreso && <p className="w-full text-sm opacity-80">{progreso}</p>}
      <div className="w-full">
        <Errores items={errores} />
      </div>
    </form>
  );
}

/** Reemplaza una muestra por otra imagen (mantiene su posición). */
export function ReemplazarMuestra({ productoId, imagenId }: { productoId: string; imagenId: string }) {
  const router = useRouter();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reemplazar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!archivo) return;
    if (archivo.size > LIMITE_IMAGEN) {
      setError("La imagen supera 8 MB.");
      return;
    }
    setEnviando(true);
    setError(null);
    const resultado = await enviar(
      `/api/admin/muestras?producto=${productoId}&imagen=${imagenId}`,
      archivo,
    );
    setEnviando(false);
    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }
    setArchivo(null);
    router.refresh();
  }

  return (
    <form onSubmit={reemplazar} className="flex flex-wrap items-center gap-2">
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="text-xs"
        onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
      />
      <button
        type="submit"
        disabled={!archivo || enviando}
        className="rounded-full px-3 py-1 ring-1 ring-black/10 disabled:opacity-50"
      >
        {enviando ? "Reemplazando…" : "Reemplazar"}
      </button>
      {error && <p className="w-full text-xs text-red-800">{error}</p>}
    </form>
  );
}

/** Sube un PDF limpio como nueva versión vigente (bucket privado). */
export function SubidaArchivo({ productoId }: { productoId: string }) {
  const router = useRouter();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function subir(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!archivo) return;
    if (archivo.size > LIMITE_PDF) {
      setError("El PDF supera el límite de 90 MB.");
      return;
    }
    setEnviando(true);
    setError(null);
    setMensaje(null);
    const resultado = await enviar(
      `/api/admin/archivo?producto=${productoId}&nombre=${encodeURIComponent(archivo.name)}`,
      archivo,
    );
    setEnviando(false);
    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }
    setMensaje("Archivo actualizado. Las compras anteriores conservan su versión.");
    setArchivo(null);
    router.refresh();
  }

  return (
    <form onSubmit={subir} className="flex flex-wrap items-end gap-3">
      <label className="text-sm">
        Nuevo PDF limpio (sin marca de agua)
        <input
          type="file"
          accept="application/pdf"
          className="mt-1 block text-sm"
          onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
        />
      </label>
      <button
        type="submit"
        disabled={!archivo || enviando}
        className="rounded-full bg-white px-4 py-2 ring-1 ring-black/10 disabled:opacity-50"
      >
        {enviando ? "Subiendo…" : "Subir como nueva versión"}
      </button>
      {mensaje && <p className="w-full text-sm text-[var(--color-oliva)]">{mensaje}</p>}
      {error && <p className="w-full text-sm text-red-800">{error}</p>}
    </form>
  );
}

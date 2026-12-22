"use client";

import { useEffect, useRef, useState, type MouseEvent, type TouchEvent } from "react";
import { indiceVecino } from "@/lib/galeria/orden";

export type GalleryImage = { id: string; url: string; alt: string };

/**
 * Galería tipo marketplace: imagen principal, miniaturas, cambio de imagen (flechas, miniaturas,
 * deslizar), ampliación al pasar el cursor o hacer clic, y pantalla completa con teclado.
 * Las imágenes son muestras con marca de agua; nunca son el archivo de entrega.
 */
export function ProductGallery({ images, fallbackName }: { images: GalleryImage[]; fallbackName: string }) {
  const [indice, setIndice] = useState(0);
  const [ampliada, setAmpliada] = useState(false);
  const [origen, setOrigen] = useState({ x: 50, y: 50 });
  const [pantallaCompleta, setPantallaCompleta] = useState(false);
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const inicioX = useRef<number | null>(null);
  const total = images.length;

  useEffect(() => {
    const dialogo = dialogoRef.current;
    if (!dialogo) return;
    if (pantallaCompleta && !dialogo.open) dialogo.showModal();
    if (!pantallaCompleta && dialogo.open) dialogo.close();
  }, [pantallaCompleta]);

  if (total === 0) {
    return (
      <div className="flex aspect-[4/3] w-full items-center justify-center rounded-3xl bg-[var(--color-salvia)] text-6xl font-semibold text-white">
        {fallbackName.charAt(0).toUpperCase()}
      </div>
    );
  }

  const actual = images[indice];
  const mover = (delta: number) => setIndice((i) => indiceVecino(i, total, delta));

  const onTouchStart = (e: TouchEvent) => {
    inicioX.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (inicioX.current === null) return;
    const dx = e.changedTouches[0].clientX - inicioX.current;
    inicioX.current = null;
    if (Math.abs(dx) > 40) mover(dx < 0 ? 1 : -1);
  };

  const onMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!ampliada) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setOrigen({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  };

  return (
    <div className="space-y-3">
      <div
        className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onMouseMove={onMouseMove}
      >
        <img
          src={actual.url}
          alt={actual.alt || fallbackName}
          className="h-full w-full object-contain transition-transform duration-200"
          style={{
            transform: ampliada ? "scale(2)" : "scale(1)",
            transformOrigin: `${origen.x}% ${origen.y}%`,
            cursor: ampliada ? "zoom-out" : "zoom-in",
          }}
          onClick={() => setAmpliada((v) => !v)}
        />

        {total > 1 && (
          <>
            <button type="button" aria-label="Imagen anterior" onClick={() => mover(-1)}
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 px-3 py-2 shadow">
              ‹
            </button>
            <button type="button" aria-label="Imagen siguiente" onClick={() => mover(1)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 px-3 py-2 shadow">
              ›
            </button>
          </>
        )}

        <button type="button" onClick={() => setPantallaCompleta(true)}
          className="absolute bottom-3 right-3 rounded-full bg-white/90 px-3 py-1 text-sm shadow">
          Pantalla completa
        </button>
        <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs">
          {indice + 1} / {total}
        </span>
      </div>

      {total > 1 && (
        <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="Miniaturas">
          {images.map((imagen, i) => (
            <li key={imagen.id}>
              <button
                type="button"
                aria-label={`Ver imagen ${i + 1}`}
                aria-current={i === indice}
                onClick={() => setIndice(i)}
                className={`h-16 w-20 overflow-hidden rounded-xl bg-white ring-2 ${
                  i === indice ? "ring-[var(--color-oliva)]" : "ring-transparent"
                }`}
              >
                <img src={imagen.url} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <dialog
        ref={dialogoRef}
        onClose={() => setPantallaCompleta(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") mover(-1);
          if (e.key === "ArrowRight") mover(1);
        }}
        className="m-0 h-screen max-h-none w-screen max-w-none bg-black/95 p-0 text-white backdrop:bg-black/90"
      >
        <div className="flex h-full flex-col items-center justify-center p-4">
          <div className="absolute right-4 top-4 flex gap-2">
            <span className="rounded-full bg-white/10 px-3 py-1 text-sm">{indice + 1} / {total}</span>
            <button type="button" onClick={() => setPantallaCompleta(false)}
              className="rounded-full bg-white/20 px-4 py-1 text-sm">
              Cerrar
            </button>
          </div>
          <img src={actual.url} alt={actual.alt || fallbackName} className="max-h-[85vh] max-w-full object-contain" />
          {total > 1 && (
            <div className="mt-4 flex gap-4">
              <button type="button" onClick={() => mover(-1)} className="rounded-full bg-white/20 px-5 py-2">‹ Anterior</button>
              <button type="button" onClick={() => mover(1)} className="rounded-full bg-white/20 px-5 py-2">Siguiente ›</button>
            </div>
          )}
        </div>
      </dialog>
    </div>
  );
}

// Validación de archivos por firma binaria (no por extensión ni por el tipo que declara el navegador).
// Sin dependencias: funciona en Workers y en Node.

export const LIMITE_IMAGEN_BYTES = 8 * 1024 * 1024;   // 8 MB por imagen de muestra
export const LIMITE_PDF_BYTES = 90 * 1024 * 1024;     // por debajo del límite de 100 MB de Workers Free
export const MAX_IMAGENES_POR_ENVIO = 30;

export type TipoImagen = {
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
};

export function detectarImagen(bytes: Uint8Array): TipoImagen | null {
  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= 8 && png.every((b, i) => bytes[i] === b)) {
    return { mime: "image/png", ext: "png" };
  }
  // WebP: "RIFF" .... "WEBP"
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export function esPdf(bytes: Uint8Array): boolean {
  return bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
}

/** Clave de muestra en el bucket público. Solo se genera con UUID del servidor. */
export function claveMuestra(productId: string, uuid: string, ext: TipoImagen["ext"]): string {
  return `muestras/${productId}/${uuid}.${ext}`;
}

/** Clave del archivo limpio en el bucket PRIVADO. */
export function claveArchivo(productId: string, uuid: string): string {
  return `archivos/${productId}/${uuid}.pdf`;
}

/** Quita rutas y caracteres de control del nombre original. */
export function nombreSeguro(nombre: string): string {
  const base = nombre.split(/[\\/]/).pop() ?? "archivo";
  // eslint-disable-next-line no-control-regex
  const limpio = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (limpio || "archivo").slice(0, 180);
}

// Verificación de la firma de los webhooks de Mercado Pago (x-signature).
// Manifiesto: "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" firmado con HMAC-SHA256.
// Solo usa Web Crypto: funciona en Workers y en Node, y se prueba con node --test.

const TOLERANCIA_MS = 10 * 60 * 1000;

function leerCabecera(firma: string): { ts: string; v1: string } | null {
  const partes = new Map<string, string>();
  for (const parte of firma.split(",")) {
    const [clave, ...resto] = parte.split("=");
    if (clave && resto.length > 0) partes.set(clave.trim(), resto.join("=").trim());
  }
  const ts = partes.get("ts");
  const v1 = partes.get("v1");
  return ts && v1 ? { ts, v1 } : null;
}

function aMilisegundos(ts: string): number | null {
  if (!/^\d{1,16}$/.test(ts)) return null;
  const numero = Number(ts);
  // Mercado Pago puede enviar segundos o milisegundos: se distingue por la magnitud.
  return numero < 1e12 ? numero * 1000 : numero;
}

function comparacionSegura(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diferencia = 0;
  for (let i = 0; i < a.length; i++) diferencia |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferencia === 0;
}

export async function verificarFirma(params: {
  firma: string | null;
  requestId: string | null;
  dataId: string | null;
  secreto: string;
  ahora?: number;
}): Promise<boolean> {
  const { firma, requestId, dataId, secreto } = params;
  if (!firma || !requestId || !dataId || !secreto) return false;

  const cabecera = leerCabecera(firma);
  if (!cabecera) return false;

  const milisegundos = aMilisegundos(cabecera.ts);
  const ahora = params.ahora ?? Date.now();
  if (milisegundos === null || Math.abs(ahora - milisegundos) > TOLERANCIA_MS) return false;

  // Si el id es alfanumérico, Mercado Pago lo firma en minúsculas.
  const idFirmado = /^[0-9A-Za-z]+$/.test(dataId) ? dataId.toLowerCase() : dataId;
  const manifiesto = `id:${idFirmado};request-id:${requestId};ts:${cabecera.ts};`;

  const clave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secreto),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const firmaBytes = await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(manifiesto));
  const esperada = Array.from(new Uint8Array(firmaBytes), (b) => b.toString(16).padStart(2, "0")).join("");

  return comparacionSegura(esperada, cabecera.v1.toLowerCase());
}

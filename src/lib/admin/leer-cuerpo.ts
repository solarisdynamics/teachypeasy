// Lectura acotada del cuerpo binario de una solicitud.
// - Exige Content-Length: así se reserva el tamaño exacto una sola vez (una copia en memoria).
// - Nunca acepta más bytes de los declarados ni más del límite, aunque el cliente mienta.
// Sin dependencias: se prueba con node --test.

export type CuerpoLeido =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; status: number; error: string };

export async function leerCuerpo(request: Request, limite: number): Promise<CuerpoLeido> {
  const declarado = request.headers.get("content-length");
  if (declarado === null) {
    return { ok: false, status: 411, error: "Falta el encabezado Content-Length." };
  }

  const tamano = Number(declarado);
  if (!Number.isSafeInteger(tamano) || tamano <= 0) {
    return { ok: false, status: 400, error: "Tamaño del archivo no válido." };
  }
  if (tamano > limite) {
    return { ok: false, status: 413, error: "El archivo supera el tamaño permitido." };
  }
  if (!request.body) {
    return { ok: false, status: 400, error: "La solicitud no tiene contenido." };
  }

  const bytes = new Uint8Array(tamano);
  const reader = request.body.getReader();
  let recibido = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (recibido + value.byteLength > tamano) {
      await reader.cancel();
      return { ok: false, status: 400, error: "El contenido no coincide con Content-Length." };
    }
    bytes.set(value, recibido);
    recibido += value.byteLength;
  }

  if (recibido !== tamano) {
    return { ok: false, status: 400, error: "La transferencia quedó incompleta." };
  }
  return { ok: true, bytes };
}

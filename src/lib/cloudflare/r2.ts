import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Acceso a los buckets R2 desde el Worker.
 * PORTADAS: público (muestras con marca de agua).
 * PRIVADO: nunca se expone por URL; solo se lee tras confirmar el pago.
 */
export async function getBuckets(): Promise<{ portadas: R2Bucket; privado: R2Bucket }> {
  const { env } = await getCloudflareContext({ async: true });
  return { portadas: env.PORTADAS, privado: env.PRIVADO };
}

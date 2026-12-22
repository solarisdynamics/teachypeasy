import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin-client";

export async function permitirIntentoPublico(
  tipo: "checkout" | "reclamo",
  limite: number,
  ventanaSegundos: number
): Promise<boolean> {
  try {
    const h = await headers();
    const ip = h.get("cf-connecting-ip");

    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!ip || !secret) return false;

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    const firma = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(`${tipo}:${ip}`)
    );

    const hash = Array.from(new Uint8Array(firma))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    const db: any = createAdminClient();
    const { data, error } = await db.rpc("registrar_intento_publico", {
      p_rate_key: `${tipo}:${hash}`,
      p_limite: limite,
      p_ventana_segundos: ventanaSegundos,
    });

    if (error) {
      console.error("Error de rate limit:", error.message);
      return false;
    }

    return data === true;
  } catch (err) {
    console.error("No se pudo verificar el límite de intentos:", err);
    return false;
  }
}

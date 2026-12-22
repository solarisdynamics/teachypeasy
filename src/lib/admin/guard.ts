import { getAdminSession } from "@/lib/auth/admin";

type SesionAdmin = NonNullable<Awaited<ReturnType<typeof getAdminSession>>>;

/**
 * Autorización para las rutas de subida. No son Server Actions, así que no tienen la
 * verificación de origen que Next aplica a las acciones; se hace aquí:
 *  1) El origen de la solicitud debe ser este mismo sitio (defensa frente a CSRF).
 *  2) Debe haber sesión válida y el usuario debe estar en admin_users (is_admin()).
 * Devuelve la sesión, o una Response con el error.
 */
export async function autorizarSubida(request: Request): Promise<SesionAdmin | Response> {
  const origen = request.headers.get("origin");
  if (origen !== new URL(request.url).origin) {
    return Response.json({ error: "Origen no permitido." }, { status: 403 });
  }

  const sesion = await getAdminSession();
  if (!sesion) {
    return Response.json({ error: "Se requiere una sesión de administración." }, { status: 401 });
  }
  return sesion;
}

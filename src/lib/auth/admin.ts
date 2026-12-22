import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server-client";

/** Devuelve el cliente con sesión y el usuario si es administrador; si no, null. */
export async function getAdminSession() {
  const supabase = await createServerSupabase();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return null;

  const { data: isAdmin, error } = await supabase.rpc("is_admin");
  if (error || !isAdmin) return null;

  return { supabase, user: userData.user };
}

/** Para páginas y acciones de administración: redirige al acceso si no hay sesión admin. */
export async function requireAdmin() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/acceso");
  return session;
}

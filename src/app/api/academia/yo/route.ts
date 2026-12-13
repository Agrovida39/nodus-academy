import { responder } from "@/server/http.ts";
import { esAdmin, exigirUsuario } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Quién es el usuario de la sesión y si es súper admin (lo decide el servidor con la lista de correos autorizados).
export const GET = (req: Request) =>
  responder(async () => {
    const u = await exigirUsuario(req);
    return { email: u.email, admin: esAdmin(u) };
  });

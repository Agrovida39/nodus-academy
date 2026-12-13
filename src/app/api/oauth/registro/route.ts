import { base } from "@/server/base.ts";
import { registrarCliente } from "@/server/oauth.ts";
import { leer, oauth, opciones } from "../cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Registro automático de la app de Claude (RFC 7591). Registrarse no da acceso: eso lo decide el súper admin.
export const POST = async (req: Request) => {
  const d = await leer(req);
  return oauth(() => registrarCliente(base(), d), 201);
};
export const OPTIONS = opciones;

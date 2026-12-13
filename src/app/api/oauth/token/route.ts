import { base } from "@/server/base.ts";
import { token } from "@/server/oauth.ts";
import { leer, oauth, opciones } from "../cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Cambia el código de un solo uso (con su verificador PKCE) por la llave del conector.
export const POST = async (req: Request) => {
  const d = await leer(req);
  return oauth(() => token(base(), d));
};
export const OPTIONS = opciones;

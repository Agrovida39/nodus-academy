import { base } from "@/server/base.ts";
import { responder } from "@/server/http.ts";
import { verCliente } from "@/server/oauth.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Para la página «Conectar»: el nombre de la app que pide acceso y a dónde vuelve.
export const GET = (req: Request) =>
  responder(async () => {
    const q = new URL(req.url).searchParams;
    return verCliente(base(), q.get("client_id"), q.get("redirect_uri"));
  });

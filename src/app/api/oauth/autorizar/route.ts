import { base } from "@/server/base.ts";
import { cuerpo, responder } from "@/server/http.ts";
import { autorizar } from "@/server/oauth.ts";
import { exigirAdmin } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// El súper admin oprimió «Permitir»: devuelve la dirección de regreso a Claude con el código de un solo uso.
export const POST = (req: Request) =>
  responder(async () => {
    const u = await exigirAdmin(req);
    return autorizar(base(), u.uid, await cuerpo(req));
  }, {}, { detalle: true });

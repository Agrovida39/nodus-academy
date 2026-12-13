import { base } from "@/server/base.ts";
import { revisarConexiones } from "@/server/conexiones.ts";
import { responder } from "@/server/http.ts";
import { exigirAdmin } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Estado de OpenAI, ElevenLabs, Magnific, APIMart, Bunny y la fábrica de video (sin mostrar ninguna llave).
export const GET = (req: Request) =>
  responder(async () => {
    await exigirAdmin(req);
    return revisarConexiones(base());
  }, {}, { detalle: true });

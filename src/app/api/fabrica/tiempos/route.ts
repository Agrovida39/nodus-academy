import { exigirFabrica, tiempos } from "@/server/fabrica.ts";
import { responder } from "@/server/http.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// La fábrica manda el mp3 de una escena y recibe el tiempo de cada palabra.
export const POST = (req: Request) =>
  responder(async () => {
    await exigirFabrica(req);
    return tiempos(await req.arrayBuffer());
  });

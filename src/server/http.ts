// Respuestas de la API de la academia: los errores con mensaje para la persona salen como { error, ...datos }.
import { ErrorAcademia } from "./reglas.ts";

export const SITIO = (process.env.NODUS_SITIO || "https://nodus-academy.netlify.app").replace(/\/$/, "");

export async function responder(hacer: () => Promise<unknown>, cabeceras: Record<string, string> = {}): Promise<Response> {
  try {
    return Response.json(await hacer(), { headers: { "cache-control": "no-store", ...cabeceras } });
  } catch (e) {
    if (e instanceof ErrorAcademia) return Response.json({ error: e.message, ...(e.datos ?? {}) }, { status: e.estado, headers: { "cache-control": "no-store" } });
    console.error("[academia]", e);
    return Response.json({ error: "Algo falló de nuestro lado. Intenta de nuevo en un momento." }, { status: 500, headers: { "cache-control": "no-store" } });
  }
}

export async function cuerpo(req: Request): Promise<Record<string, unknown>> {
  const d = (await req.json().catch(() => null)) as unknown;
  if (!d || typeof d !== "object" || Array.isArray(d)) throw new ErrorAcademia("La solicitud no se entiende.");
  return d as Record<string, unknown>;
}

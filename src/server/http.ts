// Respuestas de la API de la academia: los errores con mensaje para la persona salen como { error, ...datos }.
import { ErrorAcademia } from "./reglas.ts";

export const SITIO = (process.env.NODUS_SITIO || "https://nodus-academy.netlify.app").replace(/\/$/, "");

/** Texto corto del error técnico (código y mensaje), sin datos de la petición. */
export function detalleDe(e: unknown): string {
  const x = e as { code?: unknown; message?: unknown };
  return `${x?.code !== undefined ? `${String(x.code)} ` : ""}${typeof x?.message === "string" ? x.message : String(e)}`.slice(0, 300);
}

/**
 * `detalle`: solo en las rutas del súper admin (que ya comprobaron el permiso antes de tocar la base). Así el panel
 * muestra la causa real de una falla en vez de un mensaje genérico.
 */
export async function responder(hacer: () => Promise<unknown>, cabeceras: Record<string, string> = {}, o: { detalle?: boolean } = {}): Promise<Response> {
  try {
    return Response.json(await hacer(), { headers: { "cache-control": "no-store", ...cabeceras } });
  } catch (e) {
    if (e instanceof ErrorAcademia) return Response.json({ error: e.message, ...(e.datos ?? {}) }, { status: e.estado, headers: { "cache-control": "no-store" } });
    console.error("[academia]", e);
    return Response.json(
      { error: "Algo falló de nuestro lado. Intenta de nuevo en un momento.", ...(o.detalle ? { detalle: detalleDe(e) } : {}) },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}

export async function cuerpo(req: Request): Promise<Record<string, unknown>> {
  const d = (await req.json().catch(() => null)) as unknown;
  if (!d || typeof d !== "object" || Array.isArray(d)) throw new ErrorAcademia("La solicitud no se entiende.");
  return d as Record<string, unknown>;
}

import { ErrorOAuth } from "@/server/oauth.ts";
import { ErrorAcademia } from "@/server/reglas.ts";

export const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, authorization", "cache-control": "no-store" };
export const opciones = () => new Response(null, { status: 204, headers: CORS });

/** Lee el cuerpo como formulario (lo normal en OAuth) o como JSON. */
export async function leer(req: Request): Promise<Record<string, unknown>> {
  const tipo = req.headers.get("content-type") ?? "";
  if (tipo.includes("application/json")) return ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  return Object.fromEntries(new URLSearchParams(await req.text()));
}

export async function oauth(hacer: () => Promise<unknown>, estado = 200): Promise<Response> {
  try {
    return Response.json(await hacer(), { status: estado, headers: CORS });
  } catch (e) {
    if (e instanceof ErrorOAuth) return Response.json({ error: e.codigo, error_description: e.message }, { status: e.estado, headers: CORS });
    if (e instanceof ErrorAcademia) return Response.json({ error: "invalid_request", error_description: e.message }, { status: e.estado, headers: CORS });
    console.error("[oauth]", e);
    return Response.json({ error: "server_error", error_description: "Algo falló de nuestro lado." }, { status: 500, headers: CORS });
  }
}

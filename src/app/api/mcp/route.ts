import { base, hayBase } from "@/server/base.ts";
import { comprobarLlave, llaveCeleste, llaveDe } from "@/server/llaves.ts";
import { atender, fallo, type Rpc } from "@/server/mcp.ts";
import { avisoOAuth } from "@/server/oauth.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Conector de Claude (MCP por HTTP, sin sesión). Entra con una llave creada en el súper admin → pestaña «Claude»,
// en la cabecera `X-Nodus-Key` o como `Authorization: Bearer nds_…`. Celeste usa `Authorization: Bearer <CLAUDE_CELESTE_KEY>`
// y solo puede leer cifras. Nunca se comparten llaves por chat. Sin llave
// responde 401 con la dirección del inicio de sesión (OAuth): así la app de Claude se conecta sin llave en la URL.
export async function POST(req: Request) {
  if (!hayBase()) return Response.json(fail503(), { status: 503 });
  const db = base();
  // Celeste entra con su propia llave (CLAUDE_CELESTE_KEY, solo lectura); las demás, con una llave del súper admin.
  const quien = llaveCeleste(req) ?? (await comprobarLlave(db, llaveDe(req)).catch(() => null));
  if (!quien) return Response.json(fallo(null, -32001, "Falta una llave válida de Nodus (créala en el súper admin → Claude)."), { status: 401, headers: { "www-authenticate": avisoOAuth() } });
  const cuerpo = (await req.json().catch(() => null)) as Rpc | Rpc[] | null;
  if (!cuerpo || typeof cuerpo !== "object") return Response.json(fallo(null, -32700, "JSON inválido."), { status: 400 });
  const lista = Array.isArray(cuerpo) ? cuerpo.slice(0, 20) : [cuerpo];
  const salida = [];
  for (const m of lista) if (m && m.id !== undefined && m.id !== null) salida.push(await atender(db, m, quien));
  // Solo avisos (p. ej. notifications/initialized): sin respuesta.
  if (!salida.length) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(cuerpo) ? salida : salida[0], { headers: { "cache-control": "no-store" } });
}

// Este conector no abre un canal de eventos.
export const GET = () => new Response("Usa POST con JSON-RPC (MCP).", { status: 405, headers: { allow: "POST" } });

const fail503 = () => fallo(null, -32002, "La academia todavía no está conectada a su base de datos.");

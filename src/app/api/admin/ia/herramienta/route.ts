import { base } from "@/server/base.ts";
import { fabricaGitHub } from "@/server/fabrica.ts";
import { cuerpo, responder } from "@/server/http.ts";
import { resolverHerramienta } from "@/server/ia.ts";
import { GENERAL } from "@/server/estudio.ts";
import { exigirAdmin } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST { proyecto, llamada, decision?: "si" | "no" } → { estado: "confirmar", resumen, costo } o { estado: "hecho", ok, resultado }.
export const POST = (req: Request) =>
  responder(async () => {
    await exigirAdmin(req);
    const b = await cuerpo(req);
    const p = typeof b.proyecto === "string" && /^[\w-]{1,60}$/.test(b.proyecto) ? b.proyecto : GENERAL;
    return resolverHerramienta(base(), p, b.llamada, b.decision, fabricaGitHub());
  }, {}, { detalle: true });

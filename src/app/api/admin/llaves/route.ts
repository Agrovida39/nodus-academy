import { base } from "@/server/base.ts";
import { cuerpo, responder } from "@/server/http.ts";
import { crearLlave, listarLlaves, revocarLlave } from "@/server/llaves.ts";
import { ErrorAcademia } from "@/server/reglas.ts";
import { exigirAdmin } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Llaves del conector de Claude, solo para el súper admin. La llave completa sale una sola vez, al crearla.
export const GET = (req: Request) =>
  responder(async () => {
    await exigirAdmin(req);
    return { llaves: await listarLlaves(base()) };
  }, {}, { detalle: true });

// POST { accion: "crear", nombre } | { accion: "revocar", id }
export const POST = (req: Request) =>
  responder(async () => {
    const u = await exigirAdmin(req);
    const b = await cuerpo(req);
    if (b.accion === "crear") return crearLlave(base(), b.nombre, u.uid);
    if (b.accion === "revocar") return revocarLlave(base(), b.id);
    throw new ErrorAcademia("Acción inválida.");
  }, {}, { detalle: true });

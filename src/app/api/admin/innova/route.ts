import { base } from "@/server/base.ts";
import { cuerpo, responder } from "@/server/http.ts";
import { publicarEnInnova, quitarDeInnova } from "@/server/innova.ts";
import { ErrorAcademia } from "@/server/reglas.ts";
import { exigirAdmin } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST { proyecto, clase, accion: "publicar" | "quitar", modulo?, video?, vertical? }: los botones del Estudio.
export const POST = (req: Request) =>
  responder(async () => {
    await exigirAdmin(req);
    const b = await cuerpo(req);
    const p = typeof b.proyecto === "string" && /^[\w-]{1,60}$/.test(b.proyecto) ? b.proyecto : "";
    if (!p) throw new ErrorAcademia("Falta el proyecto.");
    if (b.accion === "publicar") return publicarEnInnova(base(), p, b);
    if (b.accion === "quitar") return quitarDeInnova(base(), p, b.clase);
    throw new ErrorAcademia("Acción inválida.");
  }, {}, { detalle: true });

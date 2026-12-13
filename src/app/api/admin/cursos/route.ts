import { cambiarEstado, cursosAdmin, guardarCurso } from "@/server/academia.ts";
import { base } from "@/server/base.ts";
import { cuerpo, responder } from "@/server/http.ts";
import { ErrorAcademia } from "@/server/reglas.ts";
import { exigirAdmin } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Cursos del súper admin: todos (publicados y borradores) con los enlaces de sus videos.
export const GET = (req: Request) =>
  responder(async () => {
    await exigirAdmin(req);
    return { cursos: await cursosAdmin(base()) };
  }, {}, { detalle: true });

export const POST = (req: Request) =>
  responder(async () => {
    await exigirAdmin(req);
    const b = await cuerpo(req);
    if (b.accion === "guardar") return guardarCurso(base(), typeof b.id === "string" && b.id ? b.id : null, b.curso);
    if (b.accion === "estado" && typeof b.id === "string" && (b.estado === "publicado" || b.estado === "borrador")) return cambiarEstado(base(), b.id, b.estado);
    throw new ErrorAcademia("Acción inválida.");
  }, {}, { detalle: true });

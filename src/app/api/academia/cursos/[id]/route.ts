import { aula, comprar, inscribir, leccion, marcarVista } from "@/server/academia.ts";
import { base } from "@/server/base.ts";
import { cuerpo, responder } from "@/server/http.ts";
import { practicaDe, responder as responderPractica } from "@/server/practica.ts";
import { ErrorAcademia } from "@/server/reglas.ts";
import { exigirUsuario, usuarioDe } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ruta = { params: Promise<{ id: string }> };

// Temario con lo que el estudiante tiene desbloqueado; con ?leccion= entrega el video (solo si puede verlo) y con
// ?practica= las preguntas de práctica de esa clase (sin la respuesta).
export const GET = (req: Request, { params }: Ruta) =>
  responder(async () => {
    const { id } = await params;
    const practica = new URL(req.url).searchParams.get("practica");
    if (practica) return practicaDe(base(), await exigirUsuario(req), id, practica);
    const leccionId = new URL(req.url).searchParams.get("leccion");
    if (leccionId) return leccion(base(), id, leccionId, await exigirUsuario(req));
    return aula(base(), id, await usuarioDe(req));
  });

export const POST = (req: Request, { params }: Ruta) =>
  responder(async () => {
    const u = await exigirUsuario(req);
    const { id } = await params;
    const b = await cuerpo(req);
    if (b.action === "pagar-saldo") {
      // Los cursos se compran completos: no se aceptan módulos sueltos.
      if (b.modules !== undefined && b.modules !== null) throw new ErrorAcademia("Los cursos se compran completos.");
      return comprar(base(), u, id, null);
    }
    if (b.action === "inscribir") return inscribir(base(), u, id);
    if (b.action === "practica" && typeof b.lessonId === "string") return responderPractica(base(), u, id, b.lessonId, b.answers);
    if (b.action === "avance" && typeof b.lessonId === "string") return marcarVista(base(), u, id, b.lessonId, b.done !== false);
    throw new ErrorAcademia("Acción inválida.");
  });

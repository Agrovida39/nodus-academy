import { aula, comprar, inscribir, leccion, marcarVista } from "@/server/academia.ts";
import { base } from "@/server/base.ts";
import { cuerpo, responder } from "@/server/http.ts";
import { ErrorAcademia } from "@/server/reglas.ts";
import { exigirUsuario, usuarioDe } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ruta = { params: Promise<{ id: string }> };

// Temario con lo que el estudiante tiene desbloqueado; con ?leccion= entrega el video (solo si puede verlo).
export const GET = (req: Request, { params }: Ruta) =>
  responder(async () => {
    const { id } = await params;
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
      const modulos = b.modules === undefined || b.modules === null ? null : Array.isArray(b.modules) && b.modules.every((m) => typeof m === "string") ? (b.modules as string[]) : undefined;
      if (modulos === undefined) throw new ErrorAcademia("Elige el módulo que quieres desbloquear.");
      return comprar(base(), u, id, modulos);
    }
    if (b.action === "inscribir") return inscribir(base(), u, id);
    if (b.action === "avance" && typeof b.lessonId === "string") return marcarVista(base(), u, id, b.lessonId, b.done !== false);
    throw new ErrorAcademia("Acción inválida.");
  });

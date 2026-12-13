import { bunnyConectado, estadosBunny, prepararSubida } from "@/server/bunny.ts";
import { cuerpo, responder } from "@/server/http.ts";
import { ErrorAcademia } from "@/server/reglas.ts";
import { exigirAdmin } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Videos de los cursos en Bunny, solo para el súper admin.
// GET            → ¿Bunny está conectado?
// GET ?ids=a,b   → estado de esos videos (subiendo, procesando, listo, error) y su duración.
export const GET = (req: Request) =>
  responder(async () => {
    await exigirAdmin(req);
    const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    if (!ids.length) return { conectado: bunnyConectado() };
    return { conectado: true, estados: await estadosBunny(ids) };
  }, {}, { detalle: true });

// POST { accion: "subir", titulo } → crea el video en Bunny y devuelve la firma para subir el archivo desde el navegador.
export const POST = (req: Request) =>
  responder(async () => {
    await exigirAdmin(req);
    const b = await cuerpo(req);
    if (b.accion !== "subir") throw new ErrorAcademia("Acción inválida.");
    return prepararSubida(typeof b.titulo === "string" ? b.titulo.trim() : "");
  }, {}, { detalle: true });

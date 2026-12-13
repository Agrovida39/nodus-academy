import { base } from "@/server/base.ts";
import { responder } from "@/server/http.ts";
import { leerMensajes, limpiarAdjuntos, mensajeError, prepararTurno, vuelta, type Evento } from "@/server/ia.ts";
import { asegurarGeneral, crearProyecto, GENERAL, listarProyectos, verProyecto } from "@/server/estudio.ts";
import { ErrorAcademia } from "@/server/reglas.ts";
import { exigirAdmin } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_CUERPO = 5_500_000;
const idProyecto = (v: unknown) => (typeof v === "string" && /^[\w-]{1,60}$/.test(v) ? v : GENERAL);

// GET ?proyecto=<id>: los proyectos, el abierto y su conversación (sin los mensajes internos de herramientas).
export const GET = (req: Request) =>
  responder(async () => {
    await exigirAdmin(req);
    const db = base();
    await asegurarGeneral(db);
    const p = idProyecto(new URL(req.url).searchParams.get("proyecto"));
    const [proyectos, proyecto, mensajes] = await Promise.all([listarProyectos(db), verProyecto(db, p), leerMensajes(db, p, 80)]);
    return { proyectos, proyecto, mensajes, conIa: Boolean(process.env.OPENAI_API_KEY) };
  }, {}, { detalle: true });

// POST { proyecto, texto?, adjuntos? } → una vuelta del modelo en NDJSON. { accion: "crear_proyecto", titulo } crea uno.
export async function POST(req: Request) {
  let usuario;
  let b: Record<string, unknown>;
  try {
    usuario = await exigirAdmin(req);
    const crudo = await req.text();
    if (crudo.length > MAX_CUERPO) throw new ErrorAcademia("El mensaje pesa demasiado: adjunta menos archivos.", null, 413);
    b = JSON.parse(crudo || "{}") as Record<string, unknown>;
  } catch (e) {
    return responder(async () => {
      throw e instanceof SyntaxError ? new ErrorAcademia("La solicitud no se entiende.") : e;
    });
  }
  if (b.accion === "crear_proyecto") return responder(() => crearProyecto(base(), b.titulo, b.contexto), {}, { detalle: true });
  if (!process.env.OPENAI_API_KEY) return Response.json({ error: "Nodus IA todavía no está activada: falta OPENAI_API_KEY en Netlify." }, { status: 503 });
  const db = base();
  const p = idProyecto(b.proyecto);
  let conversacion;
  try {
    conversacion = await prepararTurno(db, p, b.texto, limpiarAdjuntos(b.adjuntos));
  } catch (e) {
    return responder(async () => {
      throw e;
    }, {}, { detalle: true });
  }
  const quien = { uid: usuario.uid, nombre: usuario.nombre };
  const flujo = new ReadableStream<Uint8Array>({
    async start(c) {
      const cod = new TextEncoder();
      const enviar = (e: Evento) => c.enqueue(cod.encode(JSON.stringify(e) + "\n"));
      try {
        await vuelta(db, p, conversacion, quien, enviar, req.signal);
      } catch (e) {
        if (!req.signal.aborted) {
          console.error("[ia]", e);
          enviar({ t: "error", message: mensajeError(e) });
        }
      } finally {
        c.close();
      }
    },
  });
  return new Response(flujo, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

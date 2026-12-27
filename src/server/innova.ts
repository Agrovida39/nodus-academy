// Tutoriales de INNOVA: las clases del proyecto «Innovaloft plataforma» que el súper admin publica en la Academia de
// innovaloft.com. Nodus guarda cuáles están publicadas y las muestra en /api/innova/tutoriales; INNOVA lee esa lista y
// la suma a su pestaña «Tutoriales». No hay llave compartida: la lista solo trae lo que ya es público.
import type { Firestore } from "firebase-admin/firestore";
import { bunny, type PlataformaVideo } from "./bunny.ts";
import { PROYECTOS, type Pensum } from "./estudio.ts";
import { ErrorAcademia } from "./reglas.ts";

export const TUTORIALES_INNOVA = "tutoriales_innova";
/** Los módulos de la pestaña «Tutoriales» de INNOVA (sus ids están en src/lib/academia/tutoriales.ts de ese repositorio). */
export const MODULOS_INNOVA: Record<string, string> = {
  bienvenida: "Bienvenida a INNOVA",
  comprador: "Soy comprador",
  constructor: "Soy constructor",
  proveedor: "Soy proveedor",
  agente: "Agente inmobiliario",
  trabaja: "Trabaja con nosotros",
  arquitecto: "Arquitecto",
  campanas: "Meta y campañas",
  ventas: "Ventas (CRM)",
  pagina: "Mi página web",
  whatsapp: "WhatsApp y Agentes IA",
  cartera: "Cartera y gastos",
};
export const esProyectoInnova = (titulo: string) => /innova/i.test(titulo);

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const GUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** «bunny:<guid>», el guid solo o el enlace del reproductor de Bunny → el guid; null si no es un video de Bunny. */
export function guidDe(v: unknown): string | null {
  const m = new RegExp(`^(?:bunny:|https://iframe\\.mediadelivery\\.net/(?:embed|play)/\\d{1,12}/)?(${GUID})(?:[?#].*)?$`, "i").exec(texto(v, 300));
  return m ? m[1].toLowerCase() : null;
}

/** Revisa todo lo que se publicaría, sin guardar nada. */
export async function prepararInnova(db: Firestore, proyecto: string, a: Record<string, unknown>, videos: PlataformaVideo = bunny) {
  const p = (await db.collection(PROYECTOS).doc(proyecto).get()).data();
  if (!p) throw new ErrorAcademia("Ese proyecto no existe.", null, 404);
  if (!esProyectoInnova(String(p.titulo ?? ""))) throw new ErrorAcademia("Solo se publican en INNOVA las clases de un proyecto de INNOVA.");
  const id = texto(a.clase, 40).toLowerCase();
  const enPensum = ((p.pensum ?? null) as Pensum | null)?.modulos.flatMap((m) => m.clases).find((c) => c.id === id);
  if (!enPensum) throw new ErrorAcademia(`La clase «${id}» no está en el pensum.`, null, 404);
  const ya = (await db.collection(TUTORIALES_INNOVA).doc(id).get()).data();
  if (ya && ya.proyecto !== proyecto) throw new ErrorAcademia(`Otro proyecto ya publicó en INNOVA una clase con el id «${id}»: cámbialo en el pensum.`);
  const modulo = texto(a.modulo, 40) || String(ya?.modulo ?? "");
  if (!Object.keys(MODULOS_INNOVA).includes(modulo)) throw new ErrorAcademia(`Escoge el módulo de INNOVA: ${Object.keys(MODULOS_INNOVA).join(", ")}.`);
  const clase = (await db.collection(PROYECTOS).doc(proyecto).collection("clases").doc(id).get()).data();
  const video = guidDe(a.video) ?? (texto(a.video, 300) ? null : (guidDe(clase?.video) ?? guidDe(ya?.video)));
  if (!video) throw new ErrorAcademia(texto(a.video, 300) ? "Ese enlace no es de un video de Bunny." : "Esa clase todavía no tiene video en Bunny.");
  let aviso: string | null = null;
  try {
    const e = videos.conectado() ? (await videos.estados([video]))[video] : null;
    if (e && e.estado !== "listo") throw new ErrorAcademia(e.estado === "error" ? "Ese video no está en Bunny o falló: súbelo de nuevo." : "Bunny todavía está procesando el video. Intenta en unos minutos.", { code: "video" });
    if (!e) aviso = "No se pudo comprobar el video: Bunny no está conectado.";
  } catch (e) {
    if (!(e instanceof ErrorAcademia) || (e.datos as { code?: string } | null)?.code === "video") throw e;
    aviso = `No se pudo comprobar el video: ${e.message}`;
  }
  return {
    aviso,
    datos: {
      proyecto,
      modulo,
      titulo: texto(a.titulo, 120) || String(ya?.titulo ?? "") || enPensum.titulo.slice(0, 120),
      objetivo: texto(a.objetivo, 300) || String(ya?.objetivo ?? "") || texto(enPensum.objetivo, 300),
      minutos: Math.max(1, Math.round(Number(clase?.segundos) / 60) || enPensum.minutos || 3),
      video,
      vertical: typeof a.vertical === "boolean" ? a.vertical : ya?.vertical === true,
    },
    id,
  };
}

export async function publicarEnInnova(db: Firestore, proyecto: string, a: Record<string, unknown>, videos: PlataformaVideo = bunny) {
  const { id, datos, aviso } = await prepararInnova(db, proyecto, a, videos);
  await db.collection(TUTORIALES_INNOVA).doc(id).set({ ...datos, publicadoMs: Date.now() });
  return { ok: true, clase: id, ...datos, ...(aviso ? { aviso } : {}), detalle: "Sale en la Academia de INNOVA en un minuto o dos." };
}

export async function quitarDeInnova(db: Firestore, proyecto: string, clase: unknown) {
  const id = texto(clase, 40).toLowerCase();
  const ref = db.collection(TUTORIALES_INNOVA).doc(id || "-");
  const d = (await ref.get()).data();
  if (!d || d.proyecto !== proyecto) throw new ErrorAcademia("Esa clase no está publicada en INNOVA desde este proyecto.", null, 404);
  await ref.delete();
  return { ok: true, clase: id };
}

/** Qué clases del proyecto están en INNOVA y en qué módulo. */
export async function publicadasDe(db: Firestore, proyecto: string): Promise<Record<string, string>> {
  const s = await db.collection(TUTORIALES_INNOVA).where("proyecto", "==", proyecto).get();
  return Object.fromEntries(s.docs.map((d) => [d.id, String(d.data().modulo)]));
}

/** Lo que lee INNOVA (público): nada del proyecto ni del guion. */
export async function tutorialesInnova(db: Firestore, biblioteca = (process.env.BUNNY_LIBRARY_ID || "").trim()) {
  if (!/^\d{1,12}$/.test(biblioteca)) throw new ErrorAcademia("Falta BUNNY_LIBRARY_ID en Netlify.", null, 503);
  const s = await db.collection(TUTORIALES_INNOVA).get();
  return {
    clases: s.docs.map((d) => {
      const x = d.data();
      return { id: d.id, modulo: x.modulo, titulo: x.titulo, objetivo: x.objetivo, minutos: x.minutos, video: `https://iframe.mediadelivery.net/embed/${biblioteca}/${x.video}`, vertical: x.vertical === true };
    }),
  };
}

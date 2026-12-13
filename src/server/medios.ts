// Imágenes de las clases: ilustraciones hechas con IA (crear_imagen) y fotos reales que la persona sube en el chat.
// Se guardan en la base (medios/{id}, hasta 900 KB) y se sirven en /api/medios/{id} para que la fábrica las baje.
// Cada una dice su origen («ia» o «real»): una ilustración nunca se presenta como foto real.
import { randomBytes } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import OpenAI from "openai";
import { SITIO } from "./http.ts";
const llaveOpenAI = () => (process.env.OPENAI_API_KEY || "").replace(/\s+/g, "").replace(/^["']|["']$/g, "");
import { ErrorAcademia } from "./reglas.ts";

export type Origen = "ia" | "real";
const MAX_BYTES = 900_000;
/** Tope de ilustraciones por día (todas las clases): frena un ciclo que se quede creando imágenes. */
export const MAX_IMAGENES_DIA = 80;
const TIPOS: Record<string, string> = { webp: "image/webp", jpeg: "image/jpeg", png: "image/png" };
const MODELOS = () => [process.env.OPENAI_IMAGE_MODEL, "gpt-image-2", "gpt-image-1.5", "gpt-image-1"].filter((m, i, a): m is string => Boolean(m) && a.indexOf(m) === i);

/** Estilo de la casa: todas las ilustraciones de Nodus se ven de la misma familia y sin letras (la IA las daña). */
export const ESTILO = "Ilustración editorial detallada y clara, estilo semirrealista limpio, luz natural, colores cálidos con acentos cian y violeta, fondo sin ruido. Sin texto, sin letras, sin números ni logos dentro de la imagen. Composición horizontal 16:9 con aire en la parte de arriba a la izquierda (ahí va un rótulo).";

/** Reconoce el formato por los primeros bytes (no por lo que diga quien la manda). */
export function formatoDe(b: Buffer): keyof typeof TIPOS | null {
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 8 && b.toString("hex", 0, 8) === "89504e470d0a1a0a") return "png";
  return null;
}

export const urlMedio = (id: string) => `${SITIO}/api/medios/${id}`;

export async function guardarMedio(db: Firestore, o: { datos: Buffer; origen: Origen; proyecto: string; nombre: string; descripcion?: string; modelo?: string }) {
  const formato = formatoDe(o.datos);
  if (!formato) throw new ErrorAcademia("La imagen tiene que ser JPG, PNG o WebP.");
  if (o.datos.length > MAX_BYTES) throw new ErrorAcademia("La imagen pesa más de 900 KB: mándala más liviana.");
  const id = randomBytes(12).toString("base64url");
  await db.collection("medios").doc(id).set({ datos: o.datos, tipo: TIPOS[formato], origen: o.origen, proyecto: o.proyecto, nombre: o.nombre.slice(0, 120), descripcion: (o.descripcion ?? "").slice(0, 1500), modelo: o.modelo ?? null, creadoMs: Date.now() });
  return { id, url: urlMedio(id), origen: o.origen, kb: Math.round(o.datos.length / 1000) };
}

export async function leerMedio(db: Firestore, id: string) {
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
  const d = (await db.collection("medios").doc(id).get()).data();
  if (!d?.datos) return null;
  return { datos: Buffer.from(d.datos as Uint8Array), tipo: String(d.tipo), origen: d.origen as Origen };
}

/** Las imágenes de una lista de enlaces que son nuestras y de origen IA (para marcarlas como ilustración). */
export async function origenDe(db: Firestore, url: string): Promise<Origen | null> {
  const m = new RegExp(`^${SITIO.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/api/medios/([A-Za-z0-9_-]{8,40})$`).exec(url);
  if (!m) return null;
  const d = (await db.collection("medios").doc(m[1]).get()).data();
  return d ? (d.origen as Origen) : null;
}

async function contarHoy(db: Firestore) {
  const ref = db.collection("consumo_ia").doc(`imagenes-${new Date().toISOString().slice(0, 10)}`);
  return db.runTransaction(async (t) => {
    const n = Number((await t.get(ref)).data()?.n) || 0;
    if (n >= MAX_IMAGENES_DIA) throw new ErrorAcademia(`Ya se crearon ${MAX_IMAGENES_DIA} ilustraciones hoy (el tope diario). Sigue mañana o sube fotos reales.`, null, 429);
    t.set(ref, { n: FieldValue.increment(1), actualizadoMs: Date.now() }, { merge: true });
    // El total del mes queda junto al consumo de tokens (lo muestra Conexiones).
    t.set(db.collection("consumo_ia").doc(new Date().toISOString().slice(0, 7)), { imagenes: FieldValue.increment(1), actualizadoMs: Date.now() }, { merge: true });
  });
}

type Imagenes = Pick<OpenAI, "images">;

/** Crea una ilustración con IA para una escena y la guarda. */
export async function crearImagen(db: Firestore, proyecto: string, descripcion: unknown, nombre: unknown, cliente?: Imagenes) {
  const que = typeof descripcion === "string" ? descripcion.trim().slice(0, 1500) : "";
  if (que.length < 15) throw new ErrorAcademia("Describe la imagen con detalle: qué se ve, dónde, quién y qué está pasando.");
  if (!cliente && !llaveOpenAI()) throw new ErrorAcademia("Las ilustraciones necesitan OPENAI_API_KEY en Netlify.", null, 503);
  await contarHoy(db);
  const oa = cliente ?? new OpenAI({ apiKey: llaveOpenAI(), timeout: 120_000, maxRetries: 1 });
  let ultimo: unknown = null;
  for (const modelo of MODELOS()) {
    try {
      const r = await oa.images.generate({ model: modelo, prompt: `${que}\n\nEstilo: ${ESTILO}`, size: "1536x1024", quality: "medium", output_format: "webp", output_compression: 82, n: 1 });
      const b64 = r.data?.[0]?.b64_json;
      if (!b64) throw new ErrorAcademia("La IA no devolvió la imagen: intenta de nuevo.", null, 502);
      const nom = typeof nombre === "string" && nombre.trim() ? nombre.trim() : que.slice(0, 60);
      return { ...(await guardarMedio(db, { datos: Buffer.from(b64, "base64"), origen: "ia", proyecto, nombre: nom, descripcion: que, modelo })), modelo };
    } catch (e) {
      // Si el modelo no existe en esta cuenta se prueba el siguiente; cualquier otro error se reporta.
      if (e instanceof OpenAI.APIError && (e.status === 404 || (e.status === 400 && /model/i.test(e.message)))) {
        ultimo = e;
        continue;
      }
      throw e instanceof ErrorAcademia ? e : new ErrorAcademia(`No se pudo crear la imagen: ${e instanceof Error ? e.message : "error"}`, null, 502);
    }
  }
  throw new ErrorAcademia(`Ningún modelo de imagen respondió en esta cuenta de OpenAI (${MODELOS().join(", ")}). ${ultimo instanceof Error ? ultimo.message : ""}`.trim(), null, 502);
}

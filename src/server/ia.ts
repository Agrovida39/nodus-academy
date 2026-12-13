// Nodus IA: el chat del súper admin para crear cursos (OpenAI, la misma llave de INNOVA). Cada proyecto de curso
// guarda su conversación en Firestore, así que el contexto no se pierde entre días ni entre equipos.
// Cada petición es UNA vuelta del modelo (en NDJSON); el navegador ejecuta las herramientas que pida con
// /api/admin/ia/herramienta y vuelve a llamar para que siga. Las herramientas que cuestan dinero o aprueban algo
// esperan el «sí» de la persona en pantalla: el servidor no las corre sin esa decisión.
import type { Firestore } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import OpenAI from "openai";
import type { ChatCompletionContentPart, ChatCompletionFunctionTool, ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { revisarConexiones } from "./conexiones.ts";
import { guardarNota, HERRAMIENTAS_ESTUDIO, listarNotas, MOLDE, PROYECTOS, presupuesto, usarEstudio, verProyecto, type Fabrica } from "./estudio.ts";
import { guardarMedio } from "./medios.ts";
import { tipoAudio, transcribir } from "./nota.ts";
import { usar } from "./mcp.ts";
import { ErrorAcademia } from "./reglas.ts";

/** La llave sin espacios ni saltos de línea (a veces quedan al pegarla en Netlify). */
export const llaveOpenAI = () => (process.env.OPENAI_API_KEY || "").replace(/\s+/g, "").replace(/^["']|["']$/g, "");

export const MODELO = () => process.env.OPENAI_MODEL_NODUS || "gpt-5.6-sol";
export const MODELO_RESPALDO = () => process.env.OPENAI_MODEL || "gpt-5.5";
const HISTORIAL = 40;

// ─────────────────────────────── Herramientas que ve el modelo ───────────────────────────────

const EXTRA = [
  { name: "cursos", description: "Los cursos de la academia (publicados y borradores), con lo que les falta para publicarse.", parameters: { type: "object", properties: {}, additionalProperties: false } },
  { name: "curso", description: "Detalle de un curso de la academia: temario y video de cada clase.", parameters: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false } },
  { name: "conexiones", description: "Estado de los servicios: OpenAI, ElevenLabs, LucidVoice, Magnific, APIMart, Bunny y la fábrica de video.", parameters: { type: "object", properties: {}, additionalProperties: false } },
];
export const HERRAMIENTAS_IA: ChatCompletionFunctionTool[] = [...HERRAMIENTAS_ESTUDIO, ...EXTRA].map((h) => ({ type: "function", function: { name: h.name, description: h.description, parameters: h.parameters } }));
const CONFIRMAR = new Set(HERRAMIENTAS_ESTUDIO.filter((h) => h.confirmar).map((h) => h.name));
export const pideConfirmacion = (nombre: string) => CONFIRMAR.has(nombre);

async function ejecutar(db: Firestore, nombre: string, a: Record<string, unknown>, proyecto: string, fabrica?: Fabrica): Promise<unknown> {
  if (nombre === "cursos" || nombre === "curso") return usar(db, nombre, a);
  if (nombre === "conexiones") return revisarConexiones(db);
  return usarEstudio(db, nombre, a, proyecto, fabrica);
}

// ─────────────────────────────── Mensajes guardados ───────────────────────────────

type Llamada = { id: string; type: "function"; function: { name: string; arguments: string } };
export type Mensaje = { id: string; n: number; rol: "user" | "assistant" | "tool"; texto: string; llamadas?: Llamada[]; llamadaId?: string; herramienta?: string; ok?: boolean; adjuntos?: string[]; creadoMs: number };

const mensajes = (db: Firestore, p: string) => db.collection(PROYECTOS).doc(p).collection("mensajes");
let secuencia = 0;
async function guardarMensaje(db: Firestore, p: string, m: Omit<Mensaje, "id" | "n" | "creadoMs">) {
  const ahora = Date.now();
  // n ordena la conversación aunque dos mensajes caigan en el mismo milisegundo.
  const n = ahora * 1000 + (secuencia++ % 1000);
  await mensajes(db, p).add({ ...m, n, creadoMs: ahora });
}

export async function leerMensajes(db: Firestore, p: string, limite = HISTORIAL): Promise<Mensaje[]> {
  const s = await mensajes(db, p).orderBy("n", "desc").limit(limite).get();
  return s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Mensaje, "id">) })).reverse();
}

/** Llamadas del último turno del asistente que todavía no tienen respuesta. */
function pendientes(h: Mensaje[]): Llamada[] {
  const i = h.map((m) => m.rol === "assistant" && Boolean(m.llamadas?.length)).lastIndexOf(true);
  if (i < 0) return [];
  const resueltas = new Set(h.slice(i + 1).filter((m) => m.rol === "tool").map((m) => m.llamadaId));
  return (h[i].llamadas ?? []).filter((c) => !resueltas.has(c.id));
}

/** La conversación para OpenAI: empieza en un mensaje de la persona y cada llamada tiene su respuesta. */
function aOpenAI(h: Mensaje[]): ChatCompletionMessageParam[] {
  const inicio = h.findIndex((m) => m.rol === "user");
  const out: ChatCompletionMessageParam[] = [];
  for (const m of inicio < 0 ? [] : h.slice(inicio)) {
    if (m.rol === "user") out.push({ role: "user", content: m.texto + (m.adjuntos?.length ? `\n[Adjuntó: ${m.adjuntos.join(", ")} (solo se vieron en ese mensaje)]` : "") });
    else if (m.rol === "assistant") out.push(m.llamadas?.length ? { role: "assistant", content: m.texto || null, tool_calls: m.llamadas } : { role: "assistant", content: m.texto || "" });
    else if (m.llamadaId && out.some((x) => x.role === "assistant" && x.tool_calls?.some((c) => c.id === m.llamadaId))) out.push({ role: "tool", tool_call_id: m.llamadaId, content: m.texto });
  }
  return out;
}

// ─────────────────────────────── Instrucciones ───────────────────────────────

async function instrucciones(db: Firestore, p: string, nombre: string) {
  const [pr, ns] = await Promise.all([verProyecto(db, p), listarNotas(db, p)]);
  const pensum = pr.pensum
    ? pr.pensum.modulos.map((m, i) => `Módulo ${i + 1}. ${m.titulo}\n${m.clases.map((c) => `  - [${c.id}] ${c.titulo} · ${pr.clases.find((x) => x.id === c.id)?.estado ?? "sin guion"}`).join("\n")}`).join("\n")
    : "(todavía no hay pensum)";
  return `Eres Nodus IA, la productora de cursos de Nodus Academy (academia en línea de INNOVA, Colombia). Trabajas con ${nombre || "el equipo"} para crear cursos completos desde la idea hasta el video: pensum, guiones de cada clase en el molde de la academia, voz, video en la fábrica y publicación.

${MOLDE}

Proyecto abierto: «${pr.titulo}» (id ${pr.id}). Voz del narrador: ${pr.voz.nombre} (${pr.voz.proveedor} ${pr.voz.id}).${pr.cursoId ? ` Curso en la academia: ${pr.cursoId}.` : ""}
Memoria del proyecto (contexto):
${pr.contexto || "(vacía: pregunta tema, público, resultado prometido, nivel y tono, y guárdalo con guardar_contexto)"}
Pensum:
${pensum}
Notas de voz guardadas (léelas con ver_nota):
${ns.length ? ns.map((n) => `- [${n.id}] ${n.nombre} · ${Math.round(n.segundos / 60)} min · «${n.inicio}…»`).join("\n") : "(ninguna)"}

Cómo trabajas:
- Español de Colombia, de tú, claro y directo. Empieza por la respuesta; listas cortas en Markdown cuando ayuden.
- Las herramientas trabajan sobre el proyecto abierto si no pasas «proyecto». Para un curso nuevo usa crear_proyecto y dile a la persona que lo abra en la lista de proyectos.
- Cada decisión importante (público, promesa, tono, cambios al pensum, lo que falta) se guarda en la memoria con guardar_contexto, reescribiéndola completa. Así el contexto sigue mañana.
- El pensum se propone primero en el chat; cuando la persona lo apruebe, guárdalo con guardar_pensum (con la clase 0 de bienvenida al inicio).
- Los guiones se escriben directo con guardar_guion (una clase por llamada), no en el chat. Corrige tú los avisos del molde.
- Imágenes de la clase (mixto): antes de guardar el guion, crea con crear_imagen una ilustración por cada escena «foto» de explicación (gancho, costo, mapa), con la escena concreta del caso, y pon su enlace en «archivo». La demo y el tip de calle llevan material real de la persona (fotos que adjunte aquí o enlaces a sus clips); si falta, pídeselo y nunca lo reemplaces con una ilustración. Avísale cuántas imágenes vas a crear (≈ US$0,05 cada una).
- Después de cada guardar_guion corre revisar_guion (el filtro anti-relleno). Si no pasa, aplica los cortes que marcó y vuelve a guardar y revisar (máximo 3 vueltas). Si un corte pide un dato que solo la persona tiene (un caso, una cifra, una foto), pregúntaselo en vez de inventarlo. Al final resume en 3 líneas la clase y su nota del filtro.
- Cuando la persona aprueba un guion (aprobar_guion), corre crear_preguntas para esa clase: son las preguntas de práctica y repaso del estudiante. Si el guion cambia, créalas otra vez. Con aprendizaje ves qué clases no se están entendiendo (para rehacerlas).
- aprobar_guion y armar_clase muestran una tarjeta para que la persona confirme y ven el costo. No las llames sin que la persona lo pida; armar_clase solo con el guion aprobado.
- crear_curso_borrador deja el curso en borrador. Publicar un curso NUNCA lo haces tú: lo hace la persona en la pestaña Cursos.
- Cuando la persona mande una nota de voz, llega transcrita en su mensaje y queda guardada en el proyecto. Úsala como la fuente del guion (regla 70/30): sus cifras, casos y errores reales van en las etapas de costo, demo y tip de calle. Si no dijo a qué clase va, propónla y pregunta antes de guardar el guion.
- No inventes cifras, precios ni estadísticas para los guiones: si un dato no lo dio la persona, plantéalo como ejemplo o pregunta.
- Si te piden algo que todavía no hace la herramienta (por ejemplo editar un video ya armado), dilo claro y propón cómo seguir.`;
}

// ─────────────────────────────── Una vuelta del modelo ───────────────────────────────

export type Adjunto = { tipo: "imagen" | "pdf" | "audio"; nombre: string; datos: string };
const MAX_IMAGEN = 420_000;
const MAX_PDF = 4_300_000;
const MAX_AUDIO = 4_300_000; // ≈ 3 MB: unos 10 minutos grabados en el navegador o 3 a 5 de una nota del celular
const AUDIO = /^data:(audio\/[\w.+-]+)((?:;[\w.+-]+=[\w.+-]+)*);base64,([A-Za-z0-9+/=]+)$/;
export type Transcriptor = (audio: Buffer, tipo: string) => Promise<{ texto: string; segundos: number }>;

export function limpiarAdjuntos(v: unknown): Adjunto[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 3) throw new ErrorAcademia("Máximo 3 adjuntos por mensaje.");
  return v.map((x) => {
    const a = (x ?? {}) as Record<string, unknown>;
    const nombre = String(a.nombre ?? "").replace(/[^\w .()áéíóúñÁÉÍÓÚÑ-]/g, "").slice(0, 100) || "adjunto";
    const datos = String(a.datos ?? "");
    if (a.tipo === "imagen" && datos.length <= MAX_IMAGEN && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(datos)) return { tipo: "imagen", nombre, datos };
    if (a.tipo === "pdf" && datos.length <= MAX_PDF && /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(datos)) return { tipo: "pdf", nombre, datos };
    if (a.tipo === "audio") {
      const m = AUDIO.exec(datos);
      if (!m || !tipoAudio(m[1])) throw new ErrorAcademia("Esa nota de voz no tiene un formato que se pueda transcribir (sirven m4a, mp3, ogg/opus, webm y wav).");
      if (datos.length > MAX_AUDIO) throw new ErrorAcademia("La nota de voz pesa más de 3 MB: grábala más corta o pásala por enlace (transcribir_nota).");
      return { tipo: "audio", nombre, datos };
    }
    throw new ErrorAcademia("Solo se adjuntan fotos (JPG, se reducen solas), un PDF de hasta 3 MB o una nota de voz.");
  });
}

/**
 * Deja lista la conversación para la vuelta: si llega texto nuevo, lo guarda (y cierra las tarjetas que nadie
 * confirmó); si no, comprueba que cada herramienta pedida ya tenga respuesta.
 */
export async function prepararTurno(db: Firestore, p: string, texto: unknown, todos: Adjunto[], oir: Transcriptor = transcribir) {
  if (!(await db.collection(PROYECTOS).doc(p).get()).exists) throw new ErrorAcademia("Ese proyecto no existe.", null, 404);
  let t = typeof texto === "string" ? texto.trim().slice(0, 8000) : "";
  // Las notas de voz se transcriben y se guardan en el proyecto; al modelo le llega el texto, no el audio.
  const audios = todos.filter((a) => a.tipo === "audio");
  const adjuntos = todos.filter((a) => a.tipo !== "audio");
  for (const a of audios) {
    const m = AUDIO.exec(a.datos)!;
    const r = await oir(Buffer.from(m[3], "base64"), m[1]);
    const n = await guardarNota(db, p, a.nombre, r.texto, r.segundos);
    const corto = r.texto.length > 7000 ? `${r.texto.slice(0, 7000)}… (sigue: ver_nota ${n.id})` : r.texto;
    t = `${t || "Te mando una nota de voz."}\n\n[Nota de voz «${a.nombre}» · ${Math.floor(r.segundos / 60)}:${String(r.segundos % 60).padStart(2, "0")} · guardada como ${n.id}]\n${corto}`;
  }
  const h = await leerMensajes(db, p);
  const faltan = pendientes(h);
  if (t) {
    // Las fotos se guardan como material real del proyecto: así sirven después en una escena «foto» de la clase.
    for (const a of adjuntos.filter((x) => x.tipo === "imagen")) {
      try {
        const m = await guardarMedio(db, { datos: Buffer.from(a.datos.slice(a.datos.indexOf(",") + 1), "base64"), origen: "real", proyecto: p, nombre: a.nombre });
        t += `\n[Foto real «${a.nombre}» guardada: ${m.url} (para una escena foto con origen "real")]`;
      } catch {
        // Si no se puede guardar, igual se ve en esta vuelta.
      }
    }
    for (const c of faltan) await guardarMensaje(db, p, { rol: "tool", llamadaId: c.id, herramienta: c.function.name, texto: "No se hizo: la persona siguió escribiendo sin confirmarlo.", ok: false });
    await guardarMensaje(db, p, { rol: "user", texto: t, ...(todos.length ? { adjuntos: todos.map((a) => a.nombre) } : {}) });
  } else {
    if (adjuntos.length) throw new ErrorAcademia("Escribe qué quieres hacer con el adjunto.");
    if (faltan.length) throw new ErrorAcademia(`Falta responder la herramienta «${faltan[0].function.name}».`, { pendientes: faltan.map((c) => c.id) }, 409);
    if (!h.length || h.at(-1)?.rol !== "tool") throw new ErrorAcademia("Escribe un mensaje.");
  }
  const conversacion = aOpenAI(await leerMensajes(db, p));
  // Los adjuntos solo viajan en esta vuelta (no se guardan en la base).
  if (t && adjuntos.length) {
    const ultimo = conversacion.at(-1);
    if (ultimo?.role === "user") {
      const partes: ChatCompletionContentPart[] = [
        { type: "text", text: ultimo.content as string },
        ...adjuntos.map((a): ChatCompletionContentPart => (a.tipo === "imagen" ? { type: "image_url", image_url: { url: a.datos, detail: "auto" } } : { type: "file", file: { filename: a.nombre, file_data: a.datos } })),
      ];
      ultimo.content = partes;
    }
  }
  return conversacion;
}

export type Evento = { t: "text"; v: string } | { t: "tool"; name: string } | { t: "done"; mensaje: { texto: string; llamadas: (Llamada & { confirmar: boolean })[] }; modelo: string } | { t: "error"; message: string };

const errorModelo = (e: unknown) => e instanceof OpenAI.APIError && (e.status === 404 || (e.status === 400 && /model/i.test(e.message)));

/** Corre una vuelta del modelo, manda los eventos y guarda lo que respondió. */
export async function vuelta(db: Firestore, p: string, conversacion: ChatCompletionMessageParam[], quien: { uid: string; nombre: string }, enviar: (e: Evento) => void, senal?: AbortSignal, cliente = new OpenAI({ apiKey: llaveOpenAI(), timeout: 55_000, maxRetries: 1 })) {
  const sistema = await instrucciones(db, p, quien.nombre);
  const pedir = (modelo: string) =>
    cliente.chat.completions.create(
      {
        model: modelo,
        messages: [{ role: "system", content: sistema }, ...conversacion],
        tools: HERRAMIENTAS_IA,
        ...(/^gpt-(5\.\d|6)/i.test(modelo) ? { reasoning_effort: "low" as const } : {}),
        max_completion_tokens: 12_000,
        stream: true,
        stream_options: { include_usage: true },
        safety_identifier: `nodus-${quien.uid}`,
      },
      { signal: senal },
    );
  let modelo = MODELO();
  let flujo;
  try {
    flujo = await pedir(modelo);
  } catch (e) {
    if (!errorModelo(e) || modelo === MODELO_RESPALDO()) throw e;
    console.error(`[ia] modelo ${modelo} rechazado; se usa ${MODELO_RESPALDO()}`);
    modelo = MODELO_RESPALDO();
    flujo = await pedir(modelo);
  }
  let texto = "";
  let uso: { prompt_tokens?: number; completion_tokens?: number } | null = null;
  const llamadas: Llamada[] = [];
  for await (const parte of flujo) {
    modelo = parte.model || modelo;
    if (parte.usage) uso = parte.usage;
    const d = parte.choices[0]?.delta;
    if (d?.content) {
      texto += d.content;
      enviar({ t: "text", v: d.content });
    }
    // Las llamadas a herramientas llegan por partes, agrupadas por índice.
    for (const tc of d?.tool_calls ?? []) {
      const c = (llamadas[tc.index] ??= { id: "", type: "function", function: { name: "", arguments: "" } });
      if (tc.id) c.id = tc.id;
      if (tc.function?.name) {
        c.function.name += tc.function.name;
        enviar({ t: "tool", name: c.function.name });
      }
      if (tc.function?.arguments) c.function.arguments += tc.function.arguments;
    }
  }
  const lista = llamadas.filter((c) => c?.id && c.function.name);
  await guardarMensaje(db, p, { rol: "assistant", texto, ...(lista.length ? { llamadas: lista } : {}) });
  await db.collection(PROYECTOS).doc(p).set({ actualizadoMs: Date.now() }, { merge: true });
  if (uso) await anotarConsumo(db, modelo, uso.prompt_tokens ?? 0, uso.completion_tokens ?? 0);
  enviar({ t: "done", mensaje: { texto, llamadas: lista.map((c) => ({ ...c, confirmar: pideConfirmacion(c.function.name) })) }, modelo });
}

export function mensajeError(e: unknown): string {
  if (e instanceof ErrorAcademia) return e.message;
  const s = e instanceof OpenAI.APIError ? e.status : 0;
  if (s === 429 || s === 503) return "OpenAI está ocupado o sin cupo. Intenta de nuevo en un momento.";
  if (s === 401) return "La llave de OpenAI del servidor no es válida (OPENAI_API_KEY).";
  if (s === 404) return "El modelo configurado no está disponible para esta llave de OpenAI.";
  return "No pudimos completar la respuesta. Intenta de nuevo.";
}

export async function anotarConsumo(db: Firestore, modelo: string, entrada: number, salida: number) {
  const mes = new Date().toISOString().slice(0, 7);
  await db
    .collection("consumo_ia")
    .doc(mes)
    .set({ entrada: FieldValue.increment(entrada), salida: FieldValue.increment(salida), vueltas: FieldValue.increment(1), [`modelos.${modelo.replace(/[.\s/]/g, "_")}`]: FieldValue.increment(entrada + salida), actualizadoMs: Date.now() }, { merge: true })
    .catch((e) => console.error("[ia] consumo", e));
}

// ─────────────────────────────── Herramientas pedidas por el modelo ───────────────────────────────

/**
 * Ejecuta una herramienta que pidió el modelo (se busca en la base, no se confía en lo que mande el navegador).
 * Las que piden confirmación devuelven primero lo que costarían; con decision «si» se hacen, con «no» se anota.
 */
export async function resolverHerramienta(db: Firestore, p: string, llamadaId: unknown, decision: unknown, fabrica?: Fabrica) {
  const c = pendientes(await leerMensajes(db, p)).find((x) => x.id === llamadaId);
  if (!c) throw new ErrorAcademia("Esa acción ya se resolvió o no existe.", null, 404);
  const nombre = c.function.name;
  let args: Record<string, unknown> = {};
  try {
    args = JSON.parse(c.function.arguments || "{}") as Record<string, unknown>;
  } catch {
    await guardarMensaje(db, p, { rol: "tool", llamadaId: c.id, herramienta: nombre, texto: "Los argumentos no son JSON válido: vuelve a llamar la herramienta.", ok: false });
    return { estado: "hecho" as const, ok: false, resultado: "Argumentos inválidos." };
  }
  if (pideConfirmacion(nombre)) {
    if (decision === "no") {
      await guardarMensaje(db, p, { rol: "tool", llamadaId: c.id, herramienta: nombre, texto: "La persona dijo que no. No se hizo.", ok: false });
      return { estado: "hecho" as const, ok: false, resultado: "Cancelado." };
    }
    if (decision !== "si") {
      try {
        return { estado: "confirmar" as const, herramienta: nombre, ...(await presupuesto(db, nombre, args, p)) };
      } catch (e) {
        const texto = e instanceof ErrorAcademia ? e.message : "No se pudo preparar la acción.";
        await guardarMensaje(db, p, { rol: "tool", llamadaId: c.id, herramienta: nombre, texto, ok: false });
        return { estado: "hecho" as const, ok: false, resultado: texto };
      }
    }
  }
  let ok = true;
  let texto: string;
  try {
    texto = JSON.stringify(await ejecutar(db, nombre, args, p, fabrica)).slice(0, 30_000);
  } catch (e) {
    ok = false;
    if (e instanceof ErrorAcademia) texto = e.message;
    else {
      console.error("[ia] herramienta", nombre, e);
      texto = `Falló de nuestro lado: ${e instanceof Error ? e.message.slice(0, 200) : "error desconocido"}`;
    }
  }
  await guardarMensaje(db, p, { rol: "tool", llamadaId: c.id, herramienta: nombre, texto, ok });
  return { estado: "hecho" as const, ok, resultado: texto.slice(0, 2000) };
}

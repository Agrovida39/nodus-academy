// La fábrica de video corre en GitHub Actions (repositorio de Nodus Academy, flujo `fabrica.yml`): toma el guion
// aprobado de una clase, genera la voz, arma la pizarra, sube el video a Bunny y avisa.
//
// Aquí está lo que la fábrica le pide a Nodus. La fábrica no guarda llaves: cada petición trae el certificado de
// GitHub Actions (OIDC) y Nodus comprueba que viene del flujo de la fábrica, en este repositorio y en la rama main.
// Las llaves de Magnific, OpenAI y Bunny se quedan en Netlify.
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { Firestore } from "firebase-admin/firestore";
import OpenAI, { toFile } from "openai";
import { prepararSubida } from "./bunny.ts";
import { PROYECTOS, verProyecto, type Fabrica } from "./estudio.ts";
import { ErrorAcademia } from "./reglas.ts";
import { letrasEscritas, paraVoz } from "./pronunciacion.ts";

export const REPO_FABRICA = process.env.FABRICA_REPO || "Agrovida39/nodus-academy";
export const FLUJO_FABRICA = process.env.FABRICA_FLUJO || "fabrica.yml";
export const RAMA_FABRICA = process.env.FABRICA_RAMA || "main";
export const AUDIENCIA_FABRICA = "nodus-academy-fabrica";

export const fabricaConectada = () => Boolean(process.env.GITHUB_TOKEN_FABRICA);

const gh = (ruta: string, init: RequestInit = {}) =>
  fetch(`https://api.github.com/repos/${REPO_FABRICA}${ruta}`, {
    ...init,
    headers: { authorization: `Bearer ${(process.env.GITHUB_TOKEN_FABRICA ?? "").trim()}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "nodus-academy", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10_000),
  });

/** ¿El token abre el flujo de la fábrica? */
export async function revisarFabrica(): Promise<{ ok: boolean; detalle: string }> {
  if (!fabricaConectada()) return { ok: false, detalle: "Falta GITHUB_TOKEN_FABRICA en Netlify." };
  const r = await gh(`/actions/workflows/${FLUJO_FABRICA}`).catch(() => null);
  if (!r) return { ok: false, detalle: "GitHub no respondió." };
  if (r.status === 401) return { ok: false, detalle: "GitHub dice que el token no es válido o venció." };
  if (r.status === 404) return { ok: false, detalle: `El token no ve el flujo ${FLUJO_FABRICA} en ${REPO_FABRICA}: dale acceso a ese repositorio con permiso de Actions.` };
  if (!r.ok) return { ok: false, detalle: `GitHub respondió ${r.status}.` };
  const d = (await r.json()) as { state?: string };
  return { ok: d.state === "active", detalle: d.state === "active" ? `Flujo ${FLUJO_FABRICA} activo.` : `El flujo está «${d.state}».` };
}

export const fabricaGitHub = (): Fabrica | undefined =>
  fabricaConectada()
    ? {
        async armar(proyecto, clase) {
          const r = await gh(`/actions/workflows/${FLUJO_FABRICA}/dispatches`, { method: "POST", body: JSON.stringify({ ref: RAMA_FABRICA, inputs: { proyecto, clase } }) });
          if (r.status !== 204) throw new ErrorAcademia(`La fábrica no aceptó la orden (GitHub ${r.status}${r.status === 403 ? ": el token necesita permiso de escritura en Actions" : ""}).`, null, 502);
          return { ok: true, detalle: "La fábrica recibió la orden: el video tarda entre 5 y 15 minutos. Su estado se ve en el proyecto." };
        },
      }
    : undefined;

// ─────────────────────────────── Quién llama: el flujo de la fábrica ───────────────────────────────

let jwksGitHub: JWTVerifyGetKey | null = null;
const llavesGitHub = () => (jwksGitHub ??= createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks")));

/** Comprueba el certificado OIDC de GitHub Actions. `llaves` solo se cambia en las pruebas. */
export async function exigirFabrica(req: Request, llaves: JWTVerifyGetKey = llavesGitHub()) {
  const t = /^Bearer\s+(\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!t) throw new ErrorAcademia("Solo la fábrica de video entra aquí.", null, 401);
  try {
    const { payload } = await jwtVerify(t, llaves, { issuer: "https://token.actions.githubusercontent.com", audience: AUDIENCIA_FABRICA, algorithms: ["RS256"] });
    const flujo = String(payload.workflow_ref ?? "");
    if (payload.repository !== REPO_FABRICA || flujo !== `${REPO_FABRICA}/.github/workflows/${FLUJO_FABRICA}@refs/heads/${RAMA_FABRICA}` || payload.ref !== `refs/heads/${RAMA_FABRICA}`) throw new Error("otro flujo");
    return { corrida: String(payload.run_id ?? "") };
  } catch {
    throw new ErrorAcademia("El certificado de la fábrica no es válido.", null, 401);
  }
}

// ─────────────────────────────── Lo que la fábrica pide ───────────────────────────────

const texto = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const claseRef = (db: Firestore, p: string, c: string) => db.collection(PROYECTOS).doc(p).collection("clases").doc(c);

/** El guion aprobado de la clase, con lo que la pizarra necesita. */
export async function claseParaFabrica(db: Firestore, proyecto: unknown, clase: unknown) {
  const p = texto(proyecto, 60);
  const c = texto(clase, 40);
  const pr = await verProyecto(db, p);
  const s = await claseRef(db, p, c).get();
  const d = s.data();
  if (!d) throw new ErrorAcademia("Esa clase no tiene guion.", null, 404);
  if (!["en_fabrica", "aprobado", "error"].includes(String(d.estado))) throw new ErrorAcademia(`La clase está «${d.estado}»: primero se aprueba el guion.`, null, 409);
  const info = pr.clases.find((x) => x.id === c);
  return { proyecto: p, clase: c, curso: pr.titulo, titulo: info?.titulo ?? c, modulo: info?.modulo ?? "", voz: pr.voz, escenas: d.escenas };
}

const MG = "https://api.magnific.com/v1/ai/voiceover/elevenlabs-turbo-v2-5";
const llaveMagnific = () => (process.env.MAGNIFIC_API_KEY ?? "").trim();

/** Pide la voz de una escena a Magnific (la voz de Alejo es la 76). Devuelve la tarea para consultarla. */
export async function pedirVoz(t: unknown, vozId: unknown) {
  const llave = llaveMagnific();
  if (!llave) throw new ErrorAcademia("Falta MAGNIFIC_API_KEY en Netlify.", null, 503);
  const text = texto(t, 2500);
  const id = Number(vozId);
  if (!text || !Number.isInteger(id)) throw new ErrorAcademia("Falta el texto o la voz.");
  const r = await fetch(MG, { method: "POST", headers: { "x-magnific-api-key": llave, "content-type": "application/json" }, body: JSON.stringify({ text, voice_id: id, stability: 0.5, similarity_boost: 0.75, speed: 1 }), signal: AbortSignal.timeout(30_000) });
  const d = ((await r.json().catch(() => null)) as { data?: { task_id?: string } } | null)?.data;
  if (!r.ok || !d?.task_id) throw new ErrorAcademia(`Magnific no aceptó la voz (${r.status}).`, null, 502);
  return { tarea: String(d.task_id) };
}

export async function estadoVoz(tarea: unknown) {
  const id = texto(tarea, 100);
  if (!/^[\w-]+$/.test(id)) throw new ErrorAcademia("Tarea inválida.");
  const r = await fetch(`${MG}/${id}`, { headers: { "x-magnific-api-key": llaveMagnific() }, signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new ErrorAcademia(`Magnific respondió ${r.status}.`, null, 502);
  const d = ((await r.json().catch(() => null)) as { data?: { status?: string; generated?: (string | { url?: string })[] } } | null)?.data;
  const s = String(d?.status ?? "").toUpperCase();
  if (s === "COMPLETED") {
    const g = d?.generated?.[0];
    const url = typeof g === "string" ? g : g?.url;
    if (url && /^https:\/\//.test(url)) return { estado: "listo" as const, url };
    return { estado: "error" as const, detalle: "Magnific terminó sin el audio." };
  }
  if (s === "FAILED") return { estado: "error" as const, detalle: "Magnific marcó la voz como fallida." };
  return { estado: "en_proceso" as const };
}

/**
 * Voz de ElevenLabs con el tiempo de cada letra (si el curso eligió una voz de ElevenLabs). `antes` y `despues` son
 * las escenas vecinas: mantienen el tono parejo.
 */
export async function vozElevenLabs(t: unknown, vozId: unknown, antes?: unknown, despues?: unknown) {
  const llave = (process.env.ELEVENLABS_API_KEY ?? "").trim();
  if (!llave) throw new ErrorAcademia("Falta ELEVENLABS_API_KEY en Netlify.", null, 503);
  const text = texto(t, 2500);
  const id = texto(vozId, 60);
  if (!text || !/^\w+$/.test(id)) throw new ErrorAcademia("Falta el texto o la voz.");
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${id}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": llave, "content-type": "application/json" },
    body: JSON.stringify({ text: paraVoz(text), model_id: "eleven_multilingual_v2", previous_text: paraVoz(texto(antes, 900)) || undefined, next_text: paraVoz(texto(despues, 900)) || undefined, voice_settings: { stability: 0.55, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true } }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!r.ok) throw new ErrorAcademia(`ElevenLabs respondió ${r.status}.`, null, 502);
  const d = (await r.json()) as { audio_base64: string; alignment: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] } };
  return { audio: d.audio_base64, letras: letrasEscritas(d.alignment.characters, text), inicio: d.alignment.character_start_times_seconds, fin: d.alignment.character_end_times_seconds };
}

export const LUCIDVOICE = "https://voice.lucidbot.co/api/voice";
const llaveLucid = () => (process.env.LUCIDVOICE_API_KEY ?? "").trim();

/** Voz de LucidVoice (Lucid Bot): devuelve el enlace del mp3; los tiempos de cada palabra salen después con Whisper. */
export async function vozLucid(t: unknown, vozId: unknown) {
  const llave = llaveLucid();
  if (!llave) throw new ErrorAcademia("Falta LUCIDVOICE_API_KEY en Netlify.", null, 503);
  const text = texto(t, 2500);
  const id = texto(vozId, 60);
  if (!text || !/^[\w-]+$/.test(id)) throw new ErrorAcademia("Falta el texto o la voz.");
  const r = await fetch(`${LUCIDVOICE}/text2speech`, { method: "POST", headers: { authorization: llave, "content-type": "application/json" }, body: JSON.stringify({ text, voiceId: id, language: "Spanish" }), signal: AbortSignal.timeout(25_000) });
  const d = (await r.json().catch(() => null)) as { isSuccess?: boolean; url?: string; message?: string } | null;
  if (r.status === 401) throw new ErrorAcademia("LucidVoice dice que la llave no es válida.", null, 502);
  if (r.status === 403) throw new ErrorAcademia("Esa voz de LucidVoice no es tuya ni pública: impórtala primero en tu cuenta.", null, 502);
  if (!r.ok || !d?.url || !/^https:\/\//.test(d.url)) throw new ErrorAcademia(`LucidVoice no hizo la voz (${r.status}${d?.message ? `: ${String(d.message).slice(0, 120)}` : ""}).`, null, 502);
  return { url: d.url };
}

/** Las voces de la cuenta de LucidVoice (las propias y las importadas), con su muestra. */
export async function vocesLucid(buscar?: unknown) {
  const llave = llaveLucid();
  if (!llave) throw new ErrorAcademia("Falta LUCIDVOICE_API_KEY en Netlify.", null, 503);
  const q = new URLSearchParams({ page: "1", limit: "100", onlyPrivate: "1" });
  const b = texto(buscar, 60);
  if (b) q.set("search", b);
  const r = await fetch(`${LUCIDVOICE}/public/list?${q}`, { headers: { authorization: llave }, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new ErrorAcademia(`LucidVoice respondió ${r.status}.`, null, 502);
  const d = (await r.json()) as { data?: unknown; items?: unknown };
  const lista = (Array.isArray(d.data) ? d.data : Array.isArray(d.items) ? d.items : Array.isArray(d) ? d : []) as Record<string, unknown>[];
  return lista.map((v) => ({ id: v.apiVoiceId, nombre: v.apiVoiceTitle, pais: v.country ?? null, sexo: v.sexo ?? null, publica: !!v.isPublic, muestra: v.previewUrl ?? null }));
}

/** ¿La llave de LucidVoice sirve y cuántos créditos quedan? */
export async function revisarLucid(): Promise<{ ok: boolean; detalle: string } | null> {
  const llave = llaveLucid();
  if (!llave) return null;
  const r = await fetch(`${LUCIDVOICE}/validate`, { headers: { authorization: llave }, signal: AbortSignal.timeout(8_000) }).catch(() => null);
  if (!r) return { ok: false, detalle: "LucidVoice no respondió." };
  const d = (await r.json().catch(() => ({}))) as { valid?: boolean; credits?: number };
  if (!r.ok || !d.valid) return { ok: false, detalle: r.status === 401 ? "LucidVoice dice que la llave no es válida." : `LucidVoice respondió ${r.status}.` };
  return { ok: true, detalle: `Quedan ${Number(d.credits ?? 0).toLocaleString("es-CO")} créditos (1 por carácter con LucidPro).` };
}

/** Tiempo de cada palabra de un audio (Whisper de OpenAI), para que la pizarra escriba justo cuando se dice. */
export async function tiempos(audio: ArrayBuffer, cliente?: Pick<OpenAI, "audio">) {
  if (audio.byteLength < 1000 || audio.byteLength > 8_000_000) throw new ErrorAcademia("El audio debe pesar menos de 8 MB.");
  const oa = cliente ?? new OpenAI({ apiKey: (process.env.OPENAI_API_KEY || "").replace(/\s+/g, ""), timeout: 50_000 });
  const r = (await oa.audio.transcriptions.create({ file: await toFile(Buffer.from(audio), "voz.mp3", { type: "audio/mpeg" }), model: "whisper-1", language: "es", response_format: "verbose_json", timestamp_granularities: ["word"] })) as unknown as {
    words?: { word: string; start: number; end: number }[];
    duration?: number;
  };
  return { palabras: (r.words ?? []).map((w) => ({ p: w.word.trim(), i: w.start, f: w.end })), segundos: Number(r.duration ?? 0) };
}

export const subidaFabrica = (titulo: unknown) => prepararSubida(texto(titulo, 140) || "Clase");

/** La fábrica terminó: deja el video en la clase y, si el curso ya existe, en su lección (sin publicar nada). */
export async function resultadoFabrica(db: Firestore, b: Record<string, unknown>) {
  const p = texto(b.proyecto, 60);
  const c = texto(b.clase, 40);
  const ref = claseRef(db, p, c);
  if (!(await ref.get()).exists) throw new ErrorAcademia("Esa clase no existe.", null, 404);
  if (b.estado === "listo") {
    const video = texto(b.video, 60);
    if (!/^bunny:[0-9a-f-]{36}$/i.test(video)) throw new ErrorAcademia("El video debe ser bunny:<guid>.");
    await ref.set({ estado: "listo", video, segundos: Math.round(Number(b.segundos) || 0), detalle: texto(b.detalle, 500), corrida: texto(b.corrida, 40), terminadoMs: Date.now() }, { merge: true });
    const cursoId = (await db.collection(PROYECTOS).doc(p).get()).data()?.cursoId as string | undefined;
    if (cursoId) await db.collection("cursos").doc(cursoId).collection("privado").doc("videos").set({ videos: { [c]: video }, actualizadoMs: Date.now() }, { merge: true });
    return { ok: true, enCurso: Boolean(cursoId) };
  }
  await ref.set({ estado: "error", detalle: texto(b.detalle, 500) || "La fábrica falló.", corrida: texto(b.corrida, 40), terminadoMs: Date.now() }, { merge: true });
  return { ok: true };
}

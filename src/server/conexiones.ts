// Estado de los servicios que usa la fábrica de cursos. Las llaves viven en Netlify (nunca en el código ni en la
// base) y aquí solo se dice si están y si responden: nunca se muestra una llave.
import type { Firestore } from "firebase-admin/firestore";
import { bunnyConectado, videosBunny } from "./bunny.ts";
import { revisarFabrica, revisarLucid } from "./fabrica.ts";
import { llaveOpenAI } from "./ia.ts";

export type Conexion = { id: string; nombre: string; para: string; variable: string; estado: "ok" | "falta" | "error"; detalle: string };

const pedir = (url: string, headers: Record<string, string>) => fetch(url, { headers, signal: AbortSignal.timeout(8_000) });

async function openai(): Promise<Conexion> {
  const base = { id: "openai", nombre: "OpenAI", para: "El cerebro de Nodus IA (la misma llave de INNOVA)", variable: "OPENAI_API_KEY" };
  const llave = llaveOpenAI();
  if (!llave) return { ...base, estado: "falta", detalle: "Falta OPENAI_API_KEY en Netlify." };
  const modelo = process.env.OPENAI_MODEL_NODUS || "gpt-5.6-sol";
  const r = await pedir(`https://api.openai.com/v1/models/${encodeURIComponent(modelo)}`, { authorization: `Bearer ${llave}` }).catch(() => null);
  if (!r) return { ...base, estado: "error", detalle: "OpenAI no respondió." };
  if (r.status === 401) return { ...base, estado: "error", detalle: "OpenAI dice que la llave no es válida: revisa que sea la llave completa (sk-…) y que no esté revocada." };
  // Una llave restringida puede no tener permiso de leer modelos y aun así servir para el chat.
  if (r.status === 403) return { ...base, estado: "ok", detalle: "La llave está restringida (no puede leer la lista de modelos); se prueba al usar el chat." };
  if (r.status === 404) return { ...base, estado: "ok", detalle: `La llave sirve, pero el modelo ${modelo} no está: se usa ${process.env.OPENAI_MODEL || "gpt-5.5"}.` };
  return r.ok ? { ...base, estado: "ok", detalle: `Modelo ${modelo}.` } : { ...base, estado: "error", detalle: `OpenAI respondió ${r.status}.` };
}

async function elevenlabs(): Promise<Conexion> {
  const base = { id: "elevenlabs", nombre: "ElevenLabs", para: "Voces y sincronía de palabras con el audio", variable: "ELEVENLABS_API_KEY" };
  const llave = process.env.ELEVENLABS_API_KEY;
  if (!llave) return { ...base, estado: "falta", detalle: "Falta ELEVENLABS_API_KEY en Netlify." };
  const r = await pedir("https://api.elevenlabs.io/v1/user/subscription", { "xi-api-key": llave }).catch(() => null);
  if (!r) return { ...base, estado: "error", detalle: "ElevenLabs no respondió." };
  if (!r.ok) return { ...base, estado: "error", detalle: r.status === 401 ? "La llave no es válida." : `ElevenLabs respondió ${r.status}.` };
  const d = (await r.json().catch(() => ({}))) as { tier?: string; character_count?: number; character_limit?: number };
  const quedan = (d.character_limit ?? 0) - (d.character_count ?? 0);
  return { ...base, estado: "ok", detalle: `Plan ${d.tier ?? "?"}: quedan ${quedan.toLocaleString("es-CO")} de ${(d.character_limit ?? 0).toLocaleString("es-CO")} caracteres este mes.` };
}

const presente = (id: string, nombre: string, para: string, variable: string): Conexion =>
  process.env[variable] ? { id, nombre, para, variable, estado: "ok", detalle: "Llave puesta (se prueba al usarla)." } : { id, nombre, para, variable, estado: "falta", detalle: `Falta ${variable} en Netlify.` };

async function lucidvoice(): Promise<Conexion> {
  const base = { id: "lucidvoice", nombre: "LucidVoice", para: "Voces colombianas y tu voz clonada (Lucid Bot)", variable: "LUCIDVOICE_API_KEY" };
  const r = await revisarLucid();
  if (!r) return { ...base, estado: "falta", detalle: "Falta LUCIDVOICE_API_KEY en Netlify." };
  return { ...base, estado: r.ok ? "ok" : "error", detalle: r.detalle };
}

async function bunnyStream(): Promise<Conexion> {
  const base = { id: "bunny", nombre: "Bunny Stream", para: "Guardar y servir los videos de las clases", variable: "BUNNY_LIBRARY_ID + BUNNY_API_KEY" };
  if (!bunnyConectado()) return { ...base, estado: "falta", detalle: "Faltan BUNNY_LIBRARY_ID y BUNNY_API_KEY." };
  return videosBunny(1, 1)
    .then((r): Conexion => ({ ...base, estado: "ok", detalle: `${r.total} videos en la biblioteca.` }))
    .catch((e: Error): Conexion => ({ ...base, estado: "error", detalle: e.message.slice(0, 160) }));
}

async function fabrica(): Promise<Conexion> {
  const r = await revisarFabrica();
  return { id: "fabrica", nombre: "Fábrica de video", para: "Arma cada clase en GitHub Actions: voz, pizarra y subida a Bunny", variable: "GITHUB_TOKEN_FABRICA", estado: r.ok ? "ok" : process.env.GITHUB_TOKEN_FABRICA ? "error" : "falta", detalle: r.detalle };
}

export async function revisarConexiones(db: Firestore) {
  const mes = new Date().toISOString().slice(0, 7);
  const [lista, consumo] = await Promise.all([
    Promise.all([
      openai(),
      elevenlabs(),
      lucidvoice(),
      presente("magnific", "Magnific", "Imágenes y música (la voz va por LucidVoice)", "MAGNIFIC_API_KEY"),
      presente("apimart", "APIMart", "Imágenes y clips con IA (Kling y otros)", "APIMART_API_KEY"),
      bunnyStream(),
      fabrica(),
    ]),
    db
      .collection("consumo_ia")
      .doc(mes)
      .get()
      .then((s) => s.data() ?? {})
      .catch(() => ({})),
  ]);
  const c = consumo as { entrada?: number; salida?: number; vueltas?: number; imagenes?: number };
  return { conexiones: lista, consumoIa: { mes, tokensEntrada: c.entrada ?? 0, tokensSalida: c.salida ?? 0, vueltas: c.vueltas ?? 0, imagenes: c.imagenes ?? 0 } };
}

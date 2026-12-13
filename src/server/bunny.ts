// Videos de los cursos en Bunny Stream. El navegador del súper admin sube el archivo directo a Bunny (TUS, con una
// firma que da este servidor y que vence); el estudiante lo ve en el reproductor de Bunny con un enlace firmado que
// también vence. Las llaves de Bunny solo viven en el servidor (variables de Netlify).
import { createHash } from "node:crypto";
import { ErrorAcademia } from "./reglas.ts";

const API = () => (process.env.BUNNY_API || "https://video.bunnycdn.com").replace(/\/$/, "");
const EMBED = () => (process.env.BUNNY_EMBED || "https://iframe.mediadelivery.net").replace(/\/$/, "");
const biblioteca = () => (process.env.BUNNY_LIBRARY_ID || "").trim();
const llaveApi = () => (process.env.BUNNY_API_KEY || "").trim();
const llaveToken = () => (process.env.BUNNY_TOKEN_KEY || "").trim();
const sha256 = (t: string) => createHash("sha256").update(t).digest("hex");

/** ¿Están las llaves de Bunny? Sin ellas el súper admin solo puede pegar enlaces de YouTube o Vimeo. */
export const bunnyConectado = () => Boolean(biblioteca() && llaveApi());

export type EstadoVideo = { estado: "subiendo" | "procesando" | "listo" | "error"; progreso: number; segundos: number };

/** Lo que el resto del servidor necesita de la plataforma de video (en las pruebas se usa una falsa). */
export type PlataformaVideo = {
  conectado(): boolean;
  estados(ids: string[]): Promise<Record<string, EstadoVideo>>;
};

function exigirConexion() {
  if (!bunnyConectado()) throw new ErrorAcademia("Falta conectar Bunny: pon BUNNY_LIBRARY_ID y BUNNY_API_KEY en Netlify.", { code: "sin_bunny" }, 503);
}

async function llamar(ruta: string, init: RequestInit = {}) {
  const res = await fetch(`${API()}/library/${encodeURIComponent(biblioteca())}${ruta}`, {
    ...init,
    headers: { AccessKey: llaveApi(), accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}), ...(init.headers ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res) throw new ErrorAcademia("Bunny no respondió. Intenta de nuevo en un momento.", { code: "bunny" }, 502);
  if (res.status === 401 || res.status === 403) throw new ErrorAcademia("Bunny rechazó la llave: revisa BUNNY_LIBRARY_ID y BUNNY_API_KEY en Netlify.", { code: "bunny_llave" }, 502);
  return res;
}

/**
 * Crea el video vacío en Bunny y firma su subida. La firma (SHA-256 de biblioteca + llave + vence + video) deja subir
 * solo ese video y solo hasta que vence; la llave nunca sale del servidor.
 */
export async function prepararSubida(titulo: string) {
  exigirConexion();
  const res = await llamar("/videos", { method: "POST", body: JSON.stringify({ title: titulo.slice(0, 140) || "Video" }) });
  const d = (await res.json().catch(() => null)) as { guid?: unknown } | null;
  const guid = typeof d?.guid === "string" ? d.guid : "";
  if (!res.ok || !/^[0-9a-f-]{36}$/i.test(guid)) throw new ErrorAcademia("Bunny no pudo crear el video. Intenta de nuevo.", { code: "bunny" }, 502);
  const vence = Math.floor(Date.now() / 1000) + 6 * 3600;
  return {
    video: `bunny:${guid}`,
    subida: { endpoint: `${API()}/tusupload`, libraryId: biblioteca(), videoId: guid, expire: vence, signature: sha256(`${biblioteca()}${llaveApi()}${vence}${guid}`) },
  };
}

// Estados de Bunny: 0 creado, 1 subido, 2 procesando, 3 convirtiendo, 4 listo, 5 error, 6 subida fallida,
// 7 y 8 listos para ver mientras termina.
function aEstado(d: { status?: unknown; encodeProgress?: unknown; length?: unknown } | null): EstadoVideo {
  const s = Number(d?.status);
  const progreso = Math.max(0, Math.min(100, Math.round(Number(d?.encodeProgress) || 0)));
  const segundos = Math.max(0, Math.round(Number(d?.length) || 0));
  if (s === 4 || s === 7 || s === 8) return { estado: "listo", progreso: 100, segundos };
  if (s === 5 || s === 6) return { estado: "error", progreso, segundos };
  if (s === 0) return { estado: "subiendo", progreso: 0, segundos };
  return { estado: "procesando", progreso, segundos };
}

export async function estadosBunny(ids: string[]): Promise<Record<string, EstadoVideo>> {
  exigirConexion();
  const unicos = [...new Set(ids)].filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 100);
  const pares = await Promise.all(
    unicos.map(async (id) => {
      const res = await llamar(`/videos/${id}`);
      if (res.status === 404) return [id, { estado: "error", progreso: 0, segundos: 0 } as EstadoVideo] as const;
      return [id, aEstado(res.ok ? ((await res.json().catch(() => null)) as Record<string, unknown> | null) : null)] as const;
    }),
  );
  return Object.fromEntries(pares);
}

export const bunny: PlataformaVideo = { conectado: bunnyConectado, estados: estadosBunny };

/**
 * Enlace del reproductor de Bunny para un estudiante que ya tiene acceso. Con la llave de token (BUNNY_TOKEN_KEY y la
 * protección de token activa en la biblioteca) el enlace vence: compartirlo no sirve.
 */
export function reproductorBunny(guid: string, segundos = 4 * 3600): string | null {
  if (!biblioteca() || !/^[0-9a-f-]{36}$/i.test(guid)) return null;
  const base = `${EMBED()}/embed/${encodeURIComponent(biblioteca())}/${guid}`;
  const opciones = "autoplay=false&preload=true&responsive=true";
  if (!llaveToken()) return `${base}?${opciones}`;
  const vence = Math.floor(Date.now() / 1000) + segundos;
  return `${base}?token=${sha256(`${llaveToken()}${guid}${vence}`)}&expires=${vence}&${opciones}`;
}

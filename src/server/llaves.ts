// Llaves del conector de Claude (MCP). El súper admin crea una llave en su panel, se ve una sola vez y aquí solo se
// guarda su huella (SHA-256): con la base de datos no se puede reconstruir. Se revocan desde el mismo panel.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { ErrorAcademia } from "./reglas.ts";

const COLECCION = "llaves_claude";
const MAX_ACTIVAS = 10;
const huella = (llave: string) => createHash("sha256").update(llave).digest("hex");
const texto = (v: unknown) => (typeof v === "string" ? v : "");

export type LlaveVista = { id: string; nombre: string; final: string; creadaMs: number; usadaMs: number | null; revocadaMs: number | null; cliente?: string; soloLectura?: boolean };

function aVista(id: string, d: Record<string, unknown>): LlaveVista {
  return { id, nombre: texto(d.nombre), final: texto(d.final), creadaMs: Number(d.creadaMs) || 0, usadaMs: Number(d.usadaMs) || null, revocadaMs: Number(d.revocadaMs) || null, ...(d.cliente ? { cliente: texto(d.cliente) } : {}) };
}

export async function listarLlaves(db: Firestore): Promise<LlaveVista[]> {
  const snap = await db.collection(COLECCION).get();
  return snap.docs.map((d) => aVista(d.id, d.data())).sort((a, b) => b.creadaMs - a.creadaMs);
}

/** Crea una llave nueva. La llave completa solo sale en esta respuesta. */
/** `extra.cliente`: la app de Claude que la recibió al iniciar sesión (OAuth). */
export async function crearLlave(db: Firestore, nombre: unknown, quien: string, extra: { cliente?: string } = {}): Promise<{ llave: string } & LlaveVista> {
  const n = texto(nombre).trim().slice(0, 60) || "Claude";
  const activas = (await listarLlaves(db)).filter((l) => !l.revocadaMs).length;
  if (activas >= MAX_ACTIVAS) throw new ErrorAcademia(`Ya hay ${MAX_ACTIVAS} llaves activas. Revoca una antes de crear otra.`);
  const llave = `nds_${randomBytes(32).toString("base64url")}`;
  const id = huella(llave);
  const datos = { nombre: n, final: llave.slice(-4), creadaMs: Date.now(), creadaPor: quien, usadaMs: null, revocadaMs: null, ...(extra.cliente ? { cliente: extra.cliente } : {}) };
  await db.collection(COLECCION).doc(id).create(datos);
  return { llave, ...aVista(id, datos) };
}

export async function revocarLlave(db: Firestore, id: unknown): Promise<{ ok: true }> {
  const i = texto(id);
  if (!/^[0-9a-f]{64}$/.test(i)) throw new ErrorAcademia("Esa llave no existe.", null, 404);
  const ref = db.collection(COLECCION).doc(i);
  const s = await ref.get();
  if (!s.exists) throw new ErrorAcademia("Esa llave no existe.", null, 404);
  if (!s.data()?.revocadaMs) await ref.update({ revocadaMs: Date.now() });
  return { ok: true };
}

/** La llave que llega en la petición: `X-Nodus-Key: nds_…` o `Authorization: Bearer nds_…`. */
export function llaveDe(req: Request): string | null {
  const directa = (req.headers.get("x-nodus-key") ?? "").trim();
  const bearer = /^Bearer (nds_[\w-]+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  // Para la app de Claude (conector personalizado), que no deja poner cabeceras: /api/mcp/<llave>.
  const enRuta = /\/api\/mcp\/(nds_[\w-]+)\/?$/.exec(new URL(req.url).pathname)?.[1] ?? "";
  const llave = directa || bearer || enRuta;
  return /^nds_[\w-]{20,100}$/.test(llave) ? llave : null;
}

/** ¿La llave existe y no está revocada? Anota el último uso (como mucho una vez por minuto). */
export async function comprobarLlave(db: Firestore, llave: string | null): Promise<LlaveVista | null> {
  if (!llave) return null;
  const ref = db.collection(COLECCION).doc(huella(llave));
  const s = await ref.get();
  const d = s.data();
  if (!s.exists || !d || d.revocadaMs) return null;
  const ahora = Date.now();
  if (!d.usadaMs || ahora - Number(d.usadaMs) > 60_000) await ref.update({ usadaMs: ahora }).catch(() => undefined);
  return aVista(s.id, d);
}

/**
 * Llave de Celeste (el panel personal del dueño): vive solo en la variable de entorno CLAUDE_CELESTE_KEY de Netlify,
 * llega en `Authorization: Bearer …` y es de SOLO LECTURA (solo herramientas con readOnlyHint, ver puedeUsar en mcp.ts). Nunca se guarda en la
 * base ni se muestra. Sin la variable (o si es muy corta) no entra nadie por aquí.
 */
export function llaveCeleste(req: Request, esperada: string | undefined = process.env.CLAUDE_CELESTE_KEY): LlaveVista | null {
  const secreta = (esperada ?? "").trim();
  if (secreta.length < 24) return null;
  const dada = /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  const a = createHash("sha256").update(dada).digest();
  const b = createHash("sha256").update(secreta).digest();
  if (!dada || !timingSafeEqual(a, b)) return null;
  return { id: "celeste-solo-lectura", nombre: "Celeste (solo lectura)", final: "", creadaMs: 0, usadaMs: null, revocadaMs: null, soloLectura: true };
}

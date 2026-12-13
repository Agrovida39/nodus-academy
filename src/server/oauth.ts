// Inicio de sesión del conector de Claude (OAuth 2.1 con PKCE), para que la dirección del conector no lleve la llave:
// la app de Claude se registra sola, abre la página de Nodus, el súper admin entra y oprime «Permitir», y Nodus le
// entrega una llave `nds_…` (la misma clase de llave de la pestaña «Claude», que se puede revocar allí).
import { createHash, randomBytes } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { SITIO } from "./http.ts";
import { crearLlave, listarLlaves, revocarLlave } from "./llaves.ts";
import { ErrorAcademia } from "./reglas.ts";

const CLIENTES = "oauth_clientes";
const CODIGOS = "oauth_codigos";
const VIDA_CODIGO = 5 * 60_000;
const huella = (t: string) => createHash("sha256").update(t).digest("hex");
const texto = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export const RUTA_AUTORIZAR = "/academia/conectar";
export const metadatosServidor = () => ({
  issuer: SITIO,
  authorization_endpoint: `${SITIO}${RUTA_AUTORIZAR}`,
  token_endpoint: `${SITIO}/api/oauth/token`,
  registration_endpoint: `${SITIO}/api/oauth/registro`,
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  scopes_supported: ["nodus"],
});
export const metadatosRecurso = () => ({ resource: `${SITIO}/api/mcp`, authorization_servers: [SITIO], bearer_methods_supported: ["header"], scopes_supported: ["nodus"], resource_name: "Nodus Academy" });
export const avisoOAuth = () => `Bearer resource_metadata="${SITIO}/.well-known/oauth-protected-resource"`;

/** Errores con el formato de OAuth ({ error, error_description }). */
export class ErrorOAuth extends Error {
  codigo: string;
  estado: number;
  constructor(codigo: string, mensaje: string, estado = 400) {
    super(mensaje);
    this.codigo = codigo;
    this.estado = estado;
  }
}

/** Solo vuelve a la app de Claude (claude.ai / claude.com) o a Claude Code en el mismo computador. */
export function retornoPermitido(uri: string): boolean {
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return false;
  }
  if (u.hash || u.username || u.password) return false;
  if (u.protocol === "https:") return /(^|\.)claude\.(ai|com)$/i.test(u.hostname);
  return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
}

export async function registrarCliente(db: Firestore, d: Record<string, unknown>) {
  const retornos = Array.isArray(d.redirect_uris) ? d.redirect_uris.filter((x): x is string => typeof x === "string").slice(0, 5) : [];
  if (!retornos.length) throw new ErrorOAuth("invalid_redirect_uri", "Falta redirect_uris.");
  const malo = retornos.find((r) => !retornoPermitido(r));
  if (malo) throw new ErrorOAuth("invalid_redirect_uri", `Nodus solo se conecta con Claude: ${malo.slice(0, 120)} no está permitido.`);
  const nombre = texto(d.client_name, 80) || "Claude";
  const id = `ncl_${randomBytes(16).toString("base64url")}`;
  const ahora = Date.now();
  await db.collection(CLIENTES).doc(id).create({ nombre, retornos, creadoMs: ahora });
  return { client_id: id, client_id_issued_at: Math.floor(ahora / 1000), client_name: nombre, redirect_uris: retornos, grant_types: ["authorization_code"], response_types: ["code"], token_endpoint_auth_method: "none" };
}

/** El cliente y que la dirección de regreso sea una de las que registró. */
export async function verCliente(db: Firestore, clientId: unknown, retorno: unknown) {
  const id = texto(clientId, 80);
  const r = texto(retorno, 500);
  const s = /^ncl_[\w-]{10,40}$/.test(id) ? await db.collection(CLIENTES).doc(id).get() : null;
  if (!s?.exists) throw new ErrorAcademia("Esta conexión no es válida: vuelve a la app de Claude y dale «Conectar» otra vez.", null, 404);
  const d = s.data()!;
  if (!(d.retornos as string[]).includes(r)) throw new ErrorAcademia("La dirección de regreso no coincide con la de la app de Claude.");
  return { id, nombre: String(d.nombre), regresaA: new URL(r).host };
}

/** El súper admin oprimió «Permitir»: código de un solo uso, atado al reto PKCE y a la dirección de regreso. */
export async function autorizar(db: Firestore, uid: string, p: Record<string, unknown>) {
  if (p.response_type !== "code") throw new ErrorAcademia("Solo se acepta response_type=code.");
  const reto = texto(p.code_challenge, 200);
  if (p.code_challenge_method !== "S256" || !/^[\w-]{43,128}$/.test(reto)) throw new ErrorAcademia("Falta el reto PKCE (S256).");
  const cliente = await verCliente(db, p.client_id, p.redirect_uri);
  const codigo = randomBytes(32).toString("base64url");
  await db
    .collection(CODIGOS)
    .doc(huella(codigo))
    .create({ cliente: cliente.id, retorno: texto(p.redirect_uri, 500), reto, uid, venceMs: Date.now() + VIDA_CODIGO });
  const u = new URL(texto(p.redirect_uri, 500));
  u.searchParams.set("code", codigo);
  const estado = texto(p.state, 500);
  if (estado) u.searchParams.set("state", estado);
  u.searchParams.set("iss", SITIO);
  return { redirect: u.toString() };
}

/** Cambia el código por una llave. La llave anterior de esa misma app se revoca (una conexión, una llave viva). */
export async function token(db: Firestore, d: Record<string, unknown>) {
  if (d.grant_type !== "authorization_code") throw new ErrorOAuth("unsupported_grant_type", "Solo authorization_code.");
  const codigo = texto(d.code, 100);
  const verificador = texto(d.code_verifier, 200);
  if (!codigo || !/^[\w.~-]{43,128}$/.test(verificador)) throw new ErrorOAuth("invalid_request", "Faltan code o code_verifier.");
  const ref = db.collection(CODIGOS).doc(huella(codigo));
  const c = await db.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (!s.exists) return null;
    t.delete(ref); // un solo uso, salga bien o mal
    return s.data()!;
  });
  if (!c || c.venceMs < Date.now()) throw new ErrorOAuth("invalid_grant", "El código venció o ya se usó.");
  if (texto(d.client_id, 80) !== c.cliente || texto(d.redirect_uri, 500) !== c.retorno) throw new ErrorOAuth("invalid_grant", "El código es de otra app.");
  if (createHash("sha256").update(verificador).digest("base64url") !== c.reto) throw new ErrorOAuth("invalid_grant", "El verificador PKCE no coincide.");
  const cliente = (await db.collection(CLIENTES).doc(c.cliente).get()).data();
  for (const l of await listarLlaves(db)) if (!l.revocadaMs && l.cliente === c.cliente) await revocarLlave(db, l.id);
  const nueva = await crearLlave(db, `App de Claude · ${String(cliente?.nombre ?? "Claude").slice(0, 40)}`, String(c.uid), { cliente: String(c.cliente) });
  return { access_token: nueva.llave, token_type: "Bearer", scope: "nodus" };
}

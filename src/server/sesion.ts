// Quién llama: se comprueba la firma del ingreso de Firebase (proyecto de Nodus) con las llaves públicas de Google.
import { createHash } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { PROYECTO } from "./base.ts";
import { ErrorAcademia } from "./reglas.ts";

export type Usuario = { uid: string; email: string; nombre: string; verificado: boolean };

// En pruebas se apunta a un juego de llaves propio; en producción son las de Google.
const LLAVES = createRemoteJWKSet(new URL(process.env.NODUS_JWKS_URL || "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

export async function usuarioDe(req: Request): Promise<Usuario | null> {
  const m = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "");
  if (!m) return null;
  try {
    const { payload } = await jwtVerify(m[1], LLAVES, { issuer: `https://securetoken.google.com/${PROYECTO}`, audience: PROYECTO, algorithms: ["RS256"] });
    const uid = typeof payload.sub === "string" ? payload.sub : "";
    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
    if (!uid || !email) return null;
    return { uid, email, nombre: typeof payload.name === "string" ? payload.name.slice(0, 80) : email.split("@")[0], verificado: payload.email_verified === true };
  } catch {
    return null;
  }
}

export async function exigirUsuario(req: Request): Promise<Usuario> {
  const u = await usuarioDe(req);
  if (!u) throw new ErrorAcademia("Ingresa con tu usuario para continuar.", null, 401);
  return u;
}

// El correo del súper admin no se escribe en el código: se compara su huella (SHA-256). Se puede cambiar con
// NODUS_ADMIN_SHA (varias huellas separadas por coma).
const HUELLAS = (process.env.NODUS_ADMIN_SHA || "eae2e1ab4672cc2fe0abe706a8d71ef80e3c6510b6b9eb8f3523c33a53780f8f").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
export const esAdmin = (u: Usuario) => u.verificado && HUELLAS.includes(createHash("sha256").update(u.email).digest("hex"));

export async function exigirAdmin(req: Request): Promise<Usuario> {
  const u = await exigirUsuario(req);
  if (!esAdmin(u)) throw new ErrorAcademia("Este usuario no tiene permiso de súper admin.", null, 403);
  return u;
}

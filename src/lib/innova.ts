// Conexión de Nodus Academy con la plataforma INNOVA: el ingreso del estudiante (el mismo usuario de INNOVA) y las
// llamadas a su API de academia (catálogo, wallet, recargas por PSE con InnovaPay y aula). El saldo y los pagos
// viven en INNOVA; aquí solo se guarda la sesión del navegador.

/** Empresa de Nodus Academy en INNOVA. Sin este dato el panel sigue en modo demostración. */
export const CUENTA = process.env.NEXT_PUBLIC_INNOVA_CUENTA ?? "";
export const SITIO_INNOVA = process.env.NEXT_PUBLIC_INNOVA_SITIO ?? "https://innovaloft.com";
// Identificador público del proyecto de usuarios de INNOVA (el mismo que usa su página web; no es un secreto).
const LLAVE_WEB = process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "AIzaSyC5Q9-JGX9xS6qCgIHzhtCwI39ZEfUYwyc";
const GUARDADO = "nodus-sesion";

export type Sesion = { email: string; idToken: string; refreshToken: string; vence: number };

export class ErrorApi extends Error {
  estado: number;
  datos: Record<string, unknown>;
  constructor(mensaje: string, estado: number, datos: Record<string, unknown> = {}) {
    super(mensaje);
    this.estado = estado;
    this.datos = datos;
  }
}

const ERRORES_INGRESO: Record<string, string> = {
  INVALID_LOGIN_CREDENTIALS: "El correo o la contraseña no coinciden.",
  EMAIL_NOT_FOUND: "No hay un usuario con ese correo. Crea tu usuario primero.",
  INVALID_PASSWORD: "El correo o la contraseña no coinciden.",
  INVALID_EMAIL: "Revisa el correo: no parece válido.",
  USER_DISABLED: "Este usuario está desactivado. Escríbenos para revisarlo.",
  TOO_MANY_ATTEMPTS_TRY_LATER: "Demasiados intentos. Espera unos minutos y vuelve a probar.",
};

export function leerSesion(): Sesion | null {
  try {
    const s = JSON.parse(localStorage.getItem(GUARDADO) ?? "null") as Sesion | null;
    return s?.refreshToken && s.email ? s : null;
  } catch {
    return null;
  }
}
const guardar = (s: Sesion | null) => {
  try {
    if (s) localStorage.setItem(GUARDADO, JSON.stringify(s));
    else localStorage.removeItem(GUARDADO);
  } catch {
    /* navegación privada: la sesión dura lo que dure la pestaña */
  }
};
export const salir = () => guardar(null);

export async function ingresar(email: string, clave: string): Promise<Sesion> {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${LLAVE_WEB}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password: clave, returnSecureToken: true }),
  }).catch(() => null);
  const d = (await res?.json().catch(() => null)) as { idToken?: string; refreshToken?: string; expiresIn?: string; email?: string; error?: { message?: string } } | null;
  if (!res?.ok || !d?.idToken || !d.refreshToken) {
    const codigo = String(d?.error?.message ?? "").split(" ")[0];
    throw new ErrorApi(ERRORES_INGRESO[codigo] ?? "No pudimos ingresar. Revisa tu conexión e intenta de nuevo.", res?.status ?? 0);
  }
  const s: Sesion = { email: d.email ?? email.trim(), idToken: d.idToken, refreshToken: d.refreshToken, vence: Date.now() + Number(d.expiresIn ?? 3600) * 1000 };
  guardar(s);
  return s;
}

/** Token vigente (se renueva solo cuando le falta menos de un minuto). null = hay que volver a ingresar. */
async function token(): Promise<string | null> {
  const s = leerSesion();
  if (!s) return null;
  if (s.vence - Date.now() > 60_000) return s.idToken;
  const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${LLAVE_WEB}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: s.refreshToken }),
  }).catch(() => null);
  const d = (await res?.json().catch(() => null)) as { id_token?: string; refresh_token?: string; expires_in?: string } | null;
  if (!res?.ok || !d?.id_token) {
    // Sin conexión se conserva la sesión; si el servidor la rechazó, se cierra.
    if (res && res.status >= 400 && res.status < 500) guardar(null);
    return null;
  }
  guardar({ ...s, idToken: d.id_token, refreshToken: d.refresh_token ?? s.refreshToken, vence: Date.now() + Number(d.expires_in ?? 3600) * 1000 });
  return d.id_token;
}

/** Llamada a la API de academia de INNOVA. `ruta` va sin la barra inicial: "academia/wallet?cuenta=…". */
export async function api<T>(ruta: string, o: { cuerpo?: unknown; publico?: boolean } = {}): Promise<T> {
  const t = o.publico ? null : await token();
  if (!o.publico && !t) throw new ErrorApi("Tu sesión terminó. Ingresa de nuevo.", 401);
  const res = await fetch(`/api/innova/${ruta}`, {
    method: o.cuerpo === undefined ? "GET" : "POST",
    headers: { ...(o.cuerpo === undefined ? {} : { "content-type": "application/json" }), ...(t ? { authorization: `Bearer ${t}` } : {}) },
    ...(o.cuerpo === undefined ? {} : { body: JSON.stringify(o.cuerpo) }),
    cache: "no-store",
  }).catch(() => null);
  const d = ((await res?.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (!res?.ok) {
    if (res?.status === 401) guardar(null);
    throw new ErrorApi(typeof d.error === "string" ? d.error : "No pudimos conectar con la academia. Intenta de nuevo en un momento.", res?.status ?? 0, d);
  }
  return d as T;
}

export type ModuloReal = { name: string; lessons: number; minutes: number; price: number | null };
export type CursoReal = { id: string; title: string; summary: string; category: string; price: number; hours: number | null; photo: string | null; lessons: number; minutes: number; modules: ModuloReal[] };
export type Catalogo = { company: { id: string; name: string; slug: string }; wallet: { enabled: boolean; entry: number; minTopup: number; amounts: number[] }; courses: CursoReal[] };
export type MovimientoReal = { id: string; kind: "recarga" | "compra"; amount: number; balance: number; concept: string; ref: string | null; courseId: string | null; atMs: number };
export type WalletReal = { enabled: boolean; canTopup: boolean; block: string | null; entry: number; minTopup: number; amounts: number[]; balance: number; firstLoad: boolean; pending: { ref: string; amount: number } | null; movements: MovimientoReal[] };
export type LeccionReal = { id: string; module: string; title: string; order: number; minutes: number | null; preview: boolean; done: boolean; locked: boolean };
export type Aula = {
  course: { id: string; title: string; price: number; summary: string };
  enrolled: boolean;
  lessons: LeccionReal[];
  progress: number;
  certificate: string | null;
  modules: (ModuloReal & { owned: boolean })[];
  fullPrice: number;
};
export type MiCurso = { courseId: string; title: string; progress: number; partial?: boolean; certificate: string | null };
export type EstadoPago = { ref: string; status: "pendiente" | "pagado" | "fallido" | "vencido"; amount: number; checkoutUrl: string | null; receiptNo: number | null; verifying?: boolean; conflict?: boolean; review?: boolean };
export type CobroCreado = { ref: string; checkoutUrl: string; payUrl: string; amount: number };
export type Leccion = { id: string; title: string; module: string; embed: string | null; resources: { name: string; url: string }[] };

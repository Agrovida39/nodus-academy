// Sesión del navegador y llamadas a la API propia de Nodus Academy (catálogo, wallet, recargas por PSE con InnovaPay,
// aula y súper admin). Los usuarios son los del proyecto de Firebase de Nodus; el saldo y los cursos viven en su
// base de datos y solo el servidor los toca. Aquí solo se guarda la sesión.

/** Academia con datos reales (base de datos y pagos). Sin esto, todo es la demostración con datos de ejemplo. */
export const REAL = process.env.NEXT_PUBLIC_ACADEMIA_REAL === "1";
// Proyecto de usuarios propio de Nodus Academy (Firebase). Esta llave web es pública por diseño: identifica el
// proyecto, no da permisos. Los usuarios de Nodus no son los de INNOVA.
const LLAVE_WEB = process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "AIzaSyDcBIkuVFs7SGyV4OLrkFC6GAAamF1InRo";
const GUARDADO = "nodus-sesion";
const ADMIN = "nodus-admin";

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
  EMAIL_EXISTS: "Ya hay un usuario con ese correo. Entra con Google o con tu contraseña.",
  WEAK_PASSWORD: "La contraseña debe tener al menos 6 caracteres.",
  OPERATION_NOT_ALLOWED: "Crear usuarios con correo no está activo. Entra con Google.",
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
    localStorage.removeItem(ADMIN);
  } catch {
    /* navegación privada: la sesión dura lo que dure la pestaña */
  }
  // El menú se entera al instante de que alguien entró o salió.
  if (typeof window !== "undefined") window.dispatchEvent(new Event("nodus-sesion"));
};
export const salir = () => guardar(null);

/** Si la sesión abierta ya se reconoció como súper admin (para mostrar la pestaña sin esperar al servidor). */
export function adminGuardado(): boolean {
  try {
    const s = leerSesion();
    return Boolean(s && localStorage.getItem(ADMIN) === s.email);
  } catch {
    return false;
  }
}

/** Pregunta al servidor si la sesión es de un correo autorizado como súper admin, y lo recuerda en este navegador. */
export async function soyAdmin(): Promise<boolean> {
  const r = await api<{ email: string; admin: boolean }>("academia/yo");
  try {
    if (r.admin) localStorage.setItem(ADMIN, leerSesion()?.email ?? r.email);
    else localStorage.removeItem(ADMIN);
  } catch {
    /* navegación privada */
  }
  window.dispatchEvent(new Event("nodus-sesion"));
  return r.admin;
}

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

/** Envía al correo el enlace para crear o cambiar la contraseña (sirve aunque el usuario se haya creado con Google). */
export async function enviarEnlaceClave(email: string): Promise<void> {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${LLAVE_WEB}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-firebase-locale": "es" },
    body: JSON.stringify({ requestType: "PASSWORD_RESET", email: email.trim() }),
  }).catch(() => null);
  if (res?.ok) return;
  const d = (await res?.json().catch(() => null)) as { error?: { message?: string } } | null;
  const codigo = String(d?.error?.message ?? "").split(" ")[0];
  // Si el correo no tiene usuario no se dice: la respuesta es la misma para cualquiera que pregunte.
  if (codigo === "EMAIL_NOT_FOUND") return;
  throw new ErrorApi(ERRORES_INGRESO[codigo] ?? "No pudimos enviar el correo. Revisa tu conexión e intenta de nuevo.", res?.status ?? 0);
}

// Dominio del proyecto de Nodus donde se abre la ventana de Google (dato público, igual que la llave web).
// En los sitios autorizados en Google Cloud (…/__/auth/handler) la ventana de Google se sirve desde el mismo dominio
// (netlify.toml la trae de firebaseapp.com): así el iPhone no la bloquea. En cualquier otro, la de Firebase.
const MISMO_DOMINIO = ["nodus-academy.netlify.app"];
const dominioIngreso = () =>
  typeof window !== "undefined" && MISMO_DOMINIO.includes(window.location.hostname) ? window.location.hostname : (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "project-658171035605.firebaseapp.com");

const ERRORES_GOOGLE: Record<string, string> = {
  "auth/unauthorized-domain": "Falta autorizar este sitio para entrar con Google. Mientras tanto entra con correo y contraseña.",
  "auth/popup-blocked": "El navegador bloqueó la ventana de Google. Permite las ventanas emergentes e intenta de nuevo.",
  "auth/popup-closed-by-user": "Cerraste la ventana de Google antes de terminar.",
  "auth/cancelled-popup-request": "Cerraste la ventana de Google antes de terminar.",
  "auth/user-disabled": "Este usuario está desactivado. Escríbenos para revisarlo.",
  "auth/network-request-failed": "No hay conexión con Google. Revisa tu internet e intenta de nuevo.",
};

async function cargarGoogle() {
  const [{ getApp, getApps, initializeApp }, auth] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
  const app = getApps().length ? getApp() : initializeApp({ apiKey: LLAVE_WEB, authDomain: dominioIngreso() });
  // La sesión la guarda este sitio (igual que con contraseña): Firebase solo se usa para la ventana de Google.
  let a;
  try {
    a = auth.initializeAuth(app, { persistence: auth.inMemoryPersistence, popupRedirectResolver: auth.browserPopupRedirectResolver });
  } catch {
    a = auth.getAuth(app);
  }
  a.languageCode = "es";
  const proveedor = new auth.GoogleAuthProvider();
  proveedor.setCustomParameters({ prompt: "select_account" });
  return { a, proveedor, abrir: auth.signInWithPopup };
}
let google: ReturnType<typeof cargarGoogle> | null = null;
/** Deja lista la ventana de Google antes del clic, para que el navegador no la bloquee. */
export const prepararGoogle = () => (google ??= cargarGoogle().catch((e) => ((google = null), Promise.reject(e))));

const SIN_RESPUESTA = "Google no terminó de responder en este navegador. Entra con tu correo y contraseña; si nunca creaste una, tócala en «Olvidé mi contraseña» y te llega el enlace para crearla.";

/**
 * En el iPhone la ventana de Google a veces nunca devuelve la respuesta (Safari separa el almacenamiento entre
 * sitios) y el botón se quedaba «Abriendo Google…» para siempre. Si la persona vuelve a esta página y en 20 s no hay
 * respuesta, se corta con un mensaje claro.
 */
function sinRespuesta(ms = 20_000) {
  let quitar = () => {};
  const promesa = new Promise<never>((_, rechazar) => {
    let reloj: ReturnType<typeof setTimeout> | undefined;
    let salio = false;
    const ver = () => {
      if (document.visibilityState === "hidden") return void (salio = true);
      if (!salio) return;
      clearTimeout(reloj);
      reloj = setTimeout(() => rechazar(new ErrorApi(SIN_RESPUESTA, 0, { codigo: "sin-respuesta" })), ms);
    };
    const salir = () => void (salio = true);
    document.addEventListener("visibilitychange", ver);
    window.addEventListener("blur", salir);
    window.addEventListener("focus", ver);
    quitar = () => {
      clearTimeout(reloj);
      document.removeEventListener("visibilitychange", ver);
      window.removeEventListener("blur", salir);
      window.removeEventListener("focus", ver);
    };
  });
  return { promesa, quitar };
}

/** Ingreso con la cuenta de Google, sin contraseña. La primera vez crea el usuario de Nodus. */
export async function ingresarConGoogle(): Promise<Sesion> {
  const espera = sinRespuesta();
  try {
    const { a, proveedor, abrir } = await prepararGoogle();
    const { user } = await Promise.race([abrir(a, proveedor), espera.promesa]);
    const t = await user.getIdTokenResult();
    if (!user.email) throw new ErrorApi("Tu cuenta de Google no compartió el correo. Entra con correo y contraseña.", 0);
    const s: Sesion = { email: user.email, idToken: t.token, refreshToken: user.refreshToken, vence: new Date(t.expirationTime).getTime() };
    guardar(s);
    return s;
  } catch (e) {
    if (e instanceof ErrorApi) throw e;
    const codigo = String((e as { code?: string } | null)?.code ?? "");
    throw new ErrorApi(ERRORES_GOOGLE[codigo] ?? "No pudimos entrar con Google. Intenta de nuevo o entra con correo y contraseña.", 0, { codigo });
  } finally {
    espera.quitar();
  }
}

/** Crea el usuario con correo y contraseña y le manda el correo para confirmar su dirección. */
export async function registrar(email: string, clave: string): Promise<Sesion> {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${LLAVE_WEB}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password: clave, returnSecureToken: true }),
  }).catch(() => null);
  const d = (await res?.json().catch(() => null)) as { idToken?: string; refreshToken?: string; expiresIn?: string; email?: string; error?: { message?: string } } | null;
  if (!res?.ok || !d?.idToken || !d.refreshToken) {
    const codigo = String(d?.error?.message ?? "").split(" ")[0];
    throw new ErrorApi(ERRORES_INGRESO[codigo] ?? "No pudimos crear tu usuario. Revisa tu conexión e intenta de nuevo.", res?.status ?? 0);
  }
  const s: Sesion = { email: d.email ?? email.trim(), idToken: d.idToken, refreshToken: d.refreshToken, vence: Date.now() + Number(d.expiresIn ?? 3600) * 1000 };
  guardar(s);
  // Si el correo de confirmación no sale, el usuario igual queda creado: no se detiene el ingreso.
  await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${LLAVE_WEB}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-firebase-locale": "es" },
    body: JSON.stringify({ requestType: "VERIFY_EMAIL", idToken: d.idToken }),
  }).catch(() => null);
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

/** Llamada a la API de Nodus. `ruta` va sin la barra inicial ni «api/»: "academia/wallet", "admin/resumen". */
export async function api<T>(ruta: string, o: { cuerpo?: unknown; publico?: boolean } = {}): Promise<T> {
  const t = o.publico ? null : await token();
  if (!o.publico && !t) throw new ErrorApi("Tu sesión terminó. Ingresa de nuevo.", 401);
  const res = await fetch(`/api/${ruta}`, {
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

/**
 * Llamada que responde por partes (NDJSON, una línea por evento), como el chat de Nodus IA. Si el servidor responde con
 * un error JSON normal, se lanza igual que en `api`.
 */
export async function apiFlujo<E>(ruta: string, cuerpo: unknown, alEvento: (e: E) => void, senal?: AbortSignal): Promise<void> {
  const t = await token();
  if (!t) throw new ErrorApi("Tu sesión terminó. Ingresa de nuevo.", 401);
  const res = await fetch(`/api/${ruta}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${t}` }, body: JSON.stringify(cuerpo), cache: "no-store", signal: senal }).catch((e) => {
    if (senal?.aborted) throw e;
    return null;
  });
  if (!res?.ok || !res.body || !(res.headers.get("content-type") ?? "").includes("ndjson")) {
    const d = ((await res?.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    if (res?.status === 401) guardar(null);
    throw new ErrorApi(typeof d.error === "string" ? d.error : "No pudimos conectar con la academia. Intenta de nuevo en un momento.", res?.status ?? 0, d);
  }
  const lector = res.body.getReader();
  const dec = new TextDecoder();
  let resto = "";
  for (;;) {
    const { value, done } = await lector.read();
    if (done) break;
    resto += dec.decode(value, { stream: true });
    const lineas = resto.split("\n");
    resto = lineas.pop() ?? "";
    for (const l of lineas) if (l.trim()) alEvento(JSON.parse(l) as E);
  }
  if (resto.trim()) alEvento(JSON.parse(resto) as E);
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
export type EstadoPago = { ref: string; status: "pendiente" | "pagado" | "fallido" | "vencido"; amount: number; checkoutUrl: string | null; payUrl?: string | null; receiptNo: number | null; verifying?: boolean; conflict?: boolean; review?: boolean };
export type CobroCreado = { ref: string; checkoutUrl: string; payUrl: string; amount: number };
export type Leccion = { id: string; title: string; module: string; embed: string | null; resources: { name: string; url: string }[] };
export type PreguntaPractica = { id: string; question: string; options: string[] };
export type Practica = { questions: PreguntaPractica[]; answered: boolean; nextReviewMs: number | null };
export type ResultadoPractica = { results: { id: string; correct: boolean; answer: number; explanation: string }[]; score: number; total: number; nextReviewMs: number };
export type Repaso = { pending: number; questions: (PreguntaPractica & { courseId: string; course: string; lessonId: string; lesson: string })[] };

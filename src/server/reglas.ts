// Reglas del wallet de Nodus Academy (sin base de datos): qué recargas se aceptan, qué tiene desbloqueado cada
// estudiante y cuánto cuesta cada compra. El servidor es el único que decide; estas funciones no guardan nada.

/** Error con mensaje para la persona. `datos` viaja en la respuesta (por ejemplo, cuánto saldo falta). */
export class ErrorAcademia extends Error {
  estado: number;
  datos: Record<string, unknown> | null;
  constructor(mensaje: string, datos: Record<string, unknown> | null = null, estado = 400) {
    super(mensaje);
    this.estado = estado;
    this.datos = datos;
  }
}

export type ConfigWallet = {
  /** Primera carga mínima: el ingreso a la academia. */
  entrada: number;
  /** Recarga mínima después de la primera. */
  minRecarga: number;
  /** Valores sugeridos en la pantalla de recarga. */
  montos: number[];
};
export const CONFIG_INICIAL: ConfigWallet = { entrada: 200_000, minRecarga: 50_000, montos: [50_000, 100_000, 200_000, 300_000, 500_000] };
/** Tope por cobro de la pasarela y piso de un cobro por PSE. */
export const RECARGA_MAX = 20_000_000;
export const RECARGA_MIN = 10_000;
/** Saldo máximo de una wallet: es un anticipo para cursos, no una cuenta de ahorro. */
export const SALDO_MAX = 30_000_000;

export const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-CO")}`;
const valor = (v: unknown, porDefecto: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= RECARGA_MIN && n <= RECARGA_MAX ? n : porDefecto;
};

export function aConfig(x: Record<string, unknown> | undefined | null): ConfigWallet {
  const minRecarga = valor(x?.minRecarga, CONFIG_INICIAL.minRecarga);
  const entrada = Math.max(minRecarga, valor(x?.entrada, CONFIG_INICIAL.entrada));
  const montos = Array.isArray(x?.montos) ? [...new Set(x.montos.map((a) => Math.round(Number(a))).filter((a) => Number.isFinite(a) && a >= minRecarga && a <= RECARGA_MAX))].sort((a, b) => a - b).slice(0, 8) : [];
  return { entrada, minRecarga, montos: montos.length ? montos : CONFIG_INICIAL.montos.filter((a) => a >= minRecarga) };
}

/** ¿Por qué no se puede recargar ese valor? (null = sí se puede). */
export function errorRecarga(monto: number, primera: boolean, saldo: number, cfg: ConfigWallet): string | null {
  if (!Number.isInteger(monto) || monto <= 0) return "Escribe un valor en pesos, sin centavos.";
  if (monto % 1000 !== 0) return "La recarga va en miles de pesos (por ejemplo, $50.000).";
  if (primera && monto < cfg.entrada) return `La primera carga es de ${pesos(cfg.entrada)} o más.`;
  if (monto < cfg.minRecarga) return `La recarga mínima es de ${pesos(cfg.minRecarga)}.`;
  if (monto > RECARGA_MAX) return `Cada recarga puede ser de hasta ${pesos(RECARGA_MAX)}.`;
  if (saldo + monto > SALDO_MAX) return `Tu wallet puede tener hasta ${pesos(SALDO_MAX)} de saldo.`;
  return null;
}

/** Lo que el estudiante tiene de un curso: todo, algunos módulos o nada. */
export type Acceso = { completo: boolean; modulos: string[]; lecciones: string[]; gastado: number; vistas: string[] };
export const SIN_ACCESO: Acceso = { completo: false, modulos: [], lecciones: [], gastado: 0, vistas: [] };
const textos = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function accesoDe(m: Record<string, unknown> | undefined | null): Acceso {
  if (!m) return SIN_ACCESO;
  return { completo: m.completo === true, modulos: textos(m.modulos), lecciones: textos(m.lecciones), gastado: Math.max(0, Math.round(Number(m.gastado ?? 0)) || 0), vistas: textos(m.vistas) };
}

export type LeccionBase = { id: string; modulo: string; titulo: string; minutos: number; gratis: boolean };
/** Las lecciones compradas se guardan también por id: si se renombra el módulo, el estudiante no pierde lo que pagó. */
export const tieneLeccion = (a: Acceso, l: LeccionBase) => a.completo || a.modulos.includes(l.modulo) || a.lecciones.includes(l.id);
export const puedeVer = (a: Acceso, l: LeccionBase) => l.gratis || tieneLeccion(a, l);

export type Oferta = { name: string; lessons: number; minutes: number; price: number | null; owned: boolean };

/** Módulos del curso en su orden, con su precio suelto (null = solo con el curso completo) y si ya es del estudiante. */
export function ofertas(lecciones: LeccionBase[], precios: Record<string, number>, a: Acceso): Oferta[] {
  const out: Oferta[] = [];
  for (const l of lecciones) {
    let m = out.find((x) => x.name === l.modulo);
    if (!m) {
      const p = Math.round(Number(precios[l.modulo]));
      m = { name: l.modulo, lessons: 0, minutes: 0, price: l.modulo && Number.isFinite(p) && p > 0 ? p : null, owned: a.completo || a.modulos.includes(l.modulo) };
      out.push(m);
    }
    m.lessons++;
    m.minutes += l.minutos;
  }
  return out;
}

/** Lo que falta pagar por el curso completo: nunca más que su precio menos lo ya pagado en módulos. */
export function precioCompleto(precioCurso: number, of: Oferta[], gastado: number) {
  const resto = Math.max(0, Math.round(precioCurso) - gastado);
  const faltan = of.filter((m) => !m.owned);
  if (!faltan.length) return 0;
  return faltan.every((m) => m.price !== null) ? Math.min(resto, faltan.reduce((s, m) => s + (m.price ?? 0), 0)) : resto;
}

export type Compra = { valor: number; modulos: string[]; lecciones: string[]; completo: boolean; concepto: string };

/**
 * Qué se descuenta y qué se desbloquea. `modulos` null = el curso completo.
 * Si con esta compra completa todos los módulos, queda con el curso completo y no paga más de lo que faltaba.
 */
export function planCompra(e: { titulo: string; precio: number; lecciones: LeccionBase[]; precios: Record<string, number>; acceso: Acceso; modulos: string[] | null }): Compra {
  if (e.acceso.completo) throw new ErrorAcademia("Ya tienes este curso.");
  if (!(e.precio > 0)) throw new ErrorAcademia("Este curso es gratis: inscríbete sin pagar.");
  const of = ofertas(e.lecciones, e.precios, e.acceso);
  const todo = precioCompleto(e.precio, of, e.acceso.gastado);
  if (e.modulos === null) return { valor: todo, modulos: [], lecciones: [], completo: true, concepto: `Curso completo: ${e.titulo}`.slice(0, 200) };
  const pedidos = [...new Set(e.modulos)];
  if (!pedidos.length || pedidos.length > 40) throw new ErrorAcademia("Elige el módulo que quieres desbloquear.");
  let total = 0;
  for (const nombre of pedidos) {
    const m = of.find((x) => x.name === nombre);
    if (!m) throw new ErrorAcademia("Ese módulo no existe en este curso.");
    if (m.owned) throw new ErrorAcademia(`Ya tienes el módulo «${nombre}».`);
    if (m.price === null) throw new ErrorAcademia(`El módulo «${nombre}» solo se desbloquea con el curso completo.`);
    total += m.price;
  }
  if (of.every((m) => m.owned || pedidos.includes(m.name))) return { valor: Math.min(total, todo), modulos: [], lecciones: [], completo: true, concepto: `Curso completo: ${e.titulo}`.slice(0, 200) };
  return {
    valor: total,
    modulos: pedidos,
    lecciones: e.lecciones.filter((l) => pedidos.includes(l.modulo)).map((l) => l.id),
    completo: false,
    concepto: `${pedidos.length === 1 ? `Módulo «${pedidos[0]}»` : `${pedidos.length} módulos`} · ${e.titulo}`.slice(0, 200),
  };
}

/** Dirección para ver el video dentro de la página (YouTube y Vimeo); cualquier otro enlace https se usa tal cual. */
/** Un video subido a Bunny se guarda como «bunny:<id>». Devuelve el id, o null si no es uno. */
export function videoBunny(v: unknown): string | null {
  return typeof v === "string" ? (/^bunny:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(v)?.[1]?.toLowerCase() ?? null) : null;
}

export function incrustar(url: unknown): string | null {
  if (typeof url !== "string" || !/^https:\/\//i.test(url)) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  const id = /^[\w-]{6,20}$/;
  if (host === "youtu.be" && id.test(u.pathname.slice(1))) return `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}`;
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    const v = u.searchParams.get("v") ?? (/^\/(embed|shorts|live)\/([\w-]+)/.exec(u.pathname)?.[2] || "");
    return id.test(v) ? `https://www.youtube-nocookie.com/embed/${v}` : null;
  }
  if (host === "vimeo.com" && /^\/\d+$/.test(u.pathname)) return `https://player.vimeo.com/video${u.pathname}`;
  return u.toString();
}

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export type CursoGuardado = {
  titulo: string;
  resumen: string;
  grupo: string;
  portada: string | null;
  precio: number;
  aliado: { nombre: string; parte: number } | null;
  modulos: { nombre: string; precio: number | null }[];
  lecciones: LeccionBase[];
  videos: Record<string, string>;
};

/** Revisa y ordena un curso que llega del editor del súper admin. Lanza ErrorAcademia con lo que falta. */
export function limpiarCurso(x: unknown): CursoGuardado {
  const c = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const titulo = texto(c.titulo, 120);
  if (titulo.length < 3) throw new ErrorAcademia("Ponle un título al curso.");
  const precio = Math.round(Number(c.precio));
  if (!Number.isInteger(precio) || precio < 0 || precio > RECARGA_MAX || precio % 1000 !== 0) throw new ErrorAcademia("El precio del curso va en miles de pesos (o 0 si es gratis).");
  const portada = texto(c.portada, 500);
  if (portada && !/^(https:\/\/|\/cursos\/[\w-]+\.(webp|jpg|png)$)/.test(portada)) throw new ErrorAcademia("La portada debe ser un enlace https.");
  const modulos: CursoGuardado["modulos"] = [];
  for (const m of Array.isArray(c.modulos) ? c.modulos.slice(0, 40) : []) {
    const nombre = texto((m as Record<string, unknown>)?.nombre, 100);
    if (!nombre) throw new ErrorAcademia("Cada módulo necesita un nombre.");
    if (modulos.some((y) => y.nombre === nombre)) throw new ErrorAcademia(`Hay dos módulos llamados «${nombre}».`);
    // El curso se vende completo: un módulo no guarda precio propio.
    modulos.push({ nombre, precio: null });
  }
  const lecciones: LeccionBase[] = [];
  const videos: Record<string, string> = {};
  for (const l of Array.isArray(c.lecciones) ? c.lecciones.slice(0, 400) : []) {
    const y = (l ?? {}) as Record<string, unknown>;
    const id = texto(y.id, 40);
    if (!/^[\w-]{1,40}$/.test(id) || lecciones.some((z) => z.id === id)) throw new ErrorAcademia("Cada video necesita un identificador único.");
    const t = texto(y.titulo, 140);
    if (!t) throw new ErrorAcademia("Cada video necesita un título.");
    const modulo = texto(y.modulo, 100);
    if (!modulos.some((m) => m.nombre === modulo)) throw new ErrorAcademia(`El video «${t}» está en un módulo que no existe.`);
    const video = texto(y.video, 500);
    if (video && !incrustar(video) && !videoBunny(video)) throw new ErrorAcademia(`El enlace del video «${t}» no es válido: debe empezar por https://.`);
    if (video) videos[id] = video;
    lecciones.push({ id, modulo, titulo: t, minutos: Math.min(600, Math.max(0, Math.round(Number(y.minutos)) || 0)), gratis: y.gratis === true });
  }
  // Las lecciones quedan agrupadas en el orden de los módulos.
  lecciones.sort((a, b) => modulos.findIndex((m) => m.nombre === a.modulo) - modulos.findIndex((m) => m.nombre === b.modulo));
  let aliado: CursoGuardado["aliado"] = null;
  const al = c.aliado as Record<string, unknown> | null | undefined;
  if (al && texto(al.nombre, 80)) {
    const parte = Math.round(Number(al.parte));
    if (!Number.isInteger(parte) || parte < 0 || parte > 100) throw new ErrorAcademia("La parte del aliado es un porcentaje entre 0 y 100.");
    aliado = { nombre: texto(al.nombre, 80), parte };
  }
  return { titulo, resumen: texto(c.resumen, 400), grupo: texto(c.grupo, 60), portada: portada || null, precio, aliado, modulos, lecciones, videos };
}

/** Para publicar un curso tiene que poder venderse y verse. Devuelve lo que falta (vacío = listo). */
export function faltaParaPublicar(c: CursoGuardado): string[] {
  const falta: string[] = [];
  if (!c.lecciones.length) falta.push("Agrega al menos un video.");
  const sinVideo = c.lecciones.filter((l) => !c.videos[l.id]);
  if (sinVideo.length) falta.push(`${sinVideo.length === 1 ? "Falta el enlace de 1 video" : `Faltan los enlaces de ${sinVideo.length} videos`}: ${sinVideo.slice(0, 3).map((l) => `«${l.titulo}»`).join(", ")}${sinVideo.length > 3 ? "…" : ""}.`);
  const vacios = c.modulos.filter((m) => !c.lecciones.some((l) => l.modulo === m.nombre));
  if (vacios.length) falta.push(`El módulo «${vacios[0].nombre}» no tiene videos.`);
  return falta;
}

// La academia de Nodus en su propia base de datos: catálogo, wallet, recargas por PSE (InnovaPay como pasarela),
// compras con saldo, aula y lo que administra el súper admin. Todo el dinero se mueve dentro de transacciones.
//
// Colecciones (Firestore del proyecto de Nodus, cerradas al navegador):
//   cursos/{id}                      temario y precios          cursos/{id}/privado/videos   enlaces de los videos
//   wallets/{uid}                    saldo del estudiante       wallets/{uid}/movimientos    recargas y compras
//   cobros/{referencia}              cada recarga pedida        matriculas/{curso}_{uid}     lo que tiene desbloqueado
//   ventas/{id}                      cada compra (para métricas y reparto con aliados)       config/wallet
import { randomBytes } from "node:crypto";
import { AggregateField, FieldValue, type DocumentData, type Firestore, type Query } from "firebase-admin/firestore";
import type { Aula, Catalogo, CobroCreado, CursoReal, EstadoPago, Leccion, MiCurso, MovimientoReal, WalletReal } from "../lib/nodus.ts";
import { bunny, reproductorBunny, type PlataformaVideo } from "./bunny.ts";
import type { Pasarela } from "./innovapay.ts";
import { accesoDe, aConfig, errorRecarga, ErrorAcademia, faltaParaPublicar, incrustar, limpiarCurso, videoBunny, ofertas, pesos, planCompra, precioCompleto, puedeVer, SIN_ACCESO, type ConfigWallet, type CursoGuardado, type LeccionBase } from "./reglas.ts";
import type { Usuario } from "./sesion.ts";

const num = (v: unknown) => Math.max(0, Math.round(Number(v)) || 0);
const texto = (v: unknown) => (typeof v === "string" ? v : "");
const ACADEMIA = { id: "nodus", name: "Nodus Academy", slug: "nodus" };

export type Curso = { id: string; titulo: string; resumen: string; grupo: string; portada: string | null; precio: number; estado: "publicado" | "borrador"; orden: number; aliado: { nombre: string; parte: number } | null; modulos: { nombre: string; precio: number | null }[]; lecciones: LeccionBase[] };

function aCurso(id: string, d: DocumentData): Curso {
  const modulos = (Array.isArray(d.modulos) ? d.modulos : []).map((m: DocumentData) => ({ nombre: texto(m?.nombre), precio: num(m?.precio) || null })).filter((m: { nombre: string }) => m.nombre);
  const lecciones = (Array.isArray(d.lecciones) ? d.lecciones : []).map((l: DocumentData) => ({ id: texto(l?.id), modulo: texto(l?.modulo), titulo: texto(l?.titulo), minutos: num(l?.minutos), gratis: l?.gratis === true })).filter((l: LeccionBase) => l.id);
  const aliado = d.aliado && texto(d.aliado.nombre) ? { nombre: texto(d.aliado.nombre), parte: Math.min(100, num(d.aliado.parte)) } : null;
  return { id, titulo: texto(d.titulo), resumen: texto(d.resumen), grupo: texto(d.grupo), portada: texto(d.portada) || null, precio: num(d.precio), estado: d.estado === "publicado" ? "publicado" : "borrador", orden: Number(d.orden) || 0, aliado, modulos, lecciones };
}
// Los cursos se venden completos: los módulos solo ordenan los videos y no tienen precio propio (si un curso viejo
// guardó precios por módulo, no se usan).
const precios = (_c: Curso): Record<string, number> => ({});
const cursoRef = (db: Firestore, id: string) => db.collection("cursos").doc(id);
const walletRef = (db: Firestore, uid: string) => db.collection("wallets").doc(uid);
const matriculaRef = (db: Firestore, cursoId: string, uid: string) => db.collection("matriculas").doc(`${cursoId}_${uid}`);
const idValido = (id: string) => /^[\w-]{1,80}$/.test(id);

export async function cursoPublicado(db: Firestore, id: string): Promise<Curso> {
  const s = idValido(id) ? await cursoRef(db, id).get() : null;
  const c = s?.exists ? aCurso(s.id, s.data()!) : null;
  if (!c || c.estado !== "publicado") throw new ErrorAcademia("Este curso no está disponible.", null, 404);
  return c;
}

export async function config(db: Firestore): Promise<ConfigWallet> {
  return aConfig((await db.doc("config/wallet").get()).data());
}

function aCursoReal(c: Curso): CursoReal {
  return { id: c.id, title: c.titulo, summary: c.resumen, category: c.grupo, price: c.precio, hours: null, photo: c.portada, lessons: c.lecciones.length, minutes: c.lecciones.reduce((s, l) => s + l.minutos, 0), modules: ofertas(c.lecciones, precios(c), SIN_ACCESO).map(({ name, lessons, minutes, price }) => ({ name, lessons, minutes, price })) };
}

/** Catálogo público: solo los cursos publicados, sin enlaces de video. */
export async function catalogo(db: Firestore): Promise<Catalogo> {
  const [snap, cfg] = await Promise.all([db.collection("cursos").where("estado", "==", "publicado").get(), config(db)]);
  const cursos = snap.docs.map((d) => aCurso(d.id, d.data())).sort((a, b) => a.orden - b.orden || a.titulo.localeCompare(b.titulo, "es"));
  return { company: ACADEMIA, wallet: { enabled: true, entry: cfg.entrada, minTopup: cfg.minRecarga, amounts: cfg.montos }, courses: cursos.map(aCursoReal) };
}

export async function estadoWallet(db: Firestore, u: Usuario, pasarela: Pasarela): Promise<WalletReal> {
  const ref = walletRef(db, u.uid);
  const [w, movs, cfg] = await Promise.all([ref.get(), ref.collection("movimientos").orderBy("creadoMs", "desc").limit(30).get(), config(db)]);
  const d = w.data() ?? {};
  const p = d.pendiente as DocumentData | null | undefined;
  const movements: MovimientoReal[] = movs.docs.map((m) => {
    const x = m.data();
    return { id: m.id, kind: x.tipo === "recarga" ? "recarga" : "compra", amount: Math.round(Number(x.valor)) || 0, balance: num(x.saldo), concept: texto(x.concepto), ref: texto(x.ref) || null, courseId: texto(x.cursoId) || null, atMs: num(x.creadoMs) };
  });
  const lista = pasarela.lista();
  return { enabled: true, canTopup: lista, block: lista ? null : "Los pagos por PSE todavía no están activos. Vuelve pronto.", entry: cfg.entrada, minTopup: cfg.minRecarga, amounts: cfg.montos, balance: num(d.saldo), firstLoad: num(d.recargas) === 0, pending: p && num(p.venceMs) > Date.now() ? { ref: texto(p.ref), amount: num(p.valor) } : null, movements };
}

/** Pide un cobro por PSE para recargar. El saldo NO cambia aquí: entra cuando InnovaPay confirma el pago. */
export async function crearRecarga(db: Firestore, u: Usuario, monto: number, pasarela: Pasarela, origen: string): Promise<CobroCreado> {
  if (!pasarela.lista()) throw new ErrorAcademia("Los pagos por PSE todavía no están activos. Vuelve pronto.", { code: "pagos_inactivos" }, 503);
  const ref = walletRef(db, u.uid);
  const [w, cfg] = await Promise.all([ref.get(), config(db)]);
  const d = w.data() ?? {};
  const problema = errorRecarga(monto, num(d.recargas) === 0, num(d.saldo), cfg);
  if (problema) throw new ErrorAcademia(problema);
  const ahora = Date.now();
  const p = d.pendiente as DocumentData | null | undefined;
  if (p && num(p.venceMs) > ahora) {
    // El mismo valor con el cobro todavía abierto: se devuelve ese en vez de abrir otro.
    if (num(p.valor) === monto && texto(p.pagar)) return { ref: texto(p.ref), checkoutUrl: texto(p.pagar), payUrl: texto(p.pagar), amount: monto };
    if (ahora - num(p.creadoMs) < 20_000) throw new ErrorAcademia("Acabas de abrir un pago. Espera unos segundos antes de abrir otro.", { code: "espera" }, 429);
  }
  const referencia = `nd-${randomBytes(12).toString("hex")}`;
  const cobroRef = db.collection("cobros").doc(referencia);
  await cobroRef.set({ uid: u.uid, email: u.email, nombre: u.nombre, valor: monto, estado: "creando", creadoMs: ahora });
  const cobro = await pasarela.crear({ amount: monto, reference: referencia, description: "Recarga de wallet · Nodus Academy", payer: { name: u.nombre, email: u.email }, ...(origen.startsWith("https://") ? { returnUrl: `${origen}/academia/estudiante?pago=${referencia}` } : {}) });
  const lote = db.batch();
  lote.update(cobroRef, { estado: "pendiente", ip: cobro.ref, pagar: cobro.payUrl, venceMs: cobro.expiresAtMs });
  lote.set(ref, { uid: u.uid, email: u.email, nombre: u.nombre, pendiente: { ref: referencia, valor: monto, pagar: cobro.payUrl, venceMs: cobro.expiresAtMs, creadoMs: ahora }, actualizadoMs: ahora }, { merge: true });
  await lote.commit();
  return { ref: referencia, checkoutUrl: cobro.payUrl, payUrl: cobro.payUrl, amount: monto };
}

/** Entra el saldo de una recarga pagada. Se puede llamar muchas veces: solo acredita la primera. */
async function acreditar(db: Firestore, referencia: string, pagado: number) {
  const cRef = db.collection("cobros").doc(referencia);
  await db.runTransaction(async (t) => {
    const c = (await t.get(cRef)).data();
    if (!c || c.estado === "pagado" || c.estado === "revision") return;
    // Lo que InnovaPay dice que se pagó tiene que ser lo que se pidió; si no, no se acredita y queda para revisión.
    if (pagado !== num(c.valor)) return void t.update(cRef, { estado: "revision", pagadoReportado: pagado, actualizadoMs: Date.now() });
    const wRef = walletRef(db, texto(c.uid));
    const w = (await t.get(wRef)).data() ?? {};
    const ahora = Date.now();
    const saldo = num(w.saldo) + num(c.valor);
    const p = w.pendiente as DocumentData | null | undefined;
    t.set(wRef, { uid: c.uid, email: c.email, saldo, cargado: num(w.cargado) + num(c.valor), recargas: num(w.recargas) + 1, pendiente: p && p.ref !== referencia ? p : null, actualizadoMs: ahora }, { merge: true });
    t.set(wRef.collection("movimientos").doc(referencia), { tipo: "recarga", valor: num(c.valor), saldo, concepto: "Recarga de wallet por PSE", ref: referencia, cursoId: null, creadoMs: ahora });
    t.update(cRef, { estado: "pagado", pagadoMs: ahora });
  });
}

async function cerrar(db: Firestore, referencia: string, estado: "fallido" | "vencido") {
  const cRef = db.collection("cobros").doc(referencia);
  await db.runTransaction(async (t) => {
    const c = (await t.get(cRef)).data();
    if (!c || c.estado !== "pendiente") return;
    const wRef = walletRef(db, texto(c.uid));
    const w = (await t.get(wRef)).data();
    t.update(cRef, { estado, actualizadoMs: Date.now() });
    if (w?.pendiente?.ref === referencia) t.update(wRef, { pendiente: null });
  });
}

/**
 * Estado de una recarga. Mientras esté abierta se le pregunta a InnovaPay (la única fuente de verdad) y, si ya
 * está pagada, el saldo entra en ese momento. `aviso` = llamada del aviso de InnovaPay: vuelve a preguntar aunque
 * aquí figure cerrada, por si el banco confirmó tarde.
 */
export async function revisarCobro(db: Firestore, referencia: string, pasarela: Pasarela, o: { uid?: string; aviso?: boolean } = {}): Promise<EstadoPago> {
  const cRef = db.collection("cobros").doc(referencia);
  let c = /^nd-[0-9a-f]{24}$/.test(referencia) ? (await cRef.get()).data() : undefined;
  if (!c || (o.uid && c.uid !== o.uid)) throw new ErrorAcademia("Pago no encontrado.", null, 404);
  const abierto = c.estado === "pendiente" || (o.aviso && (c.estado === "fallido" || c.estado === "vencido"));
  if (abierto && texto(c.ip)) {
    const r = await pasarela.consultar(texto(c.ip));
    if (r && r.reference === referencia) {
      if (r.status === "paid") await acreditar(db, referencia, r.amount);
      else if (r.status === "failed" || r.status === "expired") await cerrar(db, referencia, r.status === "failed" ? "fallido" : "vencido");
      c = (await cRef.get()).data() ?? c;
    }
  }
  const estado = c.estado === "pagado" || c.estado === "fallido" || c.estado === "vencido" ? (c.estado as "pagado" | "fallido" | "vencido") : "pendiente";
  return { ref: referencia, status: estado, amount: num(c.valor), checkoutUrl: estado === "pendiente" ? texto(c.pagar) || null : null, payUrl: texto(c.pagar) || null, receiptNo: null, review: c.estado === "revision" };
}

export async function accesoA(db: Firestore, cursoId: string, u: Usuario | null) {
  return u ? accesoDe((await matriculaRef(db, cursoId, u.uid).get()).data()) : SIN_ACCESO;
}

export async function aula(db: Firestore, cursoId: string, u: Usuario | null): Promise<Aula> {
  const [c, a] = [await cursoPublicado(db, cursoId), await accesoA(db, cursoId, u)];
  const of = ofertas(c.lecciones, precios(c), a);
  const lessons = c.lecciones.map((l, i) => ({ id: l.id, module: l.modulo, title: l.titulo, order: i + 1, minutes: l.minutos, preview: l.gratis, done: a.vistas.includes(l.id), locked: !puedeVer(a, l) }));
  const vistas = lessons.filter((l) => l.done).length;
  return { course: { id: c.id, title: c.titulo, price: c.precio, summary: c.resumen }, enrolled: a.completo, lessons, progress: lessons.length ? Math.round((vistas / lessons.length) * 100) : 0, certificate: null, modules: of, fullPrice: a.completo ? 0 : precioCompleto(c.precio, of, a.gastado) };
}

export async function leccion(db: Firestore, cursoId: string, leccionId: string, u: Usuario): Promise<Leccion> {
  const [c, a] = [await cursoPublicado(db, cursoId), await accesoA(db, cursoId, u)];
  const l = c.lecciones.find((x) => x.id === leccionId);
  if (!l) throw new ErrorAcademia("Ese video no existe en este curso.", null, 404);
  if (!puedeVer(a, l)) throw new ErrorAcademia("Desbloquea el curso para ver este video.", { code: "bloqueado" }, 403);
  const v = (await cursoRef(db, cursoId).collection("privado").doc("videos").get()).data();
  const guardado = v?.videos?.[l.id];
  const enBunny = videoBunny(guardado);
  return { id: l.id, title: l.titulo, module: l.modulo, embed: enBunny ? reproductorBunny(enBunny) : incrustar(guardado), resources: [] };
}

export async function marcarVista(db: Firestore, u: Usuario, cursoId: string, leccionId: string, vista: boolean) {
  const [c, a] = [await cursoPublicado(db, cursoId), await accesoA(db, cursoId, u)];
  const l = c.lecciones.find((x) => x.id === leccionId);
  if (!l || !puedeVer(a, l)) throw new ErrorAcademia("Desbloquea el curso para ver este video.", { code: "bloqueado" }, 403);
  await matriculaRef(db, cursoId, u.uid).set({ uid: u.uid, email: u.email, cursoId, vistas: vista ? FieldValue.arrayUnion(l.id) : FieldValue.arrayRemove(l.id), actualizadoMs: Date.now() }, { merge: true });
  return { ok: true };
}

/** Compra con el saldo: descuenta del wallet y desbloquea en la misma transacción (o no pasa nada). */
export async function comprar(db: Firestore, u: Usuario, cursoId: string, modulos: string[] | null) {
  if (modulos !== null) throw new ErrorAcademia("Los cursos se compran completos.");
  if (!idValido(cursoId)) throw new ErrorAcademia("Este curso no está disponible.", null, 404);
  return db.runTransaction(async (t) => {
    const cs = await t.get(cursoRef(db, cursoId));
    const c = cs.exists ? aCurso(cs.id, cs.data()!) : null;
    if (!c || c.estado !== "publicado") throw new ErrorAcademia("Este curso no está disponible.", null, 404);
    const mRef = matriculaRef(db, cursoId, u.uid);
    const wRef = walletRef(db, u.uid);
    const [m, w] = [(await t.get(mRef)).data(), (await t.get(wRef)).data() ?? {}];
    const a = accesoDe(m);
    const plan = planCompra({ titulo: c.titulo, precio: c.precio, lecciones: c.lecciones, precios: precios(c), acceso: a, modulos });
    const saldo = num(w.saldo);
    if (saldo < plan.valor) throw new ErrorAcademia(`Te faltan ${pesos(plan.valor - saldo)} para desbloquearlo. Recarga tu wallet y vuelve a intentarlo.`, { code: "saldo", missing: plan.valor - saldo, price: plan.valor, balance: saldo });
    const ahora = Date.now();
    const nuevo = saldo - plan.valor;
    t.set(wRef, { uid: u.uid, email: u.email, saldo: nuevo, gastado: num(w.gastado) + plan.valor, actualizadoMs: ahora }, { merge: true });
    t.set(wRef.collection("movimientos").doc(), { tipo: "compra", valor: -plan.valor, saldo: nuevo, concepto: plan.concepto, ref: null, cursoId, creadoMs: ahora });
    t.set(mRef, { uid: u.uid, email: u.email, cursoId, completo: plan.completo, modulos: plan.completo ? [] : [...new Set([...a.modulos, ...plan.modulos])], lecciones: plan.completo ? [] : [...new Set([...a.lecciones, ...plan.lecciones])], gastado: a.gastado + plan.valor, creadoMs: num(m?.creadoMs) || ahora, actualizadoMs: ahora }, { merge: true });
    t.set(db.collection("ventas").doc(), { uid: u.uid, email: u.email, cursoId, titulo: c.titulo, valor: plan.valor, completo: plan.completo, modulos: plan.modulos, aliado: c.aliado, parteAliado: c.aliado ? Math.round((plan.valor * c.aliado.parte) / 100) : 0, creadoMs: ahora });
    return { ok: true, amount: plan.valor, balance: nuevo, full: plan.completo, modules: plan.modulos };
  });
}

/** Cursos gratis: se desbloquean sin tocar el wallet. */
export async function inscribir(db: Firestore, u: Usuario, cursoId: string) {
  const c = await cursoPublicado(db, cursoId);
  if (c.precio > 0) throw new ErrorAcademia("Este curso se desbloquea con el saldo de tu wallet.");
  const ahora = Date.now();
  await matriculaRef(db, cursoId, u.uid).set({ uid: u.uid, email: u.email, cursoId, completo: true, modulos: [], lecciones: [], creadoMs: ahora, actualizadoMs: ahora }, { merge: true });
  return { ok: true };
}

export async function misCursos(db: Firestore, u: Usuario): Promise<{ courses: MiCurso[] }> {
  const ms = (await db.collection("matriculas").where("uid", "==", u.uid).get()).docs.map((d) => d.data()).filter((m) => m.completo === true || (Array.isArray(m.modulos) && m.modulos.length > 0));
  if (!ms.length) return { courses: [] };
  const cursos = await db.getAll(...ms.map((m) => cursoRef(db, texto(m.cursoId))));
  const courses: MiCurso[] = [];
  ms.forEach((m, i) => {
    const c = cursos[i].exists ? aCurso(cursos[i].id, cursos[i].data()!) : null;
    if (!c || c.estado !== "publicado") return;
    const a = accesoDe(m);
    const vistas = c.lecciones.filter((l) => a.vistas.includes(l.id)).length;
    courses.push({ courseId: c.id, title: c.titulo, progress: c.lecciones.length ? Math.round((vistas / c.lecciones.length) * 100) : 0, partial: !a.completo, certificate: null });
  });
  return { courses };
}

// ───────────────────────────── Súper admin ─────────────────────────────

export type CursoAdmin = Curso & { videos: Record<string, string>; falta: string[] };

export async function cursosAdmin(db: Firestore): Promise<CursoAdmin[]> {
  const snap = await db.collection("cursos").get();
  const cursos = snap.docs.map((d) => aCurso(d.id, d.data())).sort((a, b) => a.orden - b.orden || a.titulo.localeCompare(b.titulo, "es"));
  const privados = cursos.length ? await db.getAll(...cursos.map((c) => cursoRef(db, c.id).collection("privado").doc("videos"))) : [];
  return cursos.map((c, i) => {
    const videos = (privados[i].data()?.videos ?? {}) as Record<string, string>;
    return { ...c, videos, falta: faltaParaPublicar({ ...c, videos } as CursoGuardado) };
  });
}

/** Crea o actualiza un curso desde el editor. Un curso publicado no se puede guardar incompleto. */
export async function guardarCurso(db: Firestore, id: string | null, datos: unknown): Promise<{ id: string; falta: string[] }> {
  const limpio = limpiarCurso(datos);
  const ref = id ? cursoRef(db, id) : db.collection("cursos").doc();
  if (id && !idValido(id)) throw new ErrorAcademia("Ese curso no existe.", null, 404);
  const actual = id ? await ref.get() : null;
  if (id && !actual?.exists) throw new ErrorAcademia("Ese curso no existe.", null, 404);
  const falta = faltaParaPublicar(limpio);
  if (actual?.data()?.estado === "publicado" && falta.length) throw new ErrorAcademia(`Este curso está publicado y quedaría incompleto. ${falta[0]}`, { falta });
  const ahora = Date.now();
  const { videos, ...publico } = limpio;
  const lote = db.batch();
  lote.set(ref, { ...publico, ...(actual?.exists ? {} : { estado: "borrador", orden: ahora, creadoMs: ahora }), actualizadoMs: ahora }, { merge: true });
  lote.set(ref.collection("privado").doc("videos"), { videos, actualizadoMs: ahora });
  await lote.commit();
  return { id: ref.id, falta };
}

/**
 * Lo que impide publicar un curso, sin cambiar nada: temario incompleto o videos de Bunny que todavía se procesan o
 * fallaron. Vacío = se puede publicar.
 */
export async function revisarPublicacion(db: Firestore, id: string, videos: PlataformaVideo = bunny): Promise<{ curso: CursoAdmin; falta: string[] }> {
  const curso = (await cursosAdmin(db)).find((c) => c.id === id);
  if (!curso) throw new ErrorAcademia("Ese curso no existe.", null, 404);
  if (curso.falta.length) return { curso, falta: curso.falta };
  // Los videos subidos a Bunny tienen que estar procesados antes de publicar.
  const enBunny = curso.lecciones.map((l) => ({ l, guid: videoBunny(curso.videos[l.id]) })).filter((x): x is { l: LeccionBase; guid: string } => Boolean(x.guid));
  if (!enBunny.length) return { curso, falta: [] };
  if (!videos.conectado()) throw new ErrorAcademia("Este curso tiene videos subidos a Bunny, pero Bunny no está conectado.", { code: "sin_bunny" }, 503);
  const est = await videos.estados(enBunny.map((x) => x.guid));
  const falta = enBunny.filter((x) => est[x.guid]?.estado !== "listo").map((x) => `El video «${x.l.titulo}» ${est[x.guid]?.estado === "error" ? "falló en Bunny: súbelo de nuevo" : "todavía se está procesando en Bunny"}.`);
  return { curso, falta };
}

export async function cambiarEstado(db: Firestore, id: string, estado: "publicado" | "borrador", videos: PlataformaVideo = bunny) {
  if (estado === "publicado") {
    const { falta } = await revisarPublicacion(db, id, videos);
    if (falta.length) throw new ErrorAcademia(`Todavía no se puede publicar. ${falta[0]}`, { falta });
  } else if (!idValido(id) || !(await cursoRef(db, id).get()).exists) throw new ErrorAcademia("Ese curso no existe.", null, 404);
  await cursoRef(db, id).update({ estado, actualizadoMs: Date.now() });
  return { ok: true, estado };
}

/** Borra un curso en borrador que nadie ha comprado (para limpiar pruebas). Un curso publicado o vendido no se borra. */
export async function borrarCurso(db: Firestore, id: string) {
  const ref = idValido(id) ? cursoRef(db, id) : null;
  const s = ref ? await ref.get() : null;
  if (!ref || !s?.exists) throw new ErrorAcademia("Ese curso no existe.", null, 404);
  if (s.data()?.estado === "publicado") throw new ErrorAcademia("Un curso publicado no se borra: pásalo a borrador primero.");
  const [m, v] = await Promise.all([db.collection("matriculas").where("cursoId", "==", id).limit(1).get(), db.collection("ventas").where("cursoId", "==", id).limit(1).get()]);
  if (!m.empty || !v.empty) throw new ErrorAcademia("Este curso ya tiene estudiantes o ventas: no se puede borrar.");
  await db.recursiveDelete(ref);
  return { ok: true };
}

/** Números del súper admin, calculados sobre la base real. */
/**
 * Cuenta los documentos y suma campos de una consulta. Primero con las consultas de agregación de Firestore (no leen
 * los documentos); si la base no las acepta, lee solo esos campos y suma aquí, para que el panel no se caiga.
 */
async function totales(q: Query, campos: string[] = []): Promise<{ n: number; sumas: Record<string, number> }> {
  try {
    // Una agregación con sumas solo cuenta los documentos que tienen todos esos campos: el número va aparte.
    const [c, s] = await Promise.all([q.count().get(), campos.length ? q.aggregate(Object.fromEntries(campos.map((k) => [k, AggregateField.sum(k)]))).get() : null]);
    const datos = (s?.data() ?? {}) as Record<string, unknown>;
    return { n: c.data().count, sumas: Object.fromEntries(campos.map((k) => [k, num(datos[k])])) };
  } catch (e) {
    console.warn("[academia] agregación no disponible, se suma leyendo los documentos:", (e as Error)?.message);
    const snap = await (campos.length ? q.select(...campos) : q.select()).get();
    const sumas = Object.fromEntries(campos.map((k) => [k, snap.docs.reduce((t, d) => t + num(d.get(k)), 0)]));
    return { n: snap.size, sumas };
  }
}

/** Números del súper admin, calculados sobre la base real. */
export async function resumenAdmin(db: Firestore) {
  const [wallets, recargas, enProceso, ventas, cursos, matriculas, ultimas] = await Promise.all([
    totales(db.collection("wallets"), ["saldo"]),
    totales(db.collection("cobros").where("estado", "==", "pagado"), ["valor"]),
    totales(db.collection("cobros").where("estado", "==", "pendiente")),
    totales(db.collection("ventas"), ["valor", "parteAliado"]),
    totales(db.collection("cursos").where("estado", "==", "publicado")),
    totales(db.collection("matriculas")),
    db.collection("cobros").orderBy("creadoMs", "desc").limit(10).get(),
  ]);
  return {
    wallets: wallets.n,
    saldoEnWallets: wallets.sumas.saldo,
    recargas: { n: recargas.n, total: recargas.sumas.valor, enProceso: enProceso.n },
    ventas: { n: ventas.n, total: ventas.sumas.valor, paraAliados: ventas.sumas.parteAliado },
    cursosPublicados: cursos.n,
    matriculas: matriculas.n,
    ultimosCobros: ultimas.docs.map((d) => ({ ref: d.id, email: texto(d.data().email), valor: num(d.data().valor), estado: texto(d.data().estado), creadoMs: num(d.data().creadoMs) })),
  };
}

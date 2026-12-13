// La academia contra la base de datos (emulador de Firestore) con una pasarela simulada: recargas, saldo, compras,
// acceso a los videos y lo que hace el súper admin. Se corre con `npm test`.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { aula, cambiarEstado, catalogo, comprar, crearRecarga, cursosAdmin, estadoWallet, guardarCurso, inscribir, leccion, marcarVista, misCursos, resumenAdmin, revisarCobro } from "../src/server/academia.ts";
import { base } from "../src/server/base.ts";
import { ErrorAcademia } from "../src/server/reglas.ts";

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "estas pruebas solo corren contra el emulador");
const db = base();
const ana = { uid: "ana", email: "ana@example.com", nombre: "Ana", verificado: true };
const beto = { uid: "beto", email: "beto@example.com", nombre: "Beto", verificado: true };

// Pasarela simulada con el mismo contrato de InnovaPay.
const cobros = new Map();
let activa = true;
let n = 0;
const pasarela = {
  lista: () => activa,
  async crear(c) {
    const ya = [...cobros.values()].find((x) => x.reference === c.reference);
    if (ya) return ya;
    const cobro = { ref: `IP-${++n}`, payUrl: `https://pagos.example/pagar/IP-${n}`, status: "pending", amount: c.amount, reference: c.reference, expiresAtMs: Date.now() + 3_600_000, pedido: c };
    cobros.set(cobro.ref, cobro);
    return cobro;
  },
  consultar: async (ref) => cobros.get(ref) ?? null,
};
const porReferencia = (referencia) => [...cobros.values()].find((x) => x.reference === referencia);
const falla = async (promesa, patron, extra = () => true) => assert.rejects(promesa, (e) => e instanceof ErrorAcademia && patron.test(e.message) && extra(e), `debía fallar con ${patron}`);
const video = "https://youtu.be/dQw4w9WgXcQ";
const cursoIA = (videos = true) => ({
  titulo: "Crea contenido con IA", resumen: "Paso a paso", grupo: "Inteligencia artificial", precio: 150_000, portada: "/cursos/contenido-ia.webp", aliado: { nombre: "Aliado 01", parte: 40 },
  modulos: [{ nombre: "Fundamentos", precio: 50_000 }, { nombre: "Producción", precio: 60_000 }, { nombre: "Publicación", precio: 70_000 }],
  lecciones: [["l1", "Fundamentos", true], ["l2", "Fundamentos"], ["l3", "Producción"], ["l4", "Producción"], ["l5", "Publicación"]].map(([id, modulo, gratis]) => ({ id, modulo, titulo: `Video ${id}`, minutos: 10, gratis: gratis === true, ...(videos ? { video } : {}) })),
});
let ia, caro, gratis;

before(async () => {
  for (const col of ["cursos", "wallets", "cobros", "matriculas", "ventas", "config"]) await db.recursiveDelete(db.collection(col));
});

test("súper admin: un curso nace en borrador y no se publica hasta tener sus videos", async () => {
  ({ id: ia } = await guardarCurso(db, null, cursoIA(false)));
  assert.equal((await catalogo(db)).courses.length, 0, "los borradores no salen en el catálogo");
  await falla(cambiarEstado(db, ia, "publicado"), /Todavía no se puede publicar\. Faltan los enlaces de 5 videos/);
  await falla(aula(db, ia, ana), /no está disponible/);
  assert.deepEqual((await guardarCurso(db, ia, cursoIA())).falta, []);
  await cambiarEstado(db, ia, "publicado");
  ({ id: caro } = await guardarCurso(db, null, { titulo: "Cultivo de orellanas", precio: 900_000, modulos: [{ nombre: "Sustrato" }, { nombre: "Siembra" }], lecciones: [{ id: "o1", modulo: "Sustrato", titulo: "Preparación", minutos: 30, gratis: true, video }, { id: "o2", modulo: "Siembra", titulo: "Inoculación", minutos: 40, video }] }));
  await cambiarEstado(db, caro, "publicado");
  ({ id: gratis } = await guardarCurso(db, null, { titulo: "Bienvenida", precio: 0, modulos: [{ nombre: "Inicio" }], lecciones: [{ id: "g1", modulo: "Inicio", titulo: "Hola", minutos: 3, video }] }));
  await cambiarEstado(db, gratis, "publicado");
  const c = await catalogo(db);
  assert.equal(c.courses.length, 3);
  const x = c.courses.find((y) => y.id === ia);
  assert.deepEqual({ title: x.title, price: x.price, lessons: x.lessons, minutes: x.minutes, photo: x.photo }, { title: "Crea contenido con IA", price: 150_000, lessons: 5, minutes: 50, photo: "/cursos/contenido-ia.webp" });
  // El curso se vende completo: aunque llegue un precio por módulo, no se guarda.
  assert.deepEqual(x.modules, [{ name: "Fundamentos", lessons: 2, minutes: 20, price: null }, { name: "Producción", lessons: 2, minutes: 20, price: null }, { name: "Publicación", lessons: 1, minutes: 10, price: null }]);
  assert.ok(!JSON.stringify(c).includes("youtu"), "el catálogo no lleva enlaces de video");
  assert.deepEqual(c.wallet, { enabled: true, entry: 200_000, minTopup: 50_000, amounts: [50_000, 100_000, 200_000, 300_000, 500_000] });
  // Un curso publicado no se puede dejar incompleto.
  await falla(guardarCurso(db, ia, cursoIA(false)), /está publicado y quedaría incompleto/);
  assert.equal((await cursosAdmin(db)).find((y) => y.id === ia).videos.l3, video, "el súper admin sí ve los enlaces");
});

test("wallet nueva: saldo cero y primera carga mínima", async () => {
  const w = await estadoWallet(db, ana, pasarela);
  assert.deepEqual({ balance: w.balance, firstLoad: w.firstLoad, pending: w.pending, canTopup: w.canTopup, movements: w.movements }, { balance: 0, firstLoad: true, pending: null, canTopup: true, movements: [] });
  await falla(crearRecarga(db, ana, 100_000, pasarela, "https://nodus.example"), /primera carga es de \$200\.000/);
  await falla(crearRecarga(db, ana, 200_500, pasarela, "https://nodus.example"), /miles de pesos/);
  assert.equal(cobros.size, 0, "una recarga inválida no abre ningún cobro");
});

test("recarga: pedir el cobro no da saldo; el saldo entra una sola vez cuando InnovaPay confirma", async () => {
  const c = await crearRecarga(db, ana, 200_000, pasarela, "https://nodus.example");
  assert.match(c.ref, /^nd-[0-9a-f]{24}$/);
  const enPasarela = porReferencia(c.ref);
  assert.deepEqual({ amount: enPasarela.amount, email: enPasarela.pedido.payer.email, volver: enPasarela.pedido.returnUrl }, { amount: 200_000, email: "ana@example.com", volver: `https://nodus.example/academia/estudiante?pago=${c.ref}` });
  assert.equal(c.payUrl, enPasarela.payUrl);
  let w = await estadoWallet(db, ana, pasarela);
  assert.deepEqual({ balance: w.balance, pending: w.pending }, { balance: 0, pending: { ref: c.ref, amount: 200_000 } });
  // Volver a pedir el mismo valor devuelve el mismo cobro.
  assert.equal((await crearRecarga(db, ana, 200_000, pasarela, "https://nodus.example")).ref, c.ref);
  assert.equal(cobros.size, 1);
  await falla(crearRecarga(db, ana, 300_000, pasarela, "https://nodus.example"), /Espera unos segundos/, (e) => e.estado === 429);
  assert.equal((await revisarCobro(db, c.ref, pasarela, { uid: "ana" })).status, "pendiente");
  await falla(revisarCobro(db, c.ref, pasarela, { uid: "beto" }), /Pago no encontrado/, (e) => e.estado === 404);
  await falla(revisarCobro(db, "nd-noexiste", pasarela), /Pago no encontrado/);
  // El banco aprueba: muchas consultas a la vez acreditan una sola vez.
  enPasarela.status = "paid";
  const estados = await Promise.all(Array.from({ length: 6 }, () => revisarCobro(db, c.ref, pasarela, { uid: "ana" })));
  assert.ok(estados.every((e) => e.status === "pagado"));
  await revisarCobro(db, c.ref, pasarela, { aviso: true });
  w = await estadoWallet(db, ana, pasarela);
  assert.deepEqual({ balance: w.balance, firstLoad: w.firstLoad, pending: w.pending, n: w.movements.length }, { balance: 200_000, firstLoad: false, pending: null, n: 1 });
  assert.deepEqual({ kind: w.movements[0].kind, amount: w.movements[0].amount, balance: w.movements[0].balance }, { kind: "recarga", amount: 200_000, balance: 200_000 });
});

test("recarga: rechazada no da saldo; si el banco confirma tarde, el aviso la acredita", async () => {
  await db.doc("wallets/ana").update({ "pendiente": null });
  const c = await crearRecarga(db, ana, 50_000, pasarela, "https://nodus.example");
  porReferencia(c.ref).status = "failed";
  assert.equal((await revisarCobro(db, c.ref, pasarela, { uid: "ana" })).status, "fallido");
  let w = await estadoWallet(db, ana, pasarela);
  assert.deepEqual({ balance: w.balance, pending: w.pending }, { balance: 200_000, pending: null });
  porReferencia(c.ref).status = "paid";
  assert.equal((await revisarCobro(db, c.ref, pasarela, { uid: "ana" })).status, "fallido", "una consulta normal no reabre un cobro cerrado");
  assert.equal((await revisarCobro(db, c.ref, pasarela, { aviso: true })).status, "pagado");
  w = await estadoWallet(db, ana, pasarela);
  assert.equal(w.balance, 250_000);
});

test("recarga: si lo pagado no coincide con lo pedido no se acredita y queda para revisión", async () => {
  const c = await crearRecarga(db, beto, 200_000, pasarela, "https://nodus.example");
  Object.assign(porReferencia(c.ref), { status: "paid", amount: 20_000 });
  const e = await revisarCobro(db, c.ref, pasarela, { uid: "beto" });
  assert.deepEqual({ status: e.status, review: e.review }, { status: "pendiente", review: true });
  assert.equal((await estadoWallet(db, beto, pasarela)).balance, 0);
  await revisarCobro(db, c.ref, pasarela, { aviso: true });
  assert.equal((await estadoWallet(db, beto, pasarela)).balance, 0);
});

test("recarga: sin pasarela configurada se avisa y no se abre nada", async () => {
  activa = false;
  const w = await estadoWallet(db, ana, pasarela);
  assert.equal(w.canTopup, false);
  assert.match(w.block, /todavía no están activos/);
  await falla(crearRecarga(db, ana, 50_000, pasarela, "https://nodus.example"), /todavía no están activos/, (e) => e.estado === 503);
  activa = true;
});

test("aula: sin comprar solo se ve el video gratis", async () => {
  const a = await aula(db, ia, ana);
  assert.deepEqual(a.lessons.map((l) => l.locked), [false, true, true, true, true]);
  assert.deepEqual({ enrolled: a.enrolled, fullPrice: a.fullPrice, progress: a.progress }, { enrolled: false, fullPrice: 150_000, progress: 0 });
  assert.equal((await aula(db, ia, null)).lessons[1].locked, true, "sin ingresar también se ve el temario");
  assert.equal((await leccion(db, ia, "l1", ana)).embed, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  await falla(leccion(db, ia, "l3", ana), /Desbloquea el curso/, (e) => e.estado === 403);
  await falla(marcarVista(db, ana, ia, "l3", true), /Desbloquea el curso/);
  await falla(leccion(db, ia, "zz", ana), /no existe/);
});

test("no se venden módulos sueltos: el curso se compra completo", async () => {
  await falla(comprar(db, ana, ia, ["Producción"]), /se compran completos/);
  assert.equal((await estadoWallet(db, ana, pasarela)).balance, 250_000, "no se descontó nada");
  assert.deepEqual((await aula(db, ia, ana)).lessons.map((l) => l.locked), [false, true, true, true, true]);
  assert.deepEqual((await misCursos(db, ana)).courses, []);
});

test("compra sin saldo suficiente: no pasa nada y dice cuánto falta", async () => {
  await falla(comprar(db, ana, caro, null), /Te faltan \$650\.000/, (e) => e.datos.code === "saldo" && e.datos.missing === 650_000 && e.datos.price === 900_000 && e.datos.balance === 250_000);
  assert.equal((await estadoWallet(db, ana, pasarela)).balance, 250_000);
  assert.deepEqual((await misCursos(db, ana)).courses, []);
  await falla(comprar(db, beto, ia, null), /Te faltan \$150\.000/);
  await falla(comprar(db, ana, "no-existe", null), /no está disponible/);
});

test("curso completo: cobra el precio una vez y dos clics a la vez no cobran doble", async () => {
  const intentos = await Promise.allSettled([comprar(db, ana, ia, null), comprar(db, ana, ia, null), comprar(db, ana, ia, null)]);
  const buenos = intentos.filter((x) => x.status === "fulfilled");
  assert.equal(buenos.length, 1, "solo una compra pasa");
  assert.deepEqual(buenos[0].value, { ok: true, amount: 150_000, balance: 100_000, full: true, modules: [] });
  assert.ok(intentos.filter((x) => x.status === "rejected").every((x) => /Ya tienes este curso/.test(x.reason.message)));
  const a = await aula(db, ia, ana);
  assert.deepEqual({ enrolled: a.enrolled, fullPrice: a.fullPrice, bloqueadas: a.lessons.filter((l) => l.locked).length, progress: a.progress }, { enrolled: true, fullPrice: 0, bloqueadas: 0, progress: 0 });
  assert.ok((await leccion(db, ia, "l5", ana)).embed);
  await falla(leccion(db, ia, "l3", beto), /Desbloquea el curso/);
  const w = await estadoWallet(db, ana, pasarela);
  assert.equal(w.balance, 100_000);
  assert.deepEqual(w.movements.filter((m) => m.kind === "compra").map((m) => m.amount), [-150_000]);
  await marcarVista(db, ana, ia, "l3", true);
  await marcarVista(db, ana, ia, "l1", true);
  assert.equal((await aula(db, ia, ana)).progress, 40);
  await marcarVista(db, ana, ia, "l1", false);
  assert.deepEqual((await misCursos(db, ana)).courses, [{ courseId: ia, title: "Crea contenido con IA", progress: 20, partial: false, certificate: null }]);
});

test("curso gratis: se inscribe sin tocar el wallet; uno de pago no", async () => {
  await falla(inscribir(db, ana, caro), /se desbloquea con el saldo/);
  await falla(leccion(db, gratis, "g1", beto), /Desbloquea/);
  await inscribir(db, beto, gratis);
  assert.ok((await leccion(db, gratis, "g1", beto)).embed);
  assert.equal((await estadoWallet(db, beto, pasarela)).balance, 0);
});

test("pasar un curso a borrador lo saca del catálogo y del aula", async () => {
  await cambiarEstado(db, caro, "borrador");
  assert.deepEqual((await catalogo(db)).courses.map((c) => c.id).sort(), [gratis, ia].sort());
  await falla(aula(db, caro, ana), /no está disponible/);
  await falla(comprar(db, ana, caro, null), /no está disponible/);
});

test("videos en Bunny: no se publica hasta que Bunny termine de procesarlos; el estudiante recibe un enlace firmado", async () => {
  const guid = "0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0";
  Object.assign(process.env, { BUNNY_LIBRARY_ID: "lib-9", BUNNY_TOKEN_KEY: "llave-token" });
  let estado = "procesando";
  const plataforma = { conectado: () => true, estados: async (ids) => Object.fromEntries(ids.map((i) => [i, { estado, progreso: 40, segundos: 0 }])) };
  const { id } = await guardarCurso(db, null, { titulo: "Curso con Bunny", precio: 0, modulos: [{ nombre: "Uno" }], lecciones: [{ id: "b1", modulo: "Uno", titulo: "Clase 1", minutos: 5, video: `bunny:${guid}` }] });
  await falla(cambiarEstado(db, id, "publicado", plataforma), /«Clase 1» todavía se está procesando en Bunny/);
  estado = "error";
  await falla(cambiarEstado(db, id, "publicado", plataforma), /falló en Bunny/);
  await falla(cambiarEstado(db, id, "publicado", { conectado: () => false, estados: async () => ({}) }), /Bunny no está conectado/);
  estado = "listo";
  await cambiarEstado(db, id, "publicado", plataforma);
  await inscribir(db, beto, id);
  const url = new URL((await leccion(db, id, "b1", beto)).embed);
  assert.equal(url.pathname, `/embed/lib-9/${guid}`);
  assert.ok(url.searchParams.get("token") && Number(url.searchParams.get("expires")) > Date.now() / 1000, "el enlace va firmado y vence");
  assert.ok(!(await aula(db, id, beto)).lessons.some((l) => JSON.stringify(l).includes(guid)), "el aula no deja ver el id del video");
  await cambiarEstado(db, id, "borrador", plataforma);
});

test("súper admin: los números salen de la base", async () => {
  const r = await resumenAdmin(db);
  assert.deepEqual({ wallets: r.wallets, saldo: r.saldoEnWallets, recargas: r.recargas.n, recargado: r.recargas.total, ventas: r.ventas, publicados: r.cursosPublicados }, { wallets: 2, saldo: 100_000, recargas: 2, recargado: 250_000, ventas: { n: 1, total: 150_000, paraAliados: 60_000 }, publicados: 2 });
  assert.equal(r.ultimosCobros.length, 3);
  // Lo cargado menos lo gastado es el saldo: no se crea ni se pierde plata.
  assert.equal(r.recargas.total - r.ventas.total, r.saldoEnWallets);
});

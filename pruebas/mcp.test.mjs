// Conector de Claude (MCP): llaves, protocolo y herramientas contra el emulador de Firestore, con Bunny y la
// pasarela simulados. Se corre con `npm test`.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { base } from "../src/server/base.ts";
import { comprobarLlave, crearLlave, listarLlaves, llaveCeleste, llaveDe, revocarLlave } from "../src/server/llaves.ts";
import { atender, enmascarar, HERRAMIENTAS, herramientasDeLectura } from "../src/server/mcp.ts";

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "estas pruebas solo corren contra el emulador");
const db = base();
const G1 = "aaaaaaaa-1111-2222-3333-444444444444";
const G2 = "bbbbbbbb-1111-2222-3333-444444444444";
const bunnyVideos = { [G1]: { estado: "listo", progreso: 100, segundos: 300 }, [G2]: { estado: "procesando", progreso: 40, segundos: 0 } };
const borrados = [];
const servicios = {
  videos: { conectado: () => true, estados: async (ids) => Object.fromEntries(ids.map((i) => [i, bunnyVideos[i] ?? { estado: "error", progreso: 0, segundos: 0 }])) },
  pasarela: { lista: () => false, crear: async () => assert.fail("no se cobra en estas pruebas"), consultar: async () => null },
  bunny: {
    llaves: () => ({ biblioteca: "841036", llaveApi: true, llaveToken: true }),
    listar: async () => ({ total: 2, videos: Object.entries(bunnyVideos).map(([guid, e]) => ({ guid, titulo: guid.slice(0, 4), ...e, megas: 1, subidoMs: 0 })) }),
    traer: async (url, titulo) => ({ video: `bunny:${G2}`, guid: G2, titulo: `${titulo} · x` }),
    preparar: async () => ({ video: `bunny:${G2}`, subida: {} }),
    borrar: async (g) => void borrados.push(g),
    reproductor: (g) => `https://iframe.mediadelivery.net/embed/841036/${g}?token=t&expires=1`,
  },
};
let quien;
const llamar = async (name, args = {}) => {
  const r = await atender(db, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, quien, servicios);
  const t = r.result.content[0].text;
  return { error: r.result.isError === true, texto: t, datos: r.result.isError ? null : JSON.parse(t) };
};
const peticion = (cabeceras) => new Request("https://nodus.example/api/mcp", { method: "POST", headers: cabeceras });

before(async () => {
  for (const col of ["cursos", "matriculas", "ventas", "cobros", "llaves_claude", "auditoria_claude"]) await db.recursiveDelete(db.collection(col));
});

test("llaves: se ven una sola vez, solo se guarda la huella y se pueden revocar", async () => {
  const nueva = await crearLlave(db, "Pruebas en vivo", "admin");
  assert.match(nueva.llave, /^nds_[\w-]{43}$/);
  assert.equal(nueva.final, nueva.llave.slice(-4));
  const guardado = JSON.stringify((await db.collection("llaves_claude").get()).docs.map((d) => d.data()));
  assert.ok(!guardado.includes(nueva.llave), "la llave completa no queda en la base");
  assert.equal((await listarLlaves(db))[0].nombre, "Pruebas en vivo");

  assert.equal(llaveDe(peticion({ "x-nodus-key": nueva.llave })), nueva.llave);
  assert.equal(llaveDe(peticion({ authorization: `Bearer ${nueva.llave}` })), nueva.llave);
  assert.equal(llaveDe(peticion({ authorization: "Bearer eyJhbGciOi.token.firebase" })), null, "un ingreso de Firebase no es una llave");
  assert.equal(llaveDe(peticion({})), null);
  const enRuta = (ruta) => new Request(`https://nodus.test${ruta}`, { method: "POST" });
  assert.equal(llaveDe(enRuta(`/api/mcp/${nueva.llave}`)), nueva.llave, "la app de Claude manda la llave en la dirección");
  assert.equal(llaveDe(enRuta("/api/mcp/otra-cosa")), null);

  quien = await comprobarLlave(db, nueva.llave);
  assert.equal(quien?.nombre, "Pruebas en vivo");
  assert.ok((await listarLlaves(db))[0].usadaMs, "anota el último uso");
  assert.equal(await comprobarLlave(db, `${nueva.llave.slice(0, -1)}x`), null);
  assert.equal(await comprobarLlave(db, null), null);

  const otra = await crearLlave(db, "", "admin");
  assert.equal(otra.nombre, "Claude");
  await revocarLlave(db, otra.id);
  assert.equal(await comprobarLlave(db, otra.llave), null, "una llave revocada ya no entra");
  await assert.rejects(revocarLlave(db, "nada"), /no existe/);
});

test("protocolo: initialize, lista de herramientas y método desconocido", async () => {
  const ini = await atender(db, { jsonrpc: "2.0", id: 7, method: "initialize", params: { protocolVersion: "2025-03-26" } }, quien, servicios);
  assert.equal(ini.id, 7);
  assert.equal(ini.result.protocolVersion, "2025-03-26");
  assert.equal(ini.result.serverInfo.name, "nodus-academy");
  const lista = await atender(db, { jsonrpc: "2.0", id: 8, method: "tools/list" }, quien, servicios);
  assert.deepEqual(lista.result.tools.map((t) => t.name), HERRAMIENTAS.map((h) => h.name));
  for (const h of lista.result.tools) assert.equal(h.inputSchema.type, "object", h.name);
  assert.equal((await atender(db, { jsonrpc: "2.0", id: 9, method: "resources/list" }, quien, servicios)).error.code, -32601);
  const r = await llamar("no_existe");
  assert.ok(r.error && /No hay una herramienta/.test(r.texto));
});

test("estado: base, Bunny e InnovaPay, sin mostrar llaves", async () => {
  const { datos } = await llamar("estado");
  assert.equal(datos.baseDatos.ok, true);
  assert.deepEqual({ conectado: datos.bunny.conectado, llaveFunciona: datos.bunny.llaveFunciona, videos: datos.bunny.videos, biblioteca: datos.bunny.biblioteca }, { conectado: true, llaveFunciona: true, videos: 2, biblioteca: "841036" });
  assert.equal(datos.innovapay.llave, false);
  assert.deepEqual(datos.cursos, { total: 0, publicados: 0, borradores: 0 });
});

test("cursos: crear en borrador, revisar si se puede publicar, publicar solo con los videos listos y borrar", async () => {
  const curso = { titulo: "Prueba Claude", precio: 100_000, modulos: [{ nombre: "Uno" }], lecciones: [{ id: "a", modulo: "Uno", titulo: "Clase A", minutos: 5, gratis: true, video: `bunny:${G1}` }, { id: "b", modulo: "Uno", titulo: "Clase B", minutos: 5, video: `bunny:${G2}` }] };
  const { datos: creado } = await llamar("guardar_curso", { curso });
  const id = creado.id;
  const { datos: c } = await llamar("curso", { id });
  assert.equal(c.estado, "borrador");
  assert.equal(c.lecciones[0].bunny.estado, "listo");
  assert.equal(c.lecciones[1].origen, "bunny");
  assert.equal(c.sePuedePublicar, false);
  assert.match(c.faltaParaPublicar[0], /«Clase B» todavía se está procesando/);
  assert.equal((await db.doc(`cursos/${id}`).get()).data().estado, "borrador", "revisar no cambia nada");

  const pub = await llamar("cambiar_estado", { id, estado: "publicado" });
  assert.ok(pub.error && /todavía se está procesando/.test(pub.texto));
  bunnyVideos[G2] = { estado: "listo", progreso: 100, segundos: 200 };
  assert.equal((await llamar("cambiar_estado", { id, estado: "publicado" })).datos.estado, "publicado");
  const lista = (await llamar("cursos")).datos;
  assert.deepEqual({ estado: lista[0].estado, videos: lista[0].videos, origenes: lista[0].origenes }, { estado: "publicado", videos: 2, origenes: { bunny: 2 } });

  assert.ok(/publicado no se borra/.test((await llamar("borrar_curso", { id })).texto));
  const enUso = await llamar("bunny_borrar_video", { guid: G1 });
  assert.ok(enUso.error && /lo usa un curso \(Prueba Claude › Clase A\)/.test(enUso.texto));
  assert.deepEqual(borrados, []);
  const videos = (await llamar("bunny_videos")).datos;
  assert.deepEqual(videos.videos.find((v) => v.guid === G1).usadoEn, ["Prueba Claude › Clase A"]);

  await llamar("cambiar_estado", { id, estado: "borrador" });
  await db.collection("matriculas").doc(`${id}_ana`).set({ cursoId: id, uid: "ana" });
  assert.ok(/ya tiene estudiantes/.test((await llamar("borrar_curso", { id })).texto));
  await db.collection("matriculas").doc(`${id}_ana`).delete();
  assert.deepEqual((await llamar("borrar_curso", { id })).datos, { ok: true });
  assert.equal((await db.doc(`cursos/${id}`).get()).exists, false);
  assert.equal((await db.doc(`cursos/${id}/privado/videos`).get()).exists, false, "también se borran los enlaces privados");
  assert.deepEqual((await llamar("bunny_borrar_video", { guid: G1 })).datos, { ok: true });
  assert.deepEqual(borrados, [G1]);
});

test("Bunny, reproductor y pagos con correos enmascarados", async () => {
  assert.equal((await llamar("bunny_traer_video", { url: "https://x.example/v.mp4", titulo: "Prueba" })).datos.video, `bunny:${G2}`);
  assert.deepEqual((await llamar("reproductor", { guid: G2 })).datos, { enlace: `https://iframe.mediadelivery.net/embed/841036/${G2}?token=t&expires=1`, firmado: true });
  await db.collection("cobros").doc("nd-000000000000000000000001").set({ email: "ana.perez@gmail.com", valor: 200_000, estado: "pendiente", creadoMs: Date.now() });
  const { datos } = await llamar("pagos");
  assert.equal(datos[0].email, "an***@gmail.com");
  assert.equal((await llamar("resumen")).datos.ultimosCobros[0].email, "an***@gmail.com");
  assert.equal(enmascarar(""), "");
  assert.equal(enmascarar("raro"), "***");
  assert.ok((await llamar("revisar_cobro", { referencia: "nd-000000000000000000000099" })).error);
});

test("cada llamada queda en la auditoría, sin la llave", async () => {
  const snap = await db.collection("auditoria_claude").get();
  assert.ok(snap.size >= 10);
  const x = snap.docs.map((d) => d.data()).find((d) => d.herramienta === "estado");
  assert.equal(x.nombreLlave, "Pruebas en vivo");
  assert.equal(x.llave.length, 12);
  assert.equal(typeof x.ms, "number");
});

// ───────────── Llave de Celeste (CLAUDE_CELESTE_KEY): solo lectura y solo cifras ─────────────
const CELESTE = "celeste_prueba_0123456789abcdefghijklmnop";
const conBearer = (v) => new Request("https://nodus.example/api/mcp", { method: "POST", headers: v === undefined ? {} : { authorization: v } });

test("Celeste: su llave entra por Authorization y solo si coincide con la variable", () => {
  const celeste = llaveCeleste(conBearer(`Bearer ${CELESTE}`), CELESTE);
  assert.equal(celeste?.soloLectura, true);
  assert.equal(llaveCeleste(conBearer(`Bearer ${CELESTE}x`), CELESTE), null);
  assert.equal(llaveCeleste(conBearer(CELESTE), CELESTE), null, "sin «Bearer» no entra");
  assert.equal(llaveCeleste(conBearer(undefined), CELESTE), null);
  assert.equal(llaveCeleste(conBearer("Bearer "), ""), null, "sin la variable no entra nadie");
  assert.equal(llaveCeleste(conBearer("Bearer corta"), "corta"), null, "una variable muy corta no sirve");
});

test("cada herramienta dice si lee o cambia; las que cambian o gastan nunca son de lectura", () => {
  for (const h of HERRAMIENTAS) assert.equal(typeof h.annotations.readOnlyHint, "boolean", h.name);
  const lectura = herramientasDeLectura();
  for (const n of ["estado", "resumen", "cursos", "curso", "negocio", "pagos", "bunny_videos", "reproductor", "conexiones", "voces_lucid", "proyectos", "ver_proyecto", "ver_guion", "ver_nota", "aprendizaje"]) assert.ok(lectura.includes(n), `${n} es de lectura`);
  for (const n of ["guardar_curso", "cambiar_estado", "borrar_curso", "bunny_traer_video", "bunny_preparar_subida", "bunny_borrar_video", "revisar_cobro", "probar_voz_lucid", "crear_proyecto", "guardar_contexto", "guardar_pensum", "guardar_guion", "transcribir_nota", "crear_imagen", "crear_preguntas", "revisar_guion", "aprobar_guion", "elegir_voz", "crear_curso_borrador", "armar_clase"]) assert.ok(!lectura.includes(n), `${n} no es de lectura`);
});

test("Celeste lee con toda herramienta de lectura, con correos enmascarados", async () => {
  const celeste = llaveCeleste(conBearer(`Bearer ${CELESTE}`), CELESTE);
  const pedir = async (name, args = {}) => {
    const r = await atender(db, { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } }, celeste, servicios);
    return { error: r.result.isError === true, texto: r.result.content[0].text };
  };
  const ini = await atender(db, { jsonrpc: "2.0", id: 1, method: "initialize" }, celeste, servicios);
  assert.match(ini.result.instructions, /SOLO LECTURA/);
  const lista = await atender(db, { jsonrpc: "2.0", id: 1, method: "tools/list" }, celeste, servicios);
  assert.deepEqual(lista.result.tools.map((t) => t.name).sort(), herramientasDeLectura().sort());
  for (const t of lista.result.tools) assert.equal(t.annotations.readOnlyHint, true, t.name);

  const cursoId = "celeste-curso";
  await db.doc(`cursos/${cursoId}`).set({ titulo: "Curso Celeste", estado: "publicado", precio: 100, modulos: [], lecciones: [] });
  await db.collection("matriculas").doc(`${cursoId}_ana`).set({ cursoId, uid: "ana", email: "ana.perez@gmail.com", nombre: "Ana Pérez", telefono: "3001234567" });
  await db.collection("matriculas").doc(`${cursoId}_beto`).set({ cursoId, uid: "beto", email: "beto@x.com" });
  await db.collection("ventas").add({ uid: "ana", email: "ana.perez@gmail.com", cursoId, titulo: "Curso Celeste", valor: 100_000, parteAliado: 0, creadoMs: Date.now() });

  for (const h of herramientasDeLectura()) {
    const r = await pedir(h, h === "curso" ? { id: cursoId } : h === "reproductor" ? { guid: G2 } : {});
    assert.ok(!/^No autorizado/.test(r.texto), `${h}: ${r.texto}`);
    for (const dato of ["ana.perez", "beto@", "Ana Pérez", "3001234567"]) assert.ok(!r.texto.includes(dato), `${h} no muestra «${dato}»`);
  }
  for (const h of ["estado", "cursos", "curso", "negocio", "resumen", "pagos", "bunny_videos", "reproductor", "proyectos"]) assert.equal((await pedir(h, h === "curso" ? { id: cursoId } : h === "reproductor" ? { guid: G2 } : {})).error, false, h);
  await db.collection("cobros").doc("nd-000000000000000000000077").set({ email: "ana.perez@gmail.com", valor: 1000, estado: "pagado", creadoMs: Date.now() + 1000 });
  assert.equal(JSON.parse((await pedir("pagos")).texto)[0].email, "an***@gmail.com");
  const n = JSON.parse((await pedir("negocio")).texto);
  assert.equal(n.estudiantes, 2);
  assert.ok(n.ventas.n >= 1 && n.ventas.total >= 100_000);
  assert.deepEqual(n.ventas.porCurso.find((c) => c.curso === "Curso Celeste"), { curso: "Curso Celeste", ventas: 1, total: 100_000 });
  assert.equal(typeof n.recargas.total, "number");
  assert.equal(n.ultimosCobros, undefined);
});

test("Celeste no puede escribir, publicar, borrar, cobrar ni gastar créditos", async () => {
  const celeste = llaveCeleste(conBearer(`Bearer ${CELESTE}`), CELESTE);
  const antes = JSON.stringify((await db.collection("cursos").get()).docs.map((d) => [d.id, d.data()]));
  const prohibidas = HERRAMIENTAS.map((h) => h.name).filter((n) => !herramientasDeLectura().includes(n));
  for (const n of ["guardar_curso", "cambiar_estado", "borrar_curso", "bunny_traer_video", "bunny_preparar_subida", "bunny_borrar_video", "revisar_cobro", "probar_voz_lucid", "armar_clase", "aprobar_guion", "crear_proyecto", "guardar_guion", "crear_curso_borrador"]) assert.ok(prohibidas.includes(n), n);
  for (const name of [...prohibidas, "no_existe"]) {
    const r = await atender(db, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name, arguments: { id: "celeste-curso", estado: "borrador", curso: { titulo: "x", precio: 0, modulos: [], lecciones: [] }, guid: G2, referencia: "nd-000000000000000000000001", voz: "v", texto: "hola" } } }, celeste, servicios);
    assert.equal(r.result.isError, true, name);
    assert.match(r.result.content[0].text, /^No autorizado/, name);
  }
  assert.equal(JSON.stringify((await db.collection("cursos").get()).docs.map((d) => [d.id, d.data()])), antes, "nada cambió en los cursos");
  assert.equal((await db.doc("cursos/celeste-curso").get()).data().estado, "publicado");
});

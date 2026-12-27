// Publicar tutoriales en la Academia de INNOVA: qué se puede publicar, qué sale en la lista pública y cómo se quita.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { base } from "../src/server/base.ts";
import { crearProyecto, HERRAMIENTAS_ESTUDIO, presupuesto, usarEstudio, verProyecto } from "../src/server/estudio.ts";
import { esLectura } from "../src/server/mcp.ts";
import { guidDe, MODULOS_INNOVA, publicarEnInnova, quitarDeInnova, tutorialesInnova } from "../src/server/innova.ts";

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "estas pruebas solo corren contra el emulador");
const db = base();
const G = "77e82d0d-5c2a-4a12-ab4b-dbc1fe7b9fec";
const H = "bb48d224-3c3f-43cd-bc66-c5890bb7b120";
const videos = (estado) => ({ conectado: () => true, estados: async (ids) => Object.fromEntries(ids.map((i) => [i, { estado, progreso: 0, segundos: 0 }])) });
const LISTO = videos("listo");
let p, otro, ajeno;
const pensum = { modulos: [{ titulo: "Tu área", clases: [{ id: "1-3", titulo: "Soy proveedor", objetivo: "Vender", minutos: 3 }, { id: "1-4", titulo: "Agente" }] }] };

before(async () => {
  for (const c of ["proyectos_ia", "tutoriales_innova"]) await db.recursiveDelete(db.collection(c));
  const nuevo = async (t) => (await crearProyecto(db, t, "x")).id;
  p = await nuevo("Innovaloft plataforma");
  otro = await nuevo("INNOVA · ventas");
  ajeno = await nuevo("Cultivo de orellanas");
  for (const x of [p, otro, ajeno]) await usarEstudio(db, "guardar_pensum", pensum, x);
  await db.doc(`proyectos_ia/${p}/clases/1-3`).set({ estado: "listo", video: `bunny:${G}`, segundos: 200, escenas: [] });
});

test("lee el video de Bunny en sus tres formas y rechaza lo demás", () => {
  for (const v of [G, `bunny:${G}`, `https://iframe.mediadelivery.net/embed/841036/${G}`, `https://iframe.mediadelivery.net/play/841036/${G}?t=1`]) assert.equal(guidDe(v), G);
  for (const v of ["", null, `https://otro.com/embed/1/${G}`, `javascript:${G}`]) assert.equal(guidDe(v), null);
});

test("solo publica clases de un proyecto de INNOVA, con módulo y con video listo", async () => {
  await assert.rejects(publicarEnInnova(db, ajeno, { clase: "1-3", modulo: "proveedor", video: G }, LISTO), /proyecto de INNOVA/);
  await assert.rejects(publicarEnInnova(db, p, { clase: "9-9", modulo: "proveedor" }, LISTO), /pensum/);
  await assert.rejects(publicarEnInnova(db, p, { clase: "1-3" }, LISTO), /Escoge el módulo/);
  await assert.rejects(publicarEnInnova(db, p, { clase: "1-3", modulo: "toString" }, LISTO), /Escoge el módulo/);
  await assert.rejects(publicarEnInnova(db, p, { clase: "1-4", modulo: "agente" }, LISTO), /no tiene video/);
  await assert.rejects(publicarEnInnova(db, p, { clase: "1-3", modulo: "proveedor", video: "https://otro.com/x" }, LISTO), /no es de un video de Bunny/);
  await assert.rejects(publicarEnInnova(db, p, { clase: "1-3", modulo: "proveedor" }, videos("procesando")), /procesando/);
  await assert.rejects(publicarEnInnova(db, p, { clase: "1-3", modulo: "proveedor" }, videos("error")), /falló/);
  assert.equal((await tutorialesInnova(db, "841036")).clases.length, 0);
});

test("publica, actualiza sin perder datos y sale en la lista pública sin nada privado", async () => {
  await publicarEnInnova(db, p, { clase: "1-3", modulo: "proveedor", titulo: "Tu cuenta de proveedor" }, LISTO);
  await publicarEnInnova(db, p, { clase: "1-3", video: `bunny:${H}`, vertical: true }, LISTO);
  assert.deepEqual((await tutorialesInnova(db, "841036")).clases, [{ id: "1-3", modulo: "proveedor", titulo: "Tu cuenta de proveedor", objetivo: "Vender", minutos: 3, video: `https://iframe.mediadelivery.net/embed/841036/${H}`, vertical: true }]);
  const v = await verProyecto(db, p);
  assert.deepEqual(v.clases.map((c) => c.enInnova), ["proveedor", null]);
  assert.ok(!("enInnova" in (await verProyecto(db, ajeno)).clases[0]));
  await assert.rejects(publicarEnInnova(db, otro, { clase: "1-3", modulo: "ventas", video: G }, LISTO), /Otro proyecto/);
  await assert.rejects(quitarDeInnova(db, otro, "1-3"), /no está publicada/);
});

test("si Bunny rechaza la llave se publica con aviso", async () => {
  const { ErrorAcademia } = await import("../src/server/reglas.ts");
  const mala = { conectado: () => true, estados: async () => { throw new ErrorAcademia("Bunny rechazó la llave", { code: "bunny_llave" }, 502); } };
  assert.match((await publicarEnInnova(db, p, { clase: "1-3" }, mala)).aviso, /rechazó la llave/);
});

test("las herramientas piden confirmación, no son de lectura y se pueden deshacer", async () => {
  for (const n of ["publicar_en_innova", "quitar_de_innova"]) {
    assert.equal(HERRAMIENTAS_ESTUDIO.find((h) => h.name === n).confirmar, true);
    assert.equal(esLectura(n), false);
  }
  assert.deepEqual(HERRAMIENTAS_ESTUDIO.find((h) => h.name === "publicar_en_innova").parameters.properties.modulo.enum, Object.keys(MODULOS_INNOVA));
  assert.match((await presupuesto(db, "publicar_en_innova", { clase: "1-3" }, p)).resumen, /Tu cuenta de proveedor.*Soy proveedor/);
  assert.match((await presupuesto(db, "quitar_de_innova", { clase: "1-3" }, p)).resumen, /Quitar/);
  await usarEstudio(db, "quitar_de_innova", { clase: "1-3" }, p);
  assert.equal((await tutorialesInnova(db, "841036")).clases.length, 0);
});

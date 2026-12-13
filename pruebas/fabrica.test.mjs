// Fábrica de video: solo entra el flujo de la fábrica (certificado OIDC de GitHub, firmado aquí con una llave de
// prueba), el guion aprobado sale para la fábrica, el resultado vuelve a la clase y al curso, y el guion escrito se
// alinea con lo que se oye. Se corre con `npm test`.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { alinear, letrasDePalabras } from "../herramientas/fabrica/alinear.mjs";
import { base } from "../src/server/base.ts";
import { crearProyecto, usarEstudio, verProyecto } from "../src/server/estudio.ts";
import { revisarGuion } from "../src/server/critico.ts";
import { claseParaFabrica, exigirFabrica, pedirVoz, resultadoFabrica, tiempos } from "../src/server/fabrica.ts";

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "estas pruebas solo corren contra el emulador");
const db = base();

const GUION = [
  { id: "portada", tipo: "portada", voz: "Hola.", titulo: "Rol", subtitulo: "Clase 1.1", icono: "ia" },
  { tipo: "cierre", voz: "Tu turno.", titulo: "Tu turno", texto: "Escribe", icono: "kit" },
];

before(async () => {
  for (const col of ["proyectos_ia", "cursos"]) await db.recursiveDelete(db.collection(col));
});

test("solo entra el flujo de la fábrica de este repositorio, en main", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const llaves = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: "k", alg: "RS256" }] });
  const firmar = (claims, o = {}) =>
    new SignJWT({ repository: "Agrovida39/nodus-academy", ref: "refs/heads/main", workflow_ref: "Agrovida39/nodus-academy/.github/workflows/fabrica.yml@refs/heads/main", run_id: "42", ...claims })
      .setProtectedHeader({ alg: "RS256", kid: "k" })
      .setIssuer(o.iss ?? "https://token.actions.githubusercontent.com")
      .setAudience(o.aud ?? "nodus-academy-fabrica")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
  const pedido = async (t) => new Request("https://x/api/fabrica", { headers: t ? { authorization: `Bearer ${t}` } : {} });

  assert.deepEqual(await exigirFabrica(await pedido(await firmar({})), llaves), { corrida: "42" });
  await assert.rejects(exigirFabrica(await pedido(null), llaves), /Solo la fábrica/);
  await assert.rejects(exigirFabrica(await pedido(await firmar({ repository: "otro/repo" })), llaves), /no es válido/);
  await assert.rejects(exigirFabrica(await pedido(await firmar({ ref: "refs/heads/rama", workflow_ref: "Agrovida39/nodus-academy/.github/workflows/fabrica.yml@refs/heads/rama" })), llaves), /no es válido/, "otra rama no");
  await assert.rejects(exigirFabrica(await pedido(await firmar({ workflow_ref: "Agrovida39/nodus-academy/.github/workflows/otro.yml@refs/heads/main" })), llaves), /no es válido/, "otro flujo no");
  await assert.rejects(exigirFabrica(await pedido(await firmar({}, { aud: "otra" })), llaves), /no es válido/);
  await assert.rejects(exigirFabrica(await pedido(await firmar({}, { iss: "https://otro" })), llaves), /no es válido/);
});

test("de la orden al video: guion para la fábrica, resultado en la clase y en el curso, reintentos", async () => {
  const { id } = await crearProyecto(db, "Fábrica", "Prueba");
  await usarEstudio(db, "guardar_pensum", { modulos: [{ titulo: "Uno", clases: [{ id: "1-1", titulo: "Rol" }] }] }, id);
  await usarEstudio(db, "guardar_guion", { clase: "1-1", escenas: GUION }, id);
  await assert.rejects(claseParaFabrica(db, id, "1-1"), /primero se aprueba/, "un guion sin aprobar no sale");
  const filtro = { chat: { completions: { create: async () => ({ model: "falso", choices: [{ message: { content: JSON.stringify({ puntajes: { densidad: 25, prueba_real: 25, accionable: 20, claridad: 15, veracidad: 15 }, resumen: "", cortes: [], falta: [] }) } }] }) } } };
  await revisarGuion(db, id, "1-1", filtro);
  await usarEstudio(db, "aprobar_guion", { clase: "1-1" }, id);
  await usarEstudio(db, "elegir_voz", { proveedor: "elevenlabs", id: "voz-prueba", nombre: "Respaldo" }, id);
  const { cursoId } = await usarEstudio(db, "crear_curso_borrador", { precio: 90_000 }, id);
  const fabrica = { armar: async () => ({ ok: true, detalle: "ok" }) };
  await usarEstudio(db, "armar_clase", { clase: "1-1" }, id, fabrica);
  await assert.rejects(usarEstudio(db, "armar_clase", { clase: "1-1" }, id, fabrica), /ya se está armando/, "no se manda dos veces");

  const c = await claseParaFabrica(db, id, "1-1");
  assert.equal(c.curso, "Fábrica");
  assert.equal(c.titulo, "Rol");
  assert.deepEqual([c.voz.proveedor, c.voz.id], ["elevenlabs", "voz-prueba"]);
  assert.equal(c.escenas.length, 2);

  await resultadoFabrica(db, { proyecto: id, clase: "1-1", estado: "error", detalle: "Magnific falló" });
  let v = (await verProyecto(db, id)).clases[0];
  assert.equal(v.estado, "error");
  assert.equal(v.detalle, "Magnific falló");
  await usarEstudio(db, "armar_clase", { clase: "1-1" }, id, fabrica);
  assert.equal((await verProyecto(db, id)).clases[0].detalle, undefined, "al reintentar se borra el error");

  await assert.rejects(resultadoFabrica(db, { proyecto: id, clase: "1-1", estado: "listo", video: "https://otro.com/x" }), /bunny:<guid>/);
  const video = "bunny:0f8c2a54-1d2e-4c1b-9a77-3b9e6f0d1a22";
  const r = await resultadoFabrica(db, { proyecto: id, clase: "1-1", estado: "listo", video, segundos: 301.4 });
  assert.equal(r.enCurso, true);
  v = (await verProyecto(db, id)).clases[0];
  assert.equal(v.estado, "listo");
  assert.equal(v.video, video);
  assert.equal((await db.collection("cursos").doc(cursoId).collection("privado").doc("videos").get()).data().videos["1-1"], video, "el video queda en la lección del curso");
  assert.equal((await db.collection("cursos").doc(cursoId).get()).data().estado, "borrador", "el curso sigue en borrador");

  // Un video listo se puede rehacer; una orden colgada (más de 40 min) también.
  await usarEstudio(db, "armar_clase", { clase: "1-1" }, id, fabrica);
  await db.collection("proyectos_ia").doc(id).collection("clases").doc("1-1").set({ enviadoMs: Date.now() - 41 * 60_000 }, { merge: true });
  await usarEstudio(db, "armar_clase", { clase: "1-1" }, id, fabrica);
});

test("voz y tiempos: sin llave avisa; los tiempos salen palabra por palabra", async () => {
  const antes = process.env.MAGNIFIC_API_KEY;
  delete process.env.MAGNIFIC_API_KEY;
  await assert.rejects(pedirVoz("Hola", 76), /Falta MAGNIFIC_API_KEY/);
  if (antes) process.env.MAGNIFIC_API_KEY = antes;
  const pedidos = [];
  const cliente = { audio: { transcriptions: { create: async (b) => (pedidos.push(b), { duration: 1.2, words: [{ word: " Hola", start: 0.1, end: 0.4 }, { word: "mundo", start: 0.5, end: 0.9 }] }) } } };
  const t = await tiempos(new Uint8Array(2000).buffer, cliente);
  assert.deepEqual(t.palabras, [{ p: "Hola", i: 0.1, f: 0.4 }, { p: "mundo", i: 0.5, f: 0.9 }]);
  assert.equal(pedidos[0].model, "whisper-1");
  assert.deepEqual(pedidos[0].timestamp_granularities, ["word"]);
  await assert.rejects(tiempos(new Uint8Array(10).buffer, cliente), /menos de 8 MB/);
});

test("alinear: el guion manda y cada letra toma el tiempo de lo que se oye", () => {
  const guion = "Hola, soy Alejo. Vamos con ChatGPT hoy.";
  // Whisper oyó «chat GPT» (dos palabras) y se comió «hoy».
  const oido = [
    { p: "Hola", i: 0.1, f: 0.4 },
    { p: "soy", i: 0.5, f: 0.7 },
    { p: "Alejo", i: 0.75, f: 1.2 },
    { p: "Vamos", i: 1.5, f: 1.8 },
    { p: "con", i: 1.85, f: 2.0 },
    { p: "chat", i: 2.05, f: 2.3 },
    { p: "GPT", i: 2.3, f: 2.7 },
  ];
  const { palabras, puntaje } = alinear(guion, oido);
  assert.deepEqual(palabras.map((w) => w.p), ["Hola,", "soy", "Alejo.", "Vamos", "con", "ChatGPT", "hoy."]);
  assert.equal(palabras[0].i, 0.1);
  assert.ok(puntaje > 0.6 && puntaje < 1);
  for (let k = 1; k < palabras.length; k++) assert.ok(palabras[k].i >= palabras[k - 1].i, "los tiempos no retroceden");
  const l = letrasDePalabras(guion, palabras);
  assert.equal(l.letras.join(""), guion);
  assert.equal(l.inicio.length, guion.length);
  const i = guion.indexOf("Alejo");
  assert.equal(l.inicio[i], 0.75, "la primera letra de una palabra arranca cuando se dice");
  assert.ok(l.inicio[guion.indexOf("Vamos")] >= 1.5);
});

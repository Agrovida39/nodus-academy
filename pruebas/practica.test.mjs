// Preguntas de práctica y repaso espaciado: se crean del guion (OpenAI simulado), viajan al curso sin mostrar la
// respuesta, se califican en el servidor, cada pregunta vuelve con días de separación y las respuestas miden qué tanto
// se aprende cada clase. Se corre con `npm test`.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { cambiarEstado, guardarCurso, inscribir } from "../src/server/academia.ts";
import { base } from "../src/server/base.ts";
import { crearProyecto, usarEstudio, verProyecto } from "../src/server/estudio.ts";
import { aprendizaje, crearPreguntas, limpiarPreguntas, practicaDe, repasoDeHoy, responder } from "../src/server/practica.ts";
import { ErrorAcademia } from "../src/server/reglas.ts";

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "estas pruebas solo corren contra el emulador");
const db = base();
const ana = { uid: "ana-p", email: "ana@example.com", nombre: "Ana", verificado: true };
const beto = { uid: "beto-p", email: "beto@example.com", nombre: "Beto", verificado: true };
const DIA = 86_400_000;
const video = "https://youtu.be/dQw4w9WgXcQ";
const falla = async (promesa, patron) => assert.rejects(promesa, (e) => e instanceof ErrorAcademia && patron.test(e.message), `debía fallar con ${patron}`);

const iaFalsa = (d) => ({ chat: { completions: { create: async () => ({ model: "falso", choices: [{ message: { content: JSON.stringify(d) } }] }) } } });
const caso = (n) => ({ pregunta: `Caso ${n}: tu cliente pide un post. ¿Qué escribes primero?`, opciones: ["El rol", "Un saludo", "El precio", "Nada"], correcta: 0, explica: "La clase empieza por el rol." });

before(async () => {
  for (const col of ["proyectos_ia", "cursos", "matriculas", "practica"]) await db.recursiveDelete(db.collection(col));
});

test("las preguntas salen del guion, se revuelven, se validan y viajan al curso", async () => {
  const { id } = await crearProyecto(db, "Prompts", "Emprendedores");
  await usarEstudio(db, "guardar_pensum", { modulos: [{ titulo: "Uno", clases: [{ id: "1-1", titulo: "Rol" }] }] }, id);
  await usarEstudio(db, "guardar_guion", { clase: "1-1", escenas: [{ tipo: "portada", voz: "Empieza por el rol.", titulo: "Rol" }, { tipo: "cierre", voz: "Tu turno.", titulo: "Tu turno", texto: "Escribe" }] }, id);
  const mala = { pregunta: "Solo tres opciones", opciones: ["a", "b", "c"], correcta: 0, explica: "" };
  const r = await crearPreguntas(db, id, "1-1", iaFalsa({ preguntas: [caso(1), mala, caso(2), caso(3), caso(4)] }));
  assert.equal(r.preguntas.length, 3, "máximo 3 y sin las inválidas");
  assert.ok(r.preguntas.every((p) => p.correcta === "El rol"), "al revolver, la correcta sigue siendo la misma");
  await falla(crearPreguntas(db, id, "1-1", iaFalsa({ preguntas: [mala] })), /No salieron preguntas válidas/);

  let c = (await verProyecto(db, id)).clases[0];
  assert.deepEqual(c.practica, { preguntas: 3, vigentes: true, acierto: null, respuestas: 0, rehacer: false });
  const { cursoId } = await usarEstudio(db, "crear_curso_borrador", {}, id);
  const guardadas = (await db.collection("cursos").doc(cursoId).collection("privado").doc("preguntas").get()).data().preguntas["1-1"];
  assert.equal(guardadas.length, 3, "el curso recibe las preguntas");
  // Si el guion cambia, las preguntas quedan viejas.
  await usarEstudio(db, "guardar_guion", { clase: "1-1", escenas: [{ tipo: "portada", voz: "Primero el rol, siempre.", titulo: "Rol" }, { tipo: "cierre", voz: "Tu turno.", titulo: "Tu turno", texto: "Escribe" }] }, id);
  c = (await verProyecto(db, id)).clases[0];
  assert.equal(c.practica.vigentes, false);
});

test("el estudiante responde, el servidor califica y agenda los repasos; la medición marca las clases flojas", async () => {
  const { id: curso } = await guardarCurso(db, null, { titulo: "Curso de práctica", precio: 0, modulos: [{ nombre: "Uno" }], lecciones: [{ id: "1-1", modulo: "Uno", titulo: "Rol", minutos: 6, video }, { id: "1-2", modulo: "Uno", titulo: "Formato", minutos: 6, video }] });
  await cambiarEstado(db, curso, "publicado");
  const preguntas = [
    { id: "p1", pregunta: "¿Uno?", opciones: ["a", "b", "c", "d"], correcta: 2, explica: "Es c." },
    { id: "p2", pregunta: "¿Dos?", opciones: ["a", "b", "c", "d"], correcta: 0, explica: "Es a." },
    { id: "p3", pregunta: "¿Tres?", opciones: ["a", "b", "c", "d"], correcta: 1, explica: "Es b." },
  ];
  await db.collection("cursos").doc(curso).collection("privado").doc("preguntas").set({ preguntas: { "1-1": preguntas } });

  await falla(practicaDe(db, beto, curso, "1-1"), /Desbloquea/);
  await inscribir(db, ana, curso);
  const p = await practicaDe(db, ana, curso, "1-1");
  assert.equal(p.questions.length, 3);
  assert.equal(p.answered, false);
  assert.ok(!JSON.stringify(p).includes("correcta") && !JSON.stringify(p).includes("Es c"), "la respuesta no sale al navegador");
  assert.deepEqual((await practicaDe(db, ana, curso, "1-2")).questions, [], "una clase sin preguntas no muestra nada");
  await falla(responder(db, ana, curso, "1-2", [{ id: "p1", option: 0 }]), /todavía no tiene preguntas/);
  await falla(responder(db, ana, curso, "1-1", [{ id: "p1", option: 9 }, { id: "zz", option: 0 }]), /Responde al menos una/);

  const t0 = Date.now();
  const r = await responder(db, ana, curso, "1-1", [{ id: "p1", option: 2 }, { id: "p2", option: 3 }, { id: "p3", option: 1 }, { id: "p1", option: 0 }], t0);
  assert.equal(r.score, 2);
  assert.equal(r.total, 3, "una pregunta repetida en el mismo envío cuenta una vez");
  assert.deepEqual(r.results.find((x) => x.id === "p2"), { id: "p2", correct: false, answer: 0, explanation: "Es a." });
  assert.equal(r.nextReviewMs, t0 + DIA, "la que falló vuelve mañana");
  const ya = await practicaDe(db, ana, curso, "1-1");
  assert.equal(ya.answered, true);

  assert.equal((await repasoDeHoy(db, ana, t0 + DIA / 2)).pending, 0, "nada toca todavía");
  const manana = await repasoDeHoy(db, ana, t0 + DIA + 1);
  assert.deepEqual(manana.questions.map((q) => q.id), ["p2"]);
  assert.equal(manana.questions[0].lesson, "Rol");
  const tres = await repasoDeHoy(db, ana, t0 + 3 * DIA);
  assert.deepEqual(tres.questions.map((q) => q.id).sort(), ["p1", "p2", "p3"], "las acertadas vuelven a los 2 días");

  // Acertar en el repaso sube de caja: la siguiente vuelta es a los 7 días.
  const t1 = t0 + 3 * DIA;
  const r2 = await responder(db, ana, curso, "1-1", [{ id: "p1", option: 2 }], t1);
  assert.equal(r2.nextReviewMs, t1 + 7 * DIA);
  assert.ok(!(await repasoDeHoy(db, ana, t1 + DIA)).questions.some((q) => q.id === "p1"));

  const a = await aprendizaje(db, curso);
  assert.deepEqual(a.lecciones.find((l) => l.id === "1-1"), { id: "1-1", titulo: "Rol", preguntas: 3, respuestas: 4, aciertoPrimera: 67, aciertoRepaso: 100, rehacer: false });
  assert.equal(a.lecciones.find((l) => l.id === "1-2").aciertoPrimera, null);

  // Muchos fallan a la primera: la clase sale para rehacer.
  for (let i = 0; i < 4; i++) {
    const u = { uid: `alumno-${i}`, email: `a${i}@example.com`, nombre: "A", verificado: true };
    await inscribir(db, u, curso);
    await responder(db, u, curso, "1-1", [{ id: "p1", option: 0 }, { id: "p2", option: 1 }, { id: "p3", option: 1 }], t0);
  }
  const b = (await aprendizaje(db, curso)).lecciones.find((l) => l.id === "1-1");
  assert.equal(b.aciertoPrimera, 40, "6 de 15 a la primera");
  assert.equal(b.rehacer, true);
});

test("limpiarPreguntas descarta opciones repetidas y respuestas fuera de rango", () => {
  assert.equal(limpiarPreguntas([{ ...caso(1), opciones: ["a", "a", "b", "c"] }]).length, 0);
  assert.equal(limpiarPreguntas([{ ...caso(1), correcta: 4 }]).length, 0);
  assert.equal(limpiarPreguntas([caso(1), caso(1)]).length, 1, "la misma pregunta no se repite");
});

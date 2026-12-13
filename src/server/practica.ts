// Preguntas de práctica y repaso espaciado: lo que más respaldan los estudios para que un curso se aprenda de verdad
// (recordar algo de memoria enseña más que volver a verlo, y repartir los repasos en el tiempo todavía más).
//
// - Al aprobar un guion, la IA saca 3 preguntas de aplicación de esa clase (un caso y qué harías), con la explicación.
// - El estudiante las responde al terminar la clase; cada pregunta vuelve a los 2, 7, 21 y 60 días si la acierta, y al
//   día siguiente si la falla. «Repaso de hoy» junta las que tocan.
// - Cada respuesta suma a la medición de la clase: qué tanto se acierta la primera vez y en el repaso. Una clase donde
//   casi todos fallan se rehace.
//
// Colecciones: cursos/{id}/privado/preguntas (con la respuesta correcta, nunca va al navegador tal cual),
// cursos/{id}/privado/aprendizaje (la medición) y practica/{curso}_{uid} (el repaso de cada estudiante).
import { createHash } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import OpenAI from "openai";
import { accesoA, cursoPublicado } from "./academia.ts";
import { huellaGuion, leerGuion, PROYECTOS, verProyecto } from "./estudio.ts";
import { anotarConsumo, llaveOpenAI, MODELO } from "./ia.ts";
import { ErrorAcademia, puedeVer } from "./reglas.ts";
import type { Usuario } from "./sesion.ts";

export type Pregunta = { id: string; pregunta: string; opciones: string[]; correcta: number; explica: string };
type Estado = { caja: number; proximoMs: number; intentos: number; aciertos: number };

const DIA = 86_400_000;
/** Días hasta el siguiente repaso según la caja (cada acierto sube una caja; un error vuelve a la primera). */
export const REPASOS = [2, 7, 21, 60];
const MAX_REPASO = 5;
/** Con al menos estas respuestas y menos de este acierto a la primera, la clase se marca para rehacer. */
const MUESTRA = 10;
const ACIERTO_MINIMO = 60;

const texto = (v: unknown, max = 400) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const preguntasRef = (db: Firestore, curso: string) => db.collection("cursos").doc(curso).collection("privado").doc("preguntas");
const medicionRef = (db: Firestore, curso: string) => db.collection("cursos").doc(curso).collection("privado").doc("aprendizaje");
const practicaRef = (db: Firestore, curso: string, uid: string) => db.collection("practica").doc(`${curso}_${uid}`);

// ─────────────────────────────── Crear las preguntas (estudio) ───────────────────────────────

const ESQUEMA = {
  type: "object",
  additionalProperties: false,
  required: ["preguntas"],
  properties: {
    preguntas: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["pregunta", "opciones", "correcta", "explica"],
        properties: {
          pregunta: { type: "string", description: "Un caso concreto y la pregunta de qué hacer (máximo 300 caracteres)." },
          opciones: { type: "array", items: { type: "string" }, description: "Exactamente 4 opciones, todas creíbles." },
          correcta: { type: "integer", description: "Índice (0 a 3) de la opción correcta." },
          explica: { type: "string", description: "Por qué es la correcta, en 1 o 2 frases, con lo que enseña la clase." },
        },
      },
    },
  },
} as const;

function instrucciones(titulo: string, contexto: string) {
  return `Escribes las preguntas de práctica de una clase de Nodus Academy (curso «${titulo}»). Contexto: ${contexto || "(sin contexto)"}

Reglas:
- Exactamente 3 preguntas, solo con lo que enseña el guion (nada de fuera).
- Preguntas de APLICACIÓN: un caso corto y realista del público del curso y qué debe hacer, o cuál de varias versiones está mejor y por qué. Nada de memoria literal («¿qué dijo la clase?», «¿cuántos pasos son?»).
- 4 opciones creíbles, de largo parecido; las incorrectas son errores típicos, no absurdos. Nada de «todas las anteriores».
- La explicación dice por qué la correcta funciona, en 1 o 2 frases, con las palabras de la clase.
- Español de Colombia, frases cortas.`;
}

/** Revuelve las opciones para que la correcta no quede siempre en el mismo lugar. */
function revolver(p: { opciones: string[]; correcta: number }) {
  const orden = p.opciones.map((o, i) => ({ o, i, r: Math.random() })).sort((a, b) => a.r - b.r);
  return { opciones: orden.map((x) => x.o), correcta: orden.findIndex((x) => x.i === p.correcta) };
}

export function limpiarPreguntas(v: unknown): Pregunta[] {
  const lista = Array.isArray(v) ? v : [];
  const r: Pregunta[] = [];
  for (const x of lista.slice(0, 5)) {
    const pregunta = texto(x?.pregunta, 400);
    const opciones = (Array.isArray(x?.opciones) ? x.opciones : []).map((o: unknown) => texto(o, 200)).filter(Boolean);
    const correcta = Number(x?.correcta);
    if (!pregunta || opciones.length !== 4 || new Set(opciones).size !== 4 || !Number.isInteger(correcta) || correcta < 0 || correcta > 3) continue;
    const id = createHash("sha256").update(pregunta).digest("hex").slice(0, 10);
    if (r.some((y) => y.id === id)) continue;
    r.push({ id, pregunta, ...revolver({ opciones, correcta }), explica: texto(x?.explica, 400) });
  }
  return r;
}

/** Saca las preguntas de práctica de una clase a partir de su guion y las deja en el curso (si ya existe). */
export async function crearPreguntas(db: Firestore, proyecto: string, clase: unknown, cliente?: Pick<OpenAI, "chat">) {
  const [p, g] = await Promise.all([verProyecto(db, proyecto), leerGuion(db, proyecto, clase)]);
  if (!Array.isArray(g.escenas) || !g.escenas.length) throw new ErrorAcademia("Esa clase no tiene guion.");
  if (!cliente && !llaveOpenAI()) throw new ErrorAcademia("Las preguntas necesitan OPENAI_API_KEY en Netlify.", null, 503);
  const info = p.clases.find((c) => c.id === g.clase);
  const oa = cliente ?? new OpenAI({ apiKey: llaveOpenAI(), timeout: 50_000, maxRetries: 1 });
  const modelo = MODELO();
  const r = await oa.chat.completions.create({
    model: modelo,
    messages: [
      { role: "system", content: instrucciones(p.titulo, p.contexto) },
      { role: "user", content: `Clase ${g.clase}: «${info?.titulo ?? g.clase}».\n\nGuion (JSON; «voz» es lo que se oye):\n${JSON.stringify(g.escenas)}` },
    ],
    response_format: { type: "json_schema", json_schema: { name: "preguntas", strict: true, schema: ESQUEMA as unknown as Record<string, unknown> } },
    ...(/^gpt-(5\.\d|6)/i.test(modelo) ? { reasoning_effort: "low" as const } : {}),
    max_completion_tokens: 4000,
  });
  if (r.usage) await anotarConsumo(db, r.model || modelo, r.usage.prompt_tokens ?? 0, r.usage.completion_tokens ?? 0);
  let d: { preguntas?: unknown };
  try {
    d = JSON.parse(r.choices[0]?.message?.content || "");
  } catch {
    throw new ErrorAcademia("No salieron preguntas válidas: intenta de nuevo.", null, 502);
  }
  const preguntas = limpiarPreguntas(d.preguntas).slice(0, 3);
  if (preguntas.length < 2) throw new ErrorAcademia("No salieron preguntas válidas: intenta de nuevo.", null, 502);
  await db.collection(PROYECTOS).doc(proyecto).collection("clases").doc(g.clase).set({ preguntas: { lista: preguntas, huella: huellaGuion(g.escenas), creadoMs: Date.now() } }, { merge: true });
  if (p.cursoId) await preguntasRef(db, p.cursoId).set({ preguntas: { [g.clase]: preguntas } }, { merge: true });
  return { clase: g.clase, preguntas: preguntas.map((x) => ({ pregunta: x.pregunta, opciones: x.opciones, correcta: x.opciones[x.correcta], explica: x.explica })) };
}

// ─────────────────────────────── El estudiante ───────────────────────────────

async function preguntasDe(db: Firestore, curso: string, leccion: string): Promise<Pregunta[]> {
  const d = (await preguntasRef(db, curso).get()).data();
  return limpiarGuardadas(d?.preguntas?.[leccion]);
}
const limpiarGuardadas = (v: unknown): Pregunta[] => (Array.isArray(v) ? (v as Pregunta[]).filter((p) => p && typeof p.id === "string" && Array.isArray(p.opciones)) : []);
const publica = (p: Pregunta) => ({ id: p.id, question: p.pregunta, options: p.opciones });

async function exigirLeccion(db: Firestore, u: Usuario, curso: string, leccion: string) {
  const [c, a] = [await cursoPublicado(db, curso), await accesoA(db, curso, u)];
  const l = c.lecciones.find((x) => x.id === leccion);
  if (!l) throw new ErrorAcademia("Ese video no existe en este curso.", null, 404);
  if (!puedeVer(a, l)) throw new ErrorAcademia("Desbloquea el curso para ver este video.", { code: "bloqueado" }, 403);
  return { curso: c, leccion: l };
}

/** Las preguntas de una clase (sin la respuesta) y cuándo le toca el próximo repaso al estudiante. */
export async function practicaDe(db: Firestore, u: Usuario, curso: string, leccion: string) {
  await exigirLeccion(db, u, curso, leccion);
  const [ps, est] = await Promise.all([preguntasDe(db, curso, leccion), practicaRef(db, curso, u.uid).get()]);
  const mio = (est.data()?.p?.[leccion] ?? {}) as Record<string, Estado>;
  const hechas = ps.filter((p) => mio[p.id]);
  return {
    questions: ps.map(publica),
    answered: ps.length > 0 && hechas.length === ps.length,
    nextReviewMs: hechas.length ? Math.min(...hechas.map((p) => Number(mio[p.id].proximoMs) || 0)) : null,
  };
}

/** Califica las respuestas, agenda el próximo repaso de cada pregunta y suma a la medición de la clase. */
export async function responder(db: Firestore, u: Usuario, curso: string, leccion: string, respuestas: unknown, ahora = Date.now()) {
  await exigirLeccion(db, u, curso, leccion);
  const ps = await preguntasDe(db, curso, leccion);
  if (!ps.length) throw new ErrorAcademia("Esta clase todavía no tiene preguntas de práctica.", null, 404);
  const lista = (Array.isArray(respuestas) ? respuestas : []).slice(0, 10) as { id?: unknown; option?: unknown }[];
  const ref = practicaRef(db, curso, u.uid);
  const mio = ((await ref.get()).data()?.p?.[leccion] ?? {}) as Record<string, Estado>;
  const cambios: Record<string, Estado> = {};
  const medida = { primera: { r: 0, a: 0 }, repaso: { r: 0, a: 0 } };
  const results = [];
  for (const x of lista) {
    const p = ps.find((y) => y.id === x.id);
    const opcion = Number(x.option);
    if (!p || cambios[p.id] || !Number.isInteger(opcion) || opcion < 0 || opcion >= p.opciones.length) continue;
    const antes = mio[p.id];
    const acierto = opcion === p.correcta;
    const caja = acierto ? Math.min(REPASOS.length - 1, antes ? antes.caja + 1 : 0) : 0;
    cambios[p.id] = { caja, proximoMs: ahora + (acierto ? REPASOS[caja] : 1) * DIA, intentos: (antes?.intentos ?? 0) + 1, aciertos: (antes?.aciertos ?? 0) + (acierto ? 1 : 0) };
    const m = antes ? medida.repaso : medida.primera;
    m.r++;
    if (acierto) m.a++;
    results.push({ id: p.id, correct: acierto, answer: p.correcta, explanation: p.explica });
  }
  if (!results.length) throw new ErrorAcademia("Responde al menos una pregunta.");
  await Promise.all([
    ref.set({ uid: u.uid, cursoId: curso, p: { [leccion]: cambios }, actualizadoMs: ahora }, { merge: true }),
    medicionRef(db, curso).set(
      {
        lecciones: {
          [leccion]: {
            primeraRespuestas: FieldValue.increment(medida.primera.r),
            primeraAciertos: FieldValue.increment(medida.primera.a),
            repasoRespuestas: FieldValue.increment(medida.repaso.r),
            repasoAciertos: FieldValue.increment(medida.repaso.a),
          },
        },
        actualizadoMs: ahora,
      },
      { merge: true },
    ),
  ]);
  return { results, score: results.filter((r) => r.correct).length, total: results.length, nextReviewMs: Math.min(...Object.values(cambios).map((c) => c.proximoMs)) };
}

/** Las preguntas que le tocan hoy al estudiante, de todos sus cursos (de a 5). */
export async function repasoDeHoy(db: Firestore, u: Usuario, ahora = Date.now()) {
  const docs = (await db.collection("practica").where("uid", "==", u.uid).get()).docs;
  const tocan: { curso: string; leccion: string; id: string; proximoMs: number }[] = [];
  for (const d of docs) {
    const x = d.data();
    for (const [leccion, ps] of Object.entries((x.p ?? {}) as Record<string, Record<string, Estado>>))
      for (const [id, e] of Object.entries(ps)) if (Number(e.proximoMs) <= ahora) tocan.push({ curso: String(x.cursoId), leccion, id, proximoMs: Number(e.proximoMs) });
  }
  tocan.sort((a, b) => a.proximoMs - b.proximoMs);
  const questions = [];
  const cursos = new Map<string, { titulo: string; preguntas: Record<string, unknown>; lecciones: Map<string, { titulo: string; ver: boolean }> } | null>();
  let pendientes = 0;
  for (const t of tocan) {
    if (!cursos.has(t.curso)) {
      try {
        const [c, a, ps] = await Promise.all([cursoPublicado(db, t.curso), accesoA(db, t.curso, u), preguntasRef(db, t.curso).get()]);
        cursos.set(t.curso, { titulo: c.titulo, preguntas: (ps.data()?.preguntas ?? {}) as Record<string, unknown>, lecciones: new Map(c.lecciones.map((l) => [l.id, { titulo: l.titulo, ver: puedeVer(a, l) }])) });
      } catch {
        cursos.set(t.curso, null);
      }
    }
    const c = cursos.get(t.curso);
    const l = c?.lecciones.get(t.leccion);
    const p = c && l?.ver ? limpiarGuardadas(c.preguntas[t.leccion]).find((y) => y.id === t.id) : undefined;
    if (!c || !l || !p) continue;
    pendientes++;
    if (questions.length < MAX_REPASO) questions.push({ courseId: t.curso, course: c.titulo, lessonId: t.leccion, lesson: l.titulo, ...publica(p) });
  }
  return { pending: pendientes, questions };
}

// ─────────────────────────────── La medición (súper admin) ───────────────────────────────

const pct = (a: number, r: number) => (r ? Math.round((a / r) * 100) : null);

/** Qué tanto se aprende cada clase: acierto a la primera y en el repaso; las flojas salen para rehacer. */
export async function aprendizaje(db: Firestore, curso: string) {
  const [c, m, ps] = await Promise.all([db.collection("cursos").doc(curso).get(), medicionRef(db, curso).get(), preguntasRef(db, curso).get()]);
  if (!c.exists) throw new ErrorAcademia("Ese curso no existe.", null, 404);
  const med = (m.data()?.lecciones ?? {}) as Record<string, Record<string, number>>;
  const preg = (ps.data()?.preguntas ?? {}) as Record<string, unknown[]>;
  const lecciones = ((c.data()!.lecciones ?? []) as { id: string; titulo: string }[]).map((l) => {
    const x = med[l.id] ?? {};
    const r1 = Number(x.primeraRespuestas) || 0;
    const a1 = Number(x.primeraAciertos) || 0;
    const r2 = Number(x.repasoRespuestas) || 0;
    const a2 = Number(x.repasoAciertos) || 0;
    const primera = pct(a1, r1);
    return { id: l.id, titulo: l.titulo, preguntas: Array.isArray(preg[l.id]) ? preg[l.id].length : 0, respuestas: r1 + r2, aciertoPrimera: primera, aciertoRepaso: pct(a2, r2), rehacer: r1 >= MUESTRA && primera !== null && primera < ACIERTO_MINIMO };
  });
  return { cursoId: curso, titulo: String(c.data()!.titulo ?? ""), lecciones, regla: `Se marca para rehacer con ${MUESTRA}+ respuestas y menos de ${ACIERTO_MINIMO} % de acierto a la primera.` };
}

/** Resumen corto por clase para el estudio (cuántas preguntas tiene y cuánto se acierta). */
export async function resumenAprendizaje(db: Firestore, curso: string | null) {
  if (!curso) return new Map<string, { aciertoPrimera: number | null; respuestas: number; rehacer: boolean }>();
  const a = await aprendizaje(db, curso).catch(() => null);
  return new Map((a?.lecciones ?? []).map((l) => [l.id, { aciertoPrimera: l.aciertoPrimera, respuestas: l.respuestas, rehacer: l.rehacer }]));
}

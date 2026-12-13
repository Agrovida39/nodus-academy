// Filtro anti-relleno: antes de aprobar un guion, una IA lo lee como un alumno exigente que pagó caro y lo califica.
// Lo que no aporta (relleno, frases vacías, ejemplos genéricos, datos sin fuente) sale marcado con la frase exacta y
// el cambio que propone. Un guion que no pasa no se aprueba (salvo que la persona lo fuerce con un motivo).
// La calificación queda atada a la versión del guion: si el guion cambia, hay que revisarlo otra vez.
import type { Firestore } from "firebase-admin/firestore";
import OpenAI from "openai";
import { huellaGuion, listarNotas, leerGuion, PROYECTOS, verNota, verProyecto } from "./estudio.ts";
import { anotarConsumo, llaveOpenAI, MODELO } from "./ia.ts";
import { ErrorAcademia } from "./reglas.ts";

export const CRITERIOS = {
  densidad: { max: 25, que: "Cada escena aporta algo nuevo y útil; nada se repite; si una frase se borra y no se pierde nada, sobra." },
  prueba_real: { max: 25, que: "Hay casos, cifras, errores o demos reales de quien enseña (de sus notas de voz), no ejemplos genéricos que cualquiera inventa." },
  accionable: { max: 20, que: "El alumno sale con una tarea concreta que puede hacer hoy en unos 15 minutos y sabe exactamente cómo." },
  claridad: { max: 15, que: "Frases cortas, una idea a la vez, sin jerga sin explicar, va al punto desde la primera frase." },
  veracidad: { max: 15, que: "No hay afirmaciones dudosas, cifras sin fuente ni promesas de resultados o ganancias." },
} as const;
type Criterio = keyof typeof CRITERIOS;
export const NOTA_MINIMA = 75;
const PROBLEMAS = ["relleno", "vacio", "repetido", "generico", "sin_fuente", "promesa", "confuso"] as const;

export type Revision = {
  nota: number;
  pasa: boolean;
  puntajes: Record<Criterio, number>;
  resumen: string;
  cortes: { escena: string; frase: string; problema: (typeof PROBLEMAS)[number]; cambio: string }[];
  falta: string[];
  huella: string;
  modelo: string;
  revisadoMs: number;
};

const ESQUEMA = {
  type: "object",
  additionalProperties: false,
  required: ["puntajes", "resumen", "cortes", "falta"],
  properties: {
    puntajes: {
      type: "object",
      additionalProperties: false,
      required: Object.keys(CRITERIOS),
      properties: Object.fromEntries(Object.entries(CRITERIOS).map(([k, c]) => [k, { type: "integer", minimum: 0, maximum: c.max }])),
    },
    resumen: { type: "string", description: "Dos frases: qué tan valiosa es la clase y qué es lo más importante por arreglar." },
    cortes: {
      type: "array",
      description: "Cada frase que hay que cortar o cambiar, citada EXACTA de la voz de la escena.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["escena", "frase", "problema", "cambio"],
        properties: {
          escena: { type: "string", description: "id de la escena" },
          frase: { type: "string", description: "La frase exacta, copiada de la voz." },
          problema: { type: "string", enum: [...PROBLEMAS] },
          cambio: { type: "string", description: "El texto nuevo propuesto, o «borrar»." },
        },
      },
    },
    falta: { type: "array", items: { type: "string" }, description: "Lo que le falta a la clase para valer lo que cuesta (p. ej. «un caso real en el tip de calle»)." },
  },
} as const;

function instrucciones(titulo: string, contexto: string) {
  return `Eres el filtro de calidad de Nodus Academy. Lees el guion de una clase como un alumno exigente que pagó US$1.000 por el programa y no tolera relleno. Curso: «${titulo}».
Contexto del curso: ${contexto || "(sin contexto)"}

Califica con estos criterios (puntaje entero, máximo entre paréntesis):
${Object.entries(CRITERIOS)
  .map(([k, c]) => `- ${k} (${c.max}): ${c.que}`)
  .join("\n")}

Reglas:
- Sé estricto: un guion correcto pero genérico no pasa de 60. Para pasar de ${NOTA_MINIMA} necesita experiencia real y una tarea concreta.
- Relleno típico: saludos largos, «en el mundo de hoy», «la IA está revolucionando todo», «es muy importante», repetir lo que ya se dijo, anunciar lo que se va a decir, cerrar con frases motivacionales sin contenido.
- Un dato, cifra o caso que NO aparece en las notas de voz de la persona y no es de conocimiento general va como «sin_fuente» (puede ser inventado por la IA).
- Prometer ingresos o resultados («vas a recuperar tu inversión», «ganarás X») va como «promesa».
- En «cortes» cita la frase EXACTA de la voz (cópiala tal cual) y propone el cambio concreto. Máximo 12 cortes, los más importantes primero.
- No pidas cosas fuera del molde de 6 etapas. Español de Colombia.`;
}

/** Revisa el guion de una clase y guarda la revisión en la clase. */
export async function revisarGuion(db: Firestore, proyecto: string, clase: unknown, cliente?: Pick<OpenAI, "chat">): Promise<Revision> {
  const [p, g, ns] = await Promise.all([verProyecto(db, proyecto), leerGuion(db, proyecto, clase), listarNotas(db, proyecto)]);
  if (!Array.isArray(g.escenas) || !g.escenas.length) throw new ErrorAcademia("Esa clase no tiene guion para revisar.");
  if (!cliente && !llaveOpenAI()) throw new ErrorAcademia("El filtro necesita OPENAI_API_KEY en Netlify.", null, 503);
  // Las notas de voz son la fuente real: con ellas el filtro distingue un caso de la persona de uno inventado.
  let fuente = "";
  for (const n of ns.slice(0, 6)) {
    if (fuente.length > 24_000) break;
    fuente += `\n--- Nota «${n.nombre}» ---\n${String((await verNota(db, proyecto, n.id)).texto).slice(0, 12_000)}`;
  }
  const info = p.clases.find((c) => c.id === g.clase);
  const oa = cliente ?? new OpenAI({ apiKey: llaveOpenAI(), timeout: 50_000, maxRetries: 1 });
  const modelo = MODELO();
  const r = await oa.chat.completions.create({
    model: modelo,
    messages: [
      { role: "system", content: instrucciones(p.titulo, p.contexto) },
      {
        role: "user",
        content: `Clase ${g.clase}: «${info?.titulo ?? g.clase}» (módulo «${info?.modulo ?? ""}»).\n\nNotas de voz de la persona (la fuente real):${fuente || " (ninguna)"}\n\nGuion (JSON, escena por escena; «voz» es lo que se oye):\n${JSON.stringify(g.escenas)}`,
      },
    ],
    response_format: { type: "json_schema", json_schema: { name: "revision", strict: true, schema: ESQUEMA as unknown as Record<string, unknown> } },
    ...(/^gpt-(5\.\d|6)/i.test(modelo) ? { reasoning_effort: "medium" as const } : {}),
    max_completion_tokens: 8000,
  });
  if (r.usage) await anotarConsumo(db, r.model || modelo, r.usage.prompt_tokens ?? 0, r.usage.completion_tokens ?? 0);
  let d: Omit<Revision, "nota" | "pasa" | "huella" | "modelo" | "revisadoMs">;
  try {
    d = JSON.parse(r.choices[0]?.message?.content || "");
  } catch {
    throw new ErrorAcademia("El filtro no devolvió una revisión válida: intenta de nuevo.", null, 502);
  }
  const puntajes = Object.fromEntries(Object.entries(CRITERIOS).map(([k, c]) => [k, Math.max(0, Math.min(c.max, Math.round(Number(d.puntajes?.[k as Criterio]) || 0)))])) as Record<Criterio, number>;
  const nota = Object.values(puntajes).reduce((a, b) => a + b, 0);
  // Las frases citadas tienen que existir: así el cambio se puede aplicar sin adivinar.
  const voces = new Map((g.escenas as { id: string; voz: string }[]).map((e) => [e.id, e.voz.toLowerCase()]));
  const cortes = (Array.isArray(d.cortes) ? d.cortes : [])
    .filter((c) => voces.get(c.escena)?.includes(String(c.frase).toLowerCase().trim()))
    .slice(0, 12);
  const graves = cortes.filter((c) => c.problema === "promesa" || c.problema === "sin_fuente").length;
  const revision: Revision = {
    nota,
    // Pasa con nota mínima, sin la mitad o menos en prueba real y sin promesas ni datos sin fuente.
    pasa: nota >= NOTA_MINIMA && puntajes.prueba_real > CRITERIOS.prueba_real.max / 2 && graves === 0,
    puntajes,
    resumen: String(d.resumen ?? "").slice(0, 600),
    cortes,
    falta: (Array.isArray(d.falta) ? d.falta : []).map((x) => String(x).slice(0, 200)).slice(0, 6),
    huella: huellaGuion(g.escenas),
    modelo: r.model || modelo,
    revisadoMs: Date.now(),
  };
  await db.collection(PROYECTOS).doc(proyecto).collection("clases").doc(g.clase).set({ revision }, { merge: true });
  return revision;
}

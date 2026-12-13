// Estudio de cursos: cada curso nuevo es un «proyecto» con su memoria (contexto), su pensum, el guion de cada clase
// y el estado de su video. Lo usan Nodus IA (el chat del súper admin) y el conector de Claude (MCP) con las mismas
// herramientas. Las herramientas que gastan dinero o aprueban algo no corren solas: devuelven lo que costarían y
// esperan el «sí» de la persona (ver CONFIRMAR).
import type { Firestore } from "firebase-admin/firestore";
import { guardarCurso } from "./academia.ts";
import { ErrorAcademia } from "./reglas.ts";

export const PROYECTOS = "proyectos_ia";
export const GENERAL = "general";

// ─────────────────────────────── El molde de las clases ───────────────────────────────

/** Tipos de escena de la pizarra narrada y lo que lleva cada una (además de `id`, `tipo` y `voz`). */
export const ESCENAS: Record<string, string> = {
  portada: "titulo, subtitulo («Clase 1.1 · Módulo»), icono",
  objetivo: "texto («Al terminar vas a poder…», una frase), cuando",
  flujo: "titulo, pasos [2-4 × {texto, cuando, icono?}], nota? {texto, cuando}",
  lista: "titulo, lista [2-4 × {texto, detalle, cuando}]",
  clip: "archivo (enlace https a un clip propio o de stock con licencia; sin él sale una tarjeta), credito, rotulo, icono?",
  comparar: "titulo, antes {texto, cuando}, despues [{texto, parte (Rol|Tarea|Contexto|Formato), cuando}]",
  chat: "titulo, mensajes [{de: tu|ia, texto o lineas[], cuando}] (ejemplo real de una conversación con la IA)",
  resumen: "titulo, puntos [3 × {texto, cuando}]",
  pensum: "titulo, modulos [{titulo, icono, cuando}] (el mapa del curso, en la bienvenida)",
  cierre: "titulo («Tu turno»), texto (la tarea), lista? [palabras clave], siguiente («Siguiente clase: …»), icono",
};
export const ICONOS = ["agentes", "avatares", "campanas", "candado", "certificado", "coaching", "coliving", "comerciales", "finanzas", "flipping", "huerta", "ia", "kit", "laboratorio", "orellanas", "wallet"];

export const MOLDE = `Molde fijo de Nodus Academy:
- Clase 0 «Bienvenida» (gratis): qué vas a lograr, para quién es, el pensum (escena «pensum») y cómo funciona.
- Cada módulo abre con 30 s («en este módulo vas a…») y cierra con resumen y preguntas.
- Cada clase dura 3 a 8 minutos y sigue 6 escenas en orden: 1) portada, 2) objetivo («Al terminar vas a poder…»),
  3) explicación en la pizarra (flujo o lista), 4) ejemplo real (clip, comparar o chat), 5) resumen de 3 puntos,
  6) cierre «Tu turno» con una tarea corta y el adelanto de la siguiente clase. Una idea por clase.
- «voz» es lo que dice el narrador en esa escena, en español de Colombia, de tú, frases cortas. Cada «cuando» es una
  frase EXACTA que dice la voz de esa escena: en ese momento aparece el elemento en la pizarra.
Escenas: ${Object.entries(ESCENAS)
  .map(([k, v]) => `${k} (${v})`)
  .join("; ")}. Íconos: ${ICONOS.join(", ")}.`;

type Escena = Record<string, unknown> & { id: string; tipo: string; voz: string };
export type Pensum = { modulos: { titulo: string; objetivo: string; clases: { id: string; titulo: string; objetivo: string; minutos: number }[] }[] };

const texto = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** El pensum limpio, o un error que dice qué arreglar. */
export function limpiarPensum(v: unknown): Pensum {
  const m = (v as { modulos?: unknown })?.modulos;
  if (!Array.isArray(m) || !m.length || m.length > 10) throw new ErrorAcademia("El pensum necesita de 1 a 10 módulos.");
  const ids = new Set<string>();
  const modulos = m.map((x, i) => {
    const mod = (x ?? {}) as Record<string, unknown>;
    const titulo = texto(mod.titulo, 100);
    if (!titulo) throw new ErrorAcademia(`Al módulo ${i + 1} le falta el título.`);
    if (m.slice(0, i).some((y) => texto((y as Record<string, unknown>)?.titulo, 100) === titulo)) throw new ErrorAcademia(`Hay dos módulos llamados «${titulo}».`);
    const cl = mod.clases;
    if (!Array.isArray(cl) || !cl.length || cl.length > 12) throw new ErrorAcademia(`El módulo «${titulo}» necesita de 1 a 12 clases.`);
    const clases = cl.map((y, k) => {
      const c = (y ?? {}) as Record<string, unknown>;
      const id = texto(c.id, 40).toLowerCase();
      const t = texto(c.titulo, 140);
      if (!ID.test(id)) throw new ErrorAcademia(`La clase ${k + 1} de «${titulo}» necesita un id corto (letras, números y guiones), p. ej. «1-1».`);
      if (ids.has(id)) throw new ErrorAcademia(`El id de clase «${id}» está repetido.`);
      if (!t) throw new ErrorAcademia(`A la clase «${id}» le falta el título.`);
      ids.add(id);
      return { id, titulo: t, objetivo: texto(c.objetivo, 300), minutos: Math.min(20, Math.max(1, Math.round(Number(c.minutos) || 5))) };
    });
    return { titulo, objetivo: texto(mod.objetivo, 300), clases };
  });
  return { modulos };
}

/** Escenas limpias y los avisos del molde (lo que falta o sobra). Un error si no se pueden guardar. */
export function limpiarGuion(v: unknown): { escenas: Escena[]; avisos: string[]; caracteres: number } {
  if (!Array.isArray(v) || !v.length || v.length > 14) throw new ErrorAcademia("El guion necesita de 1 a 14 escenas.");
  const ids = new Set<string>();
  const escenas = v.map((x, i) => {
    const e = { ...((x ?? {}) as Record<string, unknown>) };
    const tipo = texto(e.tipo, 20);
    if (!(tipo in ESCENAS)) throw new ErrorAcademia(`La escena ${i + 1} tiene un tipo que no existe («${tipo}»). Tipos: ${Object.keys(ESCENAS).join(", ")}.`);
    const voz = texto(e.voz, 900);
    if (!voz) throw new ErrorAcademia(`A la escena ${i + 1} (${tipo}) le falta la voz.`);
    let id = texto(e.id, 30).toLowerCase() || tipo;
    if (!ID.test(id)) id = `${tipo}-${i + 1}`;
    while (ids.has(id)) id = `${id}-${i + 1}`;
    ids.add(id);
    return { ...e, id, tipo, voz } as Escena;
  });
  const avisos: string[] = [];
  const tipos = escenas.map((e) => e.tipo);
  if (tipos[0] !== "portada") avisos.push("La clase debe empezar con la portada.");
  if (!tipos.includes("objetivo")) avisos.push("Falta la escena «objetivo» («Al terminar vas a poder…»).");
  if (!tipos.some((t) => ["clip", "comparar", "chat"].includes(t))) avisos.push("Falta un ejemplo real (clip, comparar o chat).");
  if (!tipos.includes("resumen")) avisos.push("Falta el resumen de 3 puntos.");
  if (tipos.at(-1) !== "cierre") avisos.push("La clase debe terminar con el cierre «Tu turno».");
  // Lo que la pizarra necesita de cada tipo (sin eso, la escena sale incompleta).
  const lleno = (x: unknown) => (typeof x === "string" ? x.trim().length > 0 : Boolean(x));
  const lista = (x: unknown, min: number, max: number) => Array.isArray(x) && x.length >= min && x.length <= max;
  for (const e of escenas) {
    const falta = (q: string) => avisos.push(`Escena «${e.id}» (${e.tipo}): ${q}.`);
    switch (e.tipo) {
      case "portada":
        if (!lleno(e.titulo)) falta("falta el título");
        if (!ICONOS.includes(String(e.icono))) falta(`el ícono debe ser uno de: ${ICONOS.join(", ")}`);
        break;
      case "objetivo":
        if (!lleno(e.texto)) falta("falta el texto del objetivo");
        break;
      case "flujo":
        if (!lleno(e.titulo)) falta("falta el título");
        if (!lista(e.pasos, 2, 4)) falta("necesita de 2 a 4 pasos");
        break;
      case "lista":
        if (!lleno(e.titulo)) falta("falta el título");
        if (!lista(e.lista, 2, 4)) falta("necesita de 2 a 4 elementos");
        break;
      case "clip":
        if (!/^https:\/\//.test(String(e.archivo ?? ""))) falta("sin un enlace https al clip sale como tarjeta con el rótulo");
        if (!lleno(e.rotulo)) falta("falta el rótulo");
        break;
      case "comparar":
        if (!lleno((e.antes as { texto?: unknown } | undefined)?.texto)) falta("falta el «antes»");
        if (!lista(e.despues, 1, 6)) falta("falta el «después» (1 a 6 partes)");
        break;
      case "chat":
        if (!lista(e.mensajes, 2, 5)) falta("necesita de 2 a 5 mensajes");
        break;
      case "resumen":
        if (!lista(e.puntos, 2, 4)) falta("necesita 3 puntos");
        break;
      case "pensum":
        if (!lista(e.modulos, 1, 8)) falta("necesita de 1 a 8 módulos");
        break;
      case "cierre":
        if (!lleno(e.texto)) falta("falta la tarea («texto»)");
        if (!ICONOS.includes(String(e.icono))) falta(`el ícono debe ser uno de: ${ICONOS.join(", ")}`);
        break;
    }
  }
  // Cada «cuando» tiene que ser una frase que la voz de esa escena dice de verdad.
  for (const e of escenas) {
    const dicho = e.voz.toLowerCase();
    const frases: string[] = [];
    JSON.stringify(e, (k, val) => {
      if (k === "cuando" && typeof val === "string") frases.push(val);
      return val;
    });
    for (const f of frases) if (!dicho.includes(f.toLowerCase())) avisos.push(`Escena «${e.id}»: la voz no dice «${f}».`);
  }
  const caracteres = escenas.reduce((n, e) => n + e.voz.length, 0);
  const minutos = caracteres / 15 / 60;
  if (minutos > 8.5) avisos.push(`La clase dura unos ${minutos.toFixed(1)} minutos: pártela en dos (máximo 8).`);
  return { escenas, avisos, caracteres };
}

// ─────────────────────────────── Costos ───────────────────────────────

/** Créditos de Magnific por carácter de voz (medido: 266 créditos por 1.290 caracteres con la indicación de tono). */
export const CREDITOS_POR_CARACTER = 0.21;
export const estimarVoz = (caracteres: number) => Math.ceil((caracteres + 90) * CREDITOS_POR_CARACTER);

/** Lo que cuesta la voz de una clase con el proveedor elegido (para mostrarlo antes de gastar). */
export function costoVoz(voz: Voz, caracteres: number): string {
  if (voz.proveedor === "elevenlabs") return `${caracteres.toLocaleString("es-CO")} caracteres de tu plan de ElevenLabs`;
  // LucidVoice: 1 crédito por carácter con LucidPro (0,6 con LucidFlash); el pack de 100.000 créditos vale US$8.
  if (voz.proveedor === "lucidvoice") return `${caracteres.toLocaleString("es-CO")} créditos de LucidVoice (≈ US$${((caracteres * 8) / 100_000).toFixed(2)})`;
  return `${estimarVoz(caracteres)} créditos de Magnific (estimado)`;
}

// ─────────────────────────────── Proyectos ───────────────────────────────

const ref = (db: Firestore, id: string) => db.collection(PROYECTOS).doc(id);
export const PROVEEDORES_VOZ = ["magnific", "elevenlabs", "lucidvoice"] as const;
export type Voz = { proveedor: (typeof PROVEEDORES_VOZ)[number]; id: string; nombre: string };
export const VOZ_ALEJO: Voz = { proveedor: "magnific", id: "76", nombre: "Alejo Vargas" };
/** LucidVoice es la primera opción. Mientras no haya una voz elegida, la fábrica no arranca. */
export const VOZ_SIN_ELEGIR: Voz = { proveedor: "lucidvoice", id: "", nombre: "Tu voz de LucidVoice (falta elegirla)" };
const AJUSTE_VOZ = (db: Firestore) => db.collection("estudio_ajustes").doc("voz");

/** La voz de todo proyecto que no eligió una propia. */
export async function vozPredeterminada(db: Firestore): Promise<Voz> {
  const v = (await AJUSTE_VOZ(db).get()).data()?.voz as Voz | undefined;
  return v?.id ? v : VOZ_SIN_ELEGIR;
}

// Alejo (Magnific 76) era la voz de fábrica de los primeros proyectos, pero Magnific no tiene llave de API:
// esos proyectos pasan a la voz predeterminada.
const vozPropia = (v: unknown) => {
  const x = v as Voz | undefined;
  return x?.id && !(x.proveedor === VOZ_ALEJO.proveedor && x.id === VOZ_ALEJO.id) ? x : null;
};

export async function asegurarGeneral(db: Firestore) {
  const r = ref(db, GENERAL);
  if (!(await r.get()).exists) await r.set({ titulo: "General", contexto: "", pensum: null, cursoId: null, voz: null, creadoMs: Date.now(), actualizadoMs: Date.now() });
}

export async function listarProyectos(db: Firestore) {
  await asegurarGeneral(db);
  const s = await db.collection(PROYECTOS).orderBy("actualizadoMs", "desc").limit(50).get();
  return s.docs.map((d) => {
    const x = d.data();
    const p = x.pensum as Pensum | null;
    return { id: d.id, titulo: texto(x.titulo), cursoId: x.cursoId ?? null, modulos: p?.modulos.length ?? 0, clases: p?.modulos.reduce((n, m) => n + m.clases.length, 0) ?? 0, actualizadoMs: Number(x.actualizadoMs) || 0 };
  });
}

export async function crearProyecto(db: Firestore, titulo: unknown, contexto: unknown) {
  const t = texto(titulo, 120);
  if (!t) throw new ErrorAcademia("El proyecto necesita un título.");
  const ahora = Date.now();
  const r = db.collection(PROYECTOS).doc();
  await r.set({ titulo: t, contexto: texto(contexto, 8000), pensum: null, cursoId: null, voz: null, creadoMs: ahora, actualizadoMs: ahora });
  return { id: r.id, titulo: t };
}

export async function verProyecto(db: Firestore, id: string) {
  const s = await ref(db, id).get();
  if (!s.exists) throw new ErrorAcademia("Ese proyecto no existe.", null, 404);
  const x = s.data()!;
  const clases = await ref(db, id).collection("clases").get();
  const porId = new Map(clases.docs.map((d) => [d.id, d.data()]));
  const pensum = (x.pensum ?? null) as Pensum | null;
  return {
    id,
    titulo: texto(x.titulo),
    contexto: texto(x.contexto, 8000),
    voz: vozPropia(x.voz) ?? (await vozPredeterminada(db)),
    cursoId: x.cursoId ?? null,
    pensum,
    clases: (pensum?.modulos ?? []).flatMap((m) =>
      m.clases.map((c) => {
        const d = porId.get(c.id);
        return { id: c.id, modulo: m.titulo, titulo: c.titulo, estado: (d?.estado as string) ?? "sin guion", escenas: Array.isArray(d?.escenas) ? d.escenas.length : 0, avisos: (d?.avisos as string[]) ?? [], video: (d?.video as string) ?? null, ...(d?.detalle ? { detalle: String(d.detalle) } : {}) };
      }),
    ),
  };
}

async function tocar(db: Firestore, id: string, datos: Record<string, unknown> = {}) {
  const r = ref(db, id);
  if (!(await r.get()).exists) throw new ErrorAcademia("Ese proyecto no existe.", null, 404);
  await r.set({ ...datos, actualizadoMs: Date.now() }, { merge: true });
}

export async function guardarGuion(db: Firestore, proyecto: string, claseId: unknown, escenas: unknown) {
  const p = await verProyecto(db, proyecto);
  const id = texto(claseId, 40).toLowerCase();
  const clase = p.clases.find((c) => c.id === id);
  if (!clase) throw new ErrorAcademia(`La clase «${id}» no está en el pensum. Guarda primero el pensum con esa clase.`);
  if (clase.estado === "en_fabrica") throw new ErrorAcademia("Esa clase se está armando en la fábrica: espera a que termine.");
  const g = limpiarGuion(escenas);
  await ref(db, proyecto).collection("clases").doc(id).set({ escenas: g.escenas, avisos: g.avisos, caracteres: g.caracteres, estado: "guion", actualizadoMs: Date.now() }, { merge: true });
  await tocar(db, proyecto);
  return { clase: id, escenas: g.escenas.length, avisos: g.avisos, minutos: Number((g.caracteres / 15 / 60).toFixed(1)), costoVoz: costoVoz(p.voz, g.caracteres) };
}

export async function leerGuion(db: Firestore, proyecto: string, claseId: unknown) {
  const id = texto(claseId, 40).toLowerCase();
  const s = await ref(db, proyecto).collection("clases").doc(id).get();
  if (!s.exists) throw new ErrorAcademia(`La clase «${id}» todavía no tiene guion.`, null, 404);
  const d = s.data()!;
  return { clase: id, estado: d.estado, escenas: d.escenas, avisos: d.avisos ?? [], video: d.video ?? null, detalle: d.detalle ?? null, enviadoMs: Number(d.enviadoMs) || 0 };
}

/** El curso de la academia (en borrador) con el temario del pensum; los videos se ponen cuando la fábrica los arma. */
export async function cursoDesdePensum(db: Firestore, proyecto: string, precio: unknown, resumen: unknown) {
  const p = await verProyecto(db, proyecto);
  if (!p.pensum) throw new ErrorAcademia("Primero guarda el pensum del proyecto.");
  const clases = await ref(db, proyecto).collection("clases").get();
  // Los videos que ya tenga el curso (puestos a mano en el editor) se conservan; los de la fábrica tienen prioridad.
  const antes = p.cursoId ? (((await db.collection("cursos").doc(p.cursoId).collection("privado").doc("videos").get()).data()?.videos ?? {}) as Record<string, string>) : {};
  const video = new Map<string, string | undefined>(Object.entries(antes));
  for (const d of clases.docs) if (d.data().video) video.set(d.id, d.data().video as string);
  const curso = {
    titulo: p.titulo,
    resumen: texto(resumen, 400) || p.pensum.modulos.map((m) => m.titulo).join(" · ").slice(0, 400),
    grupo: "Inteligencia artificial",
    precio: Math.max(0, Math.round((Number(precio) || 0) / 1000) * 1000),
    portada: null,
    aliado: null,
    modulos: p.pensum.modulos.map((m) => ({ nombre: m.titulo })),
    lecciones: p.pensum.modulos.flatMap((m, i) => m.clases.map((c, k) => ({ id: c.id, modulo: m.titulo, titulo: c.titulo, minutos: c.minutos, gratis: i === 0 && k === 0, ...(video.get(c.id) ? { video: video.get(c.id) } : {}) }))),
  };
  const r = await guardarCurso(db, p.cursoId, curso);
  await tocar(db, proyecto, { cursoId: r.id });
  return { cursoId: r.id, estado: "borrador", falta: r.falta };
}

// ─────────────────────────────── Herramientas ───────────────────────────────

type Esquema = { type: "object"; properties: Record<string, unknown>; required?: string[]; additionalProperties?: boolean };
export type HerramientaEstudio = { name: string; description: string; parameters: Esquema; confirmar?: boolean };
const obj = (properties: Record<string, unknown> = {}, required: string[] = []): Esquema => ({ type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false });
const PROYECTO = { proyecto: { type: "string", description: "Id del proyecto. Vacío = el proyecto abierto en el chat." } };

export const HERRAMIENTAS_ESTUDIO: HerramientaEstudio[] = [
  { name: "proyectos", description: "Los proyectos de curso (cada uno con su pensum y sus clases).", parameters: obj() },
  { name: "ver_proyecto", description: "Detalle de un proyecto: contexto (memoria), voz, pensum y estado de cada clase.", parameters: obj(PROYECTO) },
  { name: "crear_proyecto", description: "Crea un proyecto para un curso nuevo, con el contexto inicial (tema, público, resultado prometido, nivel, tono).", parameters: obj({ titulo: { type: "string" }, contexto: { type: "string" } }, ["titulo", "contexto"]) },
  { name: "guardar_contexto", description: "Reemplaza la memoria del proyecto: público, tono, promesa, decisiones tomadas y pendientes. Escríbela completa (no solo lo nuevo).", parameters: obj({ ...PROYECTO, contexto: { type: "string" } }, ["contexto"]) },
  {
    name: "guardar_pensum",
    description: "Guarda el pensum (módulos y clases). Incluye la clase 0 de bienvenida al inicio del módulo 1.",
    parameters: obj(
      {
        ...PROYECTO,
        modulos: {
          type: "array",
          items: {
            type: "object",
            properties: {
              titulo: { type: "string" },
              objetivo: { type: "string" },
              clases: { type: "array", items: { type: "object", properties: { id: { type: "string", description: "Corto y único, p. ej. «0-0», «1-1»." }, titulo: { type: "string" }, objetivo: { type: "string" }, minutos: { type: "integer" } }, required: ["id", "titulo"] } },
            },
            required: ["titulo", "clases"],
          },
        },
      },
      ["modulos"],
    ),
  },
  { name: "ver_guion", description: "El guion de una clase, escena por escena.", parameters: obj({ ...PROYECTO, clase: { type: "string" } }, ["clase"]) },
  {
    name: "guardar_guion",
    description: "Guarda (o reemplaza) el guion de una clase con el molde de escenas. Devuelve avisos si algo no cumple el molde: corrígelos y vuelve a guardar.",
    parameters: obj({ ...PROYECTO, clase: { type: "string" }, escenas: { type: "array", items: { type: "object", description: "{ id, tipo, voz, ...campos del tipo }" } } }, ["clase", "escenas"]),
  },
  { name: "aprobar_guion", description: "Marca el guion de una clase como aprobado para armar el video. Lo confirma la persona en pantalla.", parameters: obj({ ...PROYECTO, clase: { type: "string" } }, ["clase"]), confirmar: true },
  { name: "elegir_voz", description: "La voz del narrador de todo el curso. La primera opción es LucidVoice (id = apiVoiceId, lucidbot-…); ElevenLabs (id = voice_id) es el respaldo. Con «para_todos» queda como la voz de todos los proyectos que no tengan una propia.", parameters: obj({ ...PROYECTO, proveedor: { type: "string", enum: [...PROVEEDORES_VOZ] }, id: { type: "string" }, nombre: { type: "string" }, para_todos: { type: "boolean" } }, ["proveedor", "id", "nombre"]) },
  { name: "crear_curso_borrador", description: "Crea o actualiza en la academia el curso de este proyecto, en borrador, con el temario del pensum. Nunca lo publica.", parameters: obj({ ...PROYECTO, precio: { type: "integer", description: "Precio en pesos colombianos (se redondea a miles; 0 = gratis)." }, resumen: { type: "string" } }) },
  { name: "armar_clase", description: "Manda a la fábrica de video una clase con el guion aprobado: voz, pizarra, clips y subida a Bunny. Gasta créditos: la persona lo confirma en pantalla.", parameters: obj({ ...PROYECTO, clase: { type: "string" } }, ["clase"]), confirmar: true },
];

/** Lo que verá la persona antes de confirmar (qué se hará y cuánto cuesta). */
export async function presupuesto(db: Firestore, nombre: string, a: Record<string, unknown>, proyecto: string): Promise<{ resumen: string; costo: string }> {
  const p = texto(a.proyecto, 60) || proyecto;
  const g = await leerGuion(db, p, a.clase);
  const caracteres = (g.escenas as Escena[]).reduce((n, e) => n + String(e.voz).length, 0);
  if (nombre === "aprobar_guion") return { resumen: `Aprobar el guion de la clase ${g.clase} (${(g.escenas as unknown[]).length} escenas${g.avisos.length ? `, ${g.avisos.length} avisos sin resolver` : ""}).`, costo: "Gratis" };
  const { voz } = await verProyecto(db, p);
  return { resumen: `Armar el video de la clase ${g.clase} con la voz de ${voz.nombre}: voz, pizarra y subida a Bunny.`, costo: `${costoVoz(voz, caracteres)} por la voz + clips de stock que use` };
}

export type Fabrica = { armar: (proyecto: string, clase: string) => Promise<{ ok: true; detalle: string }> };

export async function usarEstudio(db: Firestore, nombre: string, a: Record<string, unknown>, proyecto: string, fabrica?: Fabrica): Promise<unknown> {
  const p = texto(a.proyecto, 60) || proyecto;
  switch (nombre) {
    case "proyectos":
      return listarProyectos(db);
    case "ver_proyecto":
      return { ...(await verProyecto(db, p)), molde: MOLDE };
    case "crear_proyecto":
      return crearProyecto(db, a.titulo, a.contexto);
    case "guardar_contexto":
      await tocar(db, p, { contexto: texto(a.contexto, 8000) });
      return { ok: true };
    case "guardar_pensum": {
      const pensum = limpiarPensum({ modulos: a.modulos });
      await tocar(db, p, { pensum });
      return { ok: true, modulos: pensum.modulos.length, clases: pensum.modulos.reduce((n, m) => n + m.clases.length, 0) };
    }
    case "ver_guion":
      return leerGuion(db, p, a.clase);
    case "guardar_guion":
      return guardarGuion(db, p, a.clase, a.escenas);
    case "aprobar_guion": {
      const g = await leerGuion(db, p, a.clase);
      await ref(db, p).collection("clases").doc(g.clase).set({ estado: "aprobado", aprobadoMs: Date.now() }, { merge: true });
      return { ok: true, clase: g.clase, estado: "aprobado" };
    }
    case "elegir_voz": {
      const prov = PROVEEDORES_VOZ.find((x) => x === a.proveedor) ?? "lucidvoice";
      if (!texto(a.id, 60)) throw new ErrorAcademia("Falta el id de la voz.");
      const voz: Voz = { proveedor: prov, id: texto(a.id, 60), nombre: texto(a.nombre, 80) || texto(a.id, 60) };
      if (a.para_todos === true) {
        await AJUSTE_VOZ(db).set({ voz, actualizadoMs: Date.now() });
        return { ok: true, voz, para: "todos los proyectos sin voz propia" };
      }
      await tocar(db, p, { voz });
      return { ok: true, voz };
    }
    case "crear_curso_borrador":
      return cursoDesdePensum(db, p, a.precio, a.resumen);
    case "armar_clase": {
      const g = await leerGuion(db, p, a.clase);
      // Se puede rehacer un video listo o uno fallido; una orden que lleva más de 40 minutos sin respuesta se da por perdida.
      const colgada = g.estado === "en_fabrica" && Date.now() - g.enviadoMs > 40 * 60_000;
      if (g.estado === "en_fabrica" && !colgada) throw new ErrorAcademia("Esa clase ya se está armando en la fábrica: espera a que termine.");
      if (!["aprobado", "error", "listo"].includes(String(g.estado)) && !colgada) throw new ErrorAcademia("Primero aprueba el guion de esa clase.");
      if (!(await verProyecto(db, p)).voz.id) throw new ErrorAcademia("Falta la voz del narrador: clónala o elígela en LucidVoice y guárdala con elegir_voz.");
      if (!fabrica) throw new ErrorAcademia("La fábrica de video todavía no está conectada (falta GITHUB_TOKEN_FABRICA en Netlify).");
      const r = await fabrica.armar(p, g.clase);
      await ref(db, p).collection("clases").doc(g.clase).set({ estado: "en_fabrica", enviadoMs: Date.now(), detalle: null }, { merge: true });
      return r;
    }
    default:
      throw new ErrorAcademia(`No hay una herramienta llamada «${nombre}».`, null, 404);
  }
}

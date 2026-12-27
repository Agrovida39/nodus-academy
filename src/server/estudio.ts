// Estudio de cursos: cada curso nuevo es un «proyecto» con su memoria (contexto), su pensum, el guion de cada clase
// y el estado de su video. Lo usan Nodus IA (el chat del súper admin) y el conector de Claude (MCP) con las mismas
// herramientas. Las herramientas que gastan dinero o aprueban algo no corren solas: devuelven lo que costarían y
// esperan el «sí» de la persona (ver CONFIRMAR).
import { createHash } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { guardarCurso } from "./academia.ts";
import { MAX_NOTA, transcribir } from "./nota.ts";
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
  foto: "archivo (enlace https a una imagen JPG, PNG o WebP: una foto real o una ilustración de crear_imagen), origen (real|ia; las de crear_imagen quedan «ia» solas y llevan el crédito «Ilustración hecha con IA»), pie (qué se ve, corto), puntos? [hasta 3 × {texto, cuando}] (notas que aparecen sobre la imagen), rotulo? (en la etapa calle: «Tip de calle»), credito?",
  comparar: "titulo, antes {texto, cuando}, despues [{texto, parte (Rol|Tarea|Contexto|Formato), cuando}]",
  chat: "titulo, mensajes [{de: tu|ia, texto o lineas[], cuando}] (ejemplo real de una conversación con la IA)",
  resumen: "titulo, puntos [3 × {texto, cuando}]",
  pensum: "titulo, modulos [{titulo, icono, cuando}] (el mapa del curso, en la bienvenida)",
  cierre: "titulo («Tu turno»), texto (la tarea), lista? [palabras clave], siguiente («Siguiente clase: …»), icono",
};
export const ICONOS_NODUS = ["agentes", "avatares", "campanas", "candado", "certificado", "coaching", "coliving", "comerciales", "finanzas", "flipping", "huerta", "ia", "kit", "laboratorio", "orellanas", "wallet"];
/** Tanda de íconos 3D de Soy Fungi (soyfungi.com), para los videos de sus cursos: mismos nombres que en Soy Fungi con «sf-» */
export const ICONOS_SOY_FUNGI = ["sf-fungia", "sf-clientes", "sf-embudo", "sf-hongos", "sf-mi-finca", "sf-cultivos", "sf-cosecha", "sf-micelio", "sf-sustrato", "sf-fructificacion", "sf-inoculacion", "sf-incubacion", "sf-laboratorio", "sf-tienda-fungi", "sf-catalogo", "sf-pedidos", "sf-domicilios", "sf-pos", "sf-billetera", "sf-fungi-pay", "sf-academia", "sf-meta-campanas", "sf-meta-publicaciones", "sf-meta-reels", "sf-meta-medios", "sf-meta-resultados", "sf-contenido-ia", "sf-fotos-ia", "sf-videos", "sf-calendario", "sf-whatsapp", "sf-perfil", "sf-recetas", "sf-chef-fungi", "sf-trazabilidad", "sf-ventas", "sf-cuenta", "sf-config", "sf-panel", "sf-compras"];
/** Íconos 3D de INNOVA (innovaloft.com), para los videos de sus tutoriales: mismos íconos de la plataforma con «in-» */
export const ICONOS_INNOVA = ["in-claude", "in-llave", "in-integraciones", "in-innova", "in-tokens", "in-agentes", "in-comprador", "in-constructor", "in-proveedor", "in-agente", "in-trabaja", "in-arquitecto", "in-planos", "in-presupuestos", "in-espacios", "in-jardines", "in-bodegas", "in-operacion", "in-campanas", "in-ventas", "in-pagina", "in-agentes-panel", "in-gastos", "in-cartera", "in-clientes", "in-solicitudes", "in-etapas", "in-innovapay", "in-contenido"];
/**
 * Íconos 3D de la pizarra (public/iconos/), en grupos. «agro» es el agro tradicional y las redes (Meta y campañas);
 * «fungi» es el mundo de los hongos (cepa, sustrato, inoculación, colonización, fructificación, cosecha); «soy-fungi»
 * son los módulos de la plataforma Soy Fungi. En un curso de hongos o de Soy Fungi se usan «fungi» y «soy-fungi».
 */
export const ICONOS_GRUPOS: Record<string, string[]> = {
  cursos: ICONOS_NODUS,
  agro: ["activar-campana", "alcance", "anuncio", "borrador-pausa", "boton-whatsapp", "clics", "conectar-cuentas", "contactos", "cuenta-profesional", "cuenta-publicitaria", "gasto-maximo", "pagina-finca", "pieza-video", "presupuesto", "publico", "resultados", "revision-meta", "tarjeta-pago", "textos-ia", "ubicacion-radio"],
  fungi: ["cepa", "champinones", "clima-sala", "colonizacion", "contaminacion", "cosecha-hongos", "esterilizacion", "fructificacion", "incubacion", "inoculacion", "laboratorio-hongos", "mezcla-sustrato", "micelio", "orellana-racimo", "pasteurizacion", "pesaje-cosecha", "primordios", "semilla-grano", "sustrato", "tubular"],
  "soy-fungi": ICONOS_SOY_FUNGI,
  innova: ICONOS_INNOVA,
};
export const ICONOS = Object.values(ICONOS_GRUPOS).flat();

/**
 * Las 6 etapas de cada clase (menos la bienvenida), en este orden. Cada escena lleva su «etapa» y solo puede ser de
 * los tipos de esa etapa.
 */
export const ETAPAS = [
  { id: "gancho", nombre: "Gancho de resultado", tipos: ["portada", "objetivo", "foto"], que: "al grano, qué vas a lograr hoy, sin saludos largos (máx. 30 s)" },
  { id: "costo", nombre: "El costo de hacerlo mal", tipos: ["comparar", "lista", "foto"], que: "el error común y cuánto tiempo o plata cuesta (antes vs. después)" },
  { id: "mapa", nombre: "El mapa en 3 pasos", tipos: ["flujo", "lista", "foto"], que: "el método en 3 o 4 pasos, sin relleno" },
  { id: "demo", nombre: "Demo real", tipos: ["clip", "chat", "foto"], que: "cómo se hace de verdad: grabación de pantalla (clip), una conversación real con la IA (chat) o una foto real del paso. Es lo que justifica el precio: nunca una ilustración" },
  { id: "calle", nombre: "Tip de calle", tipos: ["foto", "clip"], que: "una lección real de sus obras, edificios o negocios, con foto o clip REAL (nunca una ilustración)" },
  { id: "accion", nombre: "Acción y puente", tipos: ["resumen", "cierre"], que: "una tarea de hoy (15 min) y el adelanto de la siguiente clase; termina en «cierre»" },
] as const;
const ETAPA = new Map<string, (typeof ETAPAS)[number]>(ETAPAS.map((e) => [e.id, e]));
const GANCHO_MAX_CARACTERES = 450; // ≈ 30 s de voz

export const MOLDE = `Molde fijo de Nodus Academy:
- Clase 0 «Bienvenida» (gratis): qué vas a lograr, para quién es, el pensum (escena «pensum») y cómo funciona.
- Cada clase dura 5 a 7 minutos (máximo 8), una idea por clase, y sigue 6 etapas en orden. Cada escena lleva
  «etapa» con el id de su etapa:
${ETAPAS.map((e, i) => `  ${i + 1}) ${e.id} — ${e.nombre}: ${e.que}. Escenas: ${e.tipos.join(" o ")}.`).join("\n")}
- Regla 70/30: el contenido sale de la experiencia real de la persona, no de la IA. Si mandó una nota de voz
  (ver_nota), el guion se arma con SUS cifras, errores y casos; el tip de calle sale de ahí y nunca se inventa. Si no
  hay material real para la demo o el tip, pídeselo (un enlace https de la grabación de pantalla o de la foto).
- Imágenes (mixto, IA + realidad): las etapas que explican (gancho, costo, mapa) se ilustran con crear_imagen: una
  escena «foto» con la ilustración, «pie» corto y «puntos» que señalan lo que dice la voz. Una imagen detallada por
  idea, del mismo estilo en todo el curso; describe la escena concreta del caso (quién, dónde, qué pasa), sin texto
  dentro de la imagen. La demo y el tip de calle son SIEMPRE material real (foto o clip de la persona, o grabación de
  pantalla): una ilustración nunca se presenta como foto real, y lo técnico exacto (una herramienta, un defecto, un
  resultado) va con foto real. Las fotos que la persona adjunta en el chat quedan guardadas con su enlace: úsalas.
  Antes de armar la clase, dile qué escenas son ilustración y qué material real falta.
- «voz» es lo que dice el narrador en esa escena, en español de Colombia, de tú, frases cortas. Cada «cuando» es una
  frase EXACTA que dice la voz de esa escena: en ese momento aparece el elemento en la pizarra.
- Videos explicativos de módulos de INNOVA o de Soy Fungi (el título del proyecto lleva la marca): la voz del
  «cierre» termina SIEMPRE, al final y después del adelanto de la siguiente clase, con «Y recuerda que si no entiendes
  algún paso, puedes preguntarle a Fungía. No olvides recargar tus tokens.» (en Soy Fungi) o «…preguntarle a INNOVA IA.
  No olvides recargar tus tokens.» (en INNOVA). El texto del cierre en pantalla lo dice corto.
Escenas:${Object.entries(ESCENAS)
  .map(([k, v]) => `${k} (${v})`)
  .join("; ")}. Íconos por grupo (${Object.entries(ICONOS_GRUPOS)
  .map(([g, l]) => `${g}: ${l.join(", ")}`)
  .join(" | ")}). En cursos de hongos y de Soy Fungi usa los de fungi y soy-fungi (los de soy-fungi solo ahí); los de agro son del agro tradicional y de Meta y campañas.`;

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
    const etapa = texto(e.etapa, 20).toLowerCase();
    if (tipo === "foto") {
      // Una foto es real salvo que se diga lo contrario; las de crear_imagen las marca guardarGuion como «ia».
      e.origen = e.origen === "ia" ? "ia" : "real";
      if (e.rotulo === undefined) e.rotulo = etapa === "calle" || !etapa ? "Tip de calle" : "";
      if (e.origen === "ia" && !texto(e.credito, 80)) e.credito = "Ilustración hecha con IA";
      if (e.puntos !== undefined) e.puntos = Array.isArray(e.puntos) ? e.puntos.slice(0, 3).map((x) => ({ texto: texto((x as { texto?: unknown })?.texto, 90), cuando: texto((x as { cuando?: unknown })?.cuando, 120) })).filter((x) => x.texto) : [];
    }
    return { ...e, id, tipo, voz, ...(etapa ? { etapa } : {}) } as Escena;
  });
  const avisos: string[] = [];
  const tipos = escenas.map((e) => e.tipo);
  if (tipos[0] !== "portada") avisos.push("La clase debe empezar con la portada.");
  if (tipos.at(-1) !== "cierre") avisos.push("La clase debe terminar con el cierre «Tu turno».");
  // La bienvenida (la que muestra el pensum) no lleva etapas; las demás clases, las 6 en orden.
  if (!tipos.includes("pensum")) avisos.push(...revisarEtapas(escenas));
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
      case "foto":
        if (!/^https:\/\//.test(String(e.archivo ?? ""))) falta("sin un enlace https a la foto real sale como tarjeta con el pie");
        if (!lleno(e.pie)) falta("falta el pie de foto (qué se ve)");
        if (e.origen === "ia" && (e.etapa === "demo" || e.etapa === "calle")) falta(`en la etapa «${e.etapa}» va material real (foto o clip de la persona), no una ilustración con IA`);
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
  // Frases vacías que no le enseñan nada a nadie (el filtro con IA revisa el resto).
  for (const e of escenas) {
    const vacia = FRASES_VACIAS.find((r) => r.test(e.voz));
    if (vacia) avisos.push(`Escena «${e.id}»: «${vacia.exec(e.voz)![0]}» es relleno; ve directo al punto.`);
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

/** Relleno típico de cursos: si aparece, la frase sobra. */
const FRASES_VACIAS = [
  /en el mundo (de hoy|actual)/i,
  /hoy en día/i,
  /(la )?ia (está|esta) revolucionando[^.]*/i,
  /es (muy|súper|super|realmente) importante/i,
  /como todos sabemos/i,
  /sin más preámbulos?/i,
  /en este (video|vídeo) (vamos|voy) a (ver|hablar)/i,
  /no te lo (puedes )?pierdas/i,
  /dale like/i,
  /cabe (resaltar|destacar|mencionar)/i,
  /es importante (destacar|resaltar|mencionar)/i,
  /el día de hoy/i,
  /el cielo es el límite/i,
  /(básicamente|literalmente),/i,
];

/** Avisos de las 6 etapas: que estén todas, en orden, con escenas de su tipo, y un gancho corto y sin saludos. */
function revisarEtapas(escenas: Escena[]): string[] {
  const avisos: string[] = [];
  const orden = escenas.map((e) => {
    const et = ETAPA.get(String(e.etapa ?? ""));
    if (!et) {
      avisos.push(`Escena «${e.id}»: falta la etapa (${ETAPAS.map((x) => x.id).join(", ")}).`);
      return -1;
    }
    if (!(et.tipos as readonly string[]).includes(e.tipo)) avisos.push(`Escena «${e.id}»: en la etapa «${et.id}» va ${et.tipos.join(" o ")}, no ${e.tipo}.`);
    return ETAPAS.indexOf(et);
  });
  const conocidas = orden.filter((i) => i >= 0);
  if (conocidas.some((i, k) => k > 0 && i < conocidas[k - 1])) avisos.push(`Las etapas van en este orden: ${ETAPAS.map((x) => x.id).join(" → ")}.`);
  for (const [i, et] of ETAPAS.entries()) if (!orden.includes(i)) avisos.push(`Falta la etapa ${i + 1} «${et.nombre}» (${et.tipos.join(" o ")}).`);
  const gancho = escenas.filter((e) => e.etapa === "gancho");
  const largo = gancho.reduce((n, e) => n + e.voz.length, 0);
  if (largo > GANCHO_MAX_CARACTERES) avisos.push(`El gancho dura unos ${Math.round(largo / 15)} s: déjalo en 30 s o menos, al grano.`);
  if (gancho[0] && /^\s*(hola|bienvenid|buenas|qué tal)/i.test(gancho[0].voz)) avisos.push("El gancho arranca con un saludo: empieza directo con lo que vas a lograr hoy.");
  return avisos;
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
  const { resumenAprendizaje } = await import("./practica.ts");
  const medicion = await resumenAprendizaje(db, (x.cursoId as string) ?? null);
  const { esProyectoInnova, publicadasDe } = await import("./innova.ts");
  const innova = esProyectoInnova(texto(x.titulo)) ? await publicadasDe(db, id) : null;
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
        return { id: c.id, modulo: m.titulo, titulo: c.titulo, estado: (d?.estado as string) ?? "sin guion", escenas: Array.isArray(d?.escenas) ? d.escenas.length : 0, avisos: (d?.avisos as string[]) ?? [], video: (d?.video as string) ?? null, filtro: filtroDe(d), practica: practicaDe(d, medicion.get(c.id)), ...(innova ? { enInnova: innova[c.id] ?? null } : {}), ...(d?.detalle ? { detalle: String(d.detalle) } : {}) };
      }),
    ),
  };
}

// ─────────────────────────────── Notas de voz ───────────────────────────────

const notas = (db: Firestore, p: string) => ref(db, p).collection("notas");

/** Guarda la transcripción de una nota de voz en el proyecto (la fuente de los guiones). */
export async function guardarNota(db: Firestore, proyecto: string, nombre: unknown, textoNota: string, segundos: number) {
  if (!(await ref(db, proyecto).get()).exists) throw new ErrorAcademia("Ese proyecto no existe.", null, 404);
  const r = notas(db, proyecto).doc();
  await r.set({ nombre: texto(nombre, 100) || "Nota de voz", texto: textoNota.slice(0, 60_000), segundos, creadoMs: Date.now() });
  return { id: r.id, segundos, caracteres: textoNota.length };
}

export async function listarNotas(db: Firestore, proyecto: string) {
  const s = await notas(db, proyecto).orderBy("creadoMs", "desc").limit(20).get();
  return s.docs.map((d) => {
    const x = d.data();
    return { id: d.id, nombre: String(x.nombre), segundos: Number(x.segundos) || 0, inicio: String(x.texto).slice(0, 140), creadoMs: Number(x.creadoMs) || 0 };
  });
}

export async function verNota(db: Firestore, proyecto: string, id: unknown) {
  const i = texto(id, 40);
  const s = i ? await notas(db, proyecto).doc(i).get() : null;
  if (!s?.exists) throw new ErrorAcademia("Esa nota de voz no existe en este proyecto.", null, 404);
  const x = s.data()!;
  return { id: s.id, nombre: x.nombre, segundos: x.segundos, texto: x.texto };
}

/** Baja una nota de voz desde un enlace https (Drive, WhatsApp Web, etc.), la transcribe y la guarda. */
async function notaDesdeEnlace(db: Firestore, proyecto: string, url: unknown, nombre: unknown) {
  const u = texto(url, 2000);
  if (!/^https:\/\//.test(u)) throw new ErrorAcademia("La nota de voz va con un enlace https público.");
  const r = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!r?.ok) throw new ErrorAcademia(`No pude bajar la nota de voz${r ? ` (${r.status})` : ""}. Revisa que el enlace sea público.`);
  if (Number(r.headers.get("content-length") || 0) > MAX_NOTA) throw new ErrorAcademia("La nota de voz pesa más de 12 MB: pártela en notas más cortas.");
  const audio = Buffer.from(await r.arrayBuffer());
  // Por el nombre del archivo cuando el servidor no dice bien el tipo (pasa con Drive y con las notas .opus).
  const porNombre: Record<string, string> = { m4a: "audio/mp4", mp3: "audio/mpeg", ogg: "audio/ogg", opus: "audio/ogg", webm: "audio/webm", wav: "audio/wav" };
  const ext = /\.(\w{3,4})(?:\?|$)/.exec(u)?.[1]?.toLowerCase() ?? "";
  const tipo = (r.headers.get("content-type") || "").startsWith("audio/") ? r.headers.get("content-type")! : porNombre[ext] || "audio/mp4";
  const t = await transcribir(audio, tipo);
  const n = await guardarNota(db, proyecto, nombre || u.split("/").pop()?.split("?")[0], t.texto, t.segundos);
  return { ...n, texto: t.texto };
}

/** El resultado del filtro anti-relleno de una clase, y si sigue valiendo para el guion actual. */
function filtroDe(d: Record<string, unknown> | undefined) {
  const r = d?.revision as { nota?: number; pasa?: boolean; huella?: string } | undefined;
  if (!r || !Array.isArray(d?.escenas)) return null;
  return { nota: Number(r.nota) || 0, pasa: Boolean(r.pasa), vigente: r.huella === huellaGuion(d.escenas) };
}
/** Las preguntas de práctica de una clase (si siguen valiendo para el guion actual) y cuánto se aciertan. */
function practicaDe(d: Record<string, unknown> | undefined, m: { aciertoPrimera: number | null; respuestas: number; rehacer: boolean } | undefined) {
  const q = d?.preguntas as { lista?: unknown[]; huella?: string } | undefined;
  if (!q || !Array.isArray(q.lista) || !Array.isArray(d?.escenas)) return null;
  return { preguntas: q.lista.length, vigentes: q.huella === huellaGuion(d.escenas), acierto: m?.aciertoPrimera ?? null, respuestas: m?.respuestas ?? 0, rehacer: m?.rehacer ?? false };
}
/** Huella del guion: la revisión del filtro vale solo para esta versión exacta. */
export const huellaGuion = (escenas: unknown) => createHash("sha256").update(JSON.stringify(escenas)).digest("hex").slice(0, 20);

async function tocar(db: Firestore, id: string, datos: Record<string, unknown> = {}) {
  const r = ref(db, id);
  if (!(await r.get()).exists) throw new ErrorAcademia("Ese proyecto no existe.", null, 404);
  await r.set({ ...datos, actualizadoMs: Date.now() }, { merge: true });
}

/** Las imágenes nuestras dicen su origen de verdad (una ilustración de crear_imagen no puede pasar por foto real). */
async function marcarOrigen(db: Firestore, escenas: unknown) {
  if (!Array.isArray(escenas)) return escenas;
  const { origenDe } = await import("./medios.ts");
  return Promise.all(
    escenas.map(async (x) => {
      const e = (x ?? {}) as Record<string, unknown>;
      if (e.tipo !== "foto" || typeof e.archivo !== "string") return x;
      const origen = await origenDe(db, e.archivo.trim());
      return origen ? { ...e, origen } : x;
    }),
  );
}

/** Asistente de cada plataforma, para los videos explicativos de sus módulos (el título del proyecto lleva la marca). */
export const ASISTENTES = [
  { marca: /soy\s*fungi/i, nombre: "Fungía" },
  { marca: /\binnova(?:loft)?\b/i, nombre: "INNOVA IA" },
] as const;

/** Frase con la que termina SIEMPRE la voz del cierre en los videos de módulos de INNOVA y Soy Fungi; null en los demás cursos. */
export function fraseCierre(tituloProyecto: string): string | null {
  const a = ASISTENTES.find((x) => x.marca.test(tituloProyecto));
  return a ? `Y recuerda que si no entiendes algún paso, puedes preguntarle a ${a.nombre}. No olvides recargar tus tokens.` : null;
}

const plano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Avisa si el cierre de un video de módulo no termina con la frase de la plataforma. */
export function revisarCierre(tituloProyecto: string, escenas: { tipo: string; voz: string }[]): string[] {
  const frase = fraseCierre(tituloProyecto);
  if (!frase) return [];
  const cierre = escenas.find((e) => e.tipo === "cierre");
  if (!cierre) return [];
  return plano(String(cierre.voz)).endsWith(plano(frase)) ? [] : [`El cierre debe terminar con: «${frase}»`];
}

export async function guardarGuion(db: Firestore, proyecto: string, claseId: unknown, escenas: unknown) {
  const p = await verProyecto(db, proyecto);
  const id = texto(claseId, 40).toLowerCase();
  const clase = p.clases.find((c) => c.id === id);
  if (!clase) throw new ErrorAcademia(`La clase «${id}» no está en el pensum. Guarda primero el pensum con esa clase.`);
  if (clase.estado === "en_fabrica") throw new ErrorAcademia("Esa clase se está armando en la fábrica: espera a que termine.");
  const g = limpiarGuion(await marcarOrigen(db, escenas));
  g.avisos.push(...revisarCierre(p.titulo, g.escenas as { tipo: string; voz: string }[]));
  await ref(db, proyecto).collection("clases").doc(id).set({ escenas: g.escenas, avisos: g.avisos, caracteres: g.caracteres, estado: "guion", actualizadoMs: Date.now() }, { merge: true });
  await tocar(db, proyecto);
  return { clase: id, escenas: g.escenas.length, avisos: g.avisos, minutos: Number((g.caracteres / 15 / 60).toFixed(1)), costoVoz: costoVoz(p.voz, g.caracteres) };
}

export async function leerGuion(db: Firestore, proyecto: string, claseId: unknown) {
  const id = texto(claseId, 40).toLowerCase();
  const s = await ref(db, proyecto).collection("clases").doc(id).get();
  if (!s.exists) throw new ErrorAcademia(`La clase «${id}» todavía no tiene guion.`, null, 404);
  const d = s.data()!;
  return { clase: id, estado: d.estado, escenas: d.escenas, avisos: d.avisos ?? [], video: d.video ?? null, detalle: d.detalle ?? null, enviadoMs: Number(d.enviadoMs) || 0, filtro: filtroDe(d), revision: d.revision ?? null };
}

/** El curso de la academia (en borrador) con el temario del pensum; los videos se ponen cuando la fábrica los arma. */
export async function cursoDesdePensum(db: Firestore, proyecto: string, precio: unknown, resumen: unknown, grupo?: unknown) {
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
    grupo: texto(grupo, 60) || "Inteligencia artificial",
    precio: Math.max(0, Math.round((Number(precio) || 0) / 1000) * 1000),
    portada: null,
    aliado: null,
    modulos: p.pensum.modulos.map((m) => ({ nombre: m.titulo })),
    lecciones: p.pensum.modulos.flatMap((m, i) => m.clases.map((c, k) => ({ id: c.id, modulo: m.titulo, titulo: c.titulo, minutos: c.minutos, gratis: i === 0 && k === 0, ...(video.get(c.id) ? { video: video.get(c.id) } : {}) }))),
  };
  const r = await guardarCurso(db, p.cursoId, curso);
  // Las preguntas de práctica viajan con el curso (con la respuesta: el documento es privado).
  const preguntas = Object.fromEntries(clases.docs.filter((d) => Array.isArray(d.data().preguntas?.lista)).map((d) => [d.id, d.data().preguntas.lista]));
  if (Object.keys(preguntas).length) await db.collection("cursos").doc(r.id).collection("privado").doc("preguntas").set({ preguntas }, { merge: true });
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
  { name: "renombrar_proyecto", description: "Cambia el título del proyecto; su curso toma ese nombre la próxima vez que se guarde con crear_curso_borrador.", parameters: obj({ ...PROYECTO, titulo: { type: "string" } }, ["titulo"]) },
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
  { name: "ver_nota", description: "El texto completo de una nota de voz del proyecto (la fuente real de un guion). ver_proyecto lista las notas.", parameters: obj({ ...PROYECTO, id: { type: "string" } }, ["id"]) },
  { name: "transcribir_nota", description: "Baja una nota de voz desde un enlace https público (m4a, mp3, ogg/opus, webm o wav; hasta 12 MB), la transcribe y la guarda en el proyecto. Cuesta ≈ US$0,006 por minuto de audio.", parameters: obj({ ...PROYECTO, url: { type: "string" }, nombre: { type: "string" } }, ["url"]) },
  {
    name: "guardar_guion",
    description: "Guarda (o reemplaza) el guion de una clase con el molde de escenas. Devuelve avisos si algo no cumple el molde: corrígelos y vuelve a guardar.",
    parameters: obj({ ...PROYECTO, clase: { type: "string" }, escenas: { type: "array", items: { type: "object", description: "{ id, etapa (gancho|costo|mapa|demo|calle|accion; la bienvenida no lleva), tipo, voz, ...campos del tipo }" } } }, ["clase", "escenas"]),
  },
  {
    name: "crear_imagen",
    description: "Crea con IA una ilustración detallada (16:9, estilo de la casa, sin texto dentro) para una escena «foto» de explicación (gancho, costo o mapa), y devuelve su enlace para «archivo». Describe la escena concreta: quién, dónde, qué pasa, qué objeto se ve. Nunca para la demo ni el tip de calle (eso es material real). Cuesta ≈ US$0,04–0,07 por imagen.",
    parameters: obj({ ...PROYECTO, descripcion: { type: "string" }, nombre: { type: "string", description: "Nombre corto, p. ej. «1-1 gancho»." } }, ["descripcion"]),
  },
  {
    name: "crear_preguntas",
    description: "Saca 3 preguntas de práctica de aplicación (un caso y qué hacer, 4 opciones y la explicación) del guion de una clase. El estudiante las responde al terminar la clase y le vuelven en repaso a los 2, 7, 21 y 60 días; sus respuestas miden qué tanto se aprende la clase. Córrelo después de aprobar_guion (y otra vez si el guion cambia). Cuesta unos centavos de OpenAI.",
    parameters: obj({ ...PROYECTO, clase: { type: "string" } }, ["clase"]),
  },
  {
    name: "aprendizaje",
    description: "Qué tanto aprenden los estudiantes cada clase del curso de este proyecto: % de acierto a la primera y en el repaso. Las clases con menos de 60 % (con 10+ respuestas) salen para rehacer.",
    parameters: obj(PROYECTO),
  },
  {
    name: "revisar_guion",
    description: "Filtro anti-relleno: una IA califica el guion (densidad, prueba real, tarea accionable, claridad y veracidad, sobre 100) comparándolo con las notas de voz, y devuelve las frases exactas que hay que cortar o cambiar. Pasa con 75 o más, sin promesas de ganancias ni datos sin fuente. Córrelo después de cada guardar_guion y corrige hasta que pase. Cuesta unos centavos de OpenAI.",
    parameters: obj({ ...PROYECTO, clase: { type: "string" } }, ["clase"]),
  },
  { name: "aprobar_guion", description: "Marca el guion de una clase como aprobado para armar el video. Solo si pasó el filtro anti-relleno con esta misma versión (o con «forzar» y el motivo, si la persona lo pide). Lo confirma la persona en pantalla.", parameters: obj({ ...PROYECTO, clase: { type: "string" }, forzar: { type: "boolean" }, motivo: { type: "string" } }, ["clase"]), confirmar: true },
  { name: "elegir_voz", description: "La voz del narrador de todo el curso. La primera opción es LucidVoice (id = apiVoiceId, lucidbot-…); ElevenLabs (id = voice_id) es el respaldo. Con «para_todos» queda como la voz de todos los proyectos que no tengan una propia.", parameters: obj({ ...PROYECTO, proveedor: { type: "string", enum: [...PROVEEDORES_VOZ] }, id: { type: "string" }, nombre: { type: "string" }, para_todos: { type: "boolean" } }, ["proveedor", "id", "nombre"]) },
  { name: "crear_curso_borrador", description: "Crea o actualiza en la academia el curso de este proyecto, en borrador, con el temario del pensum. Nunca lo publica.", parameters: obj({ ...PROYECTO, precio: { type: "integer", description: "Precio en pesos colombianos (se redondea a miles; 0 = gratis)." }, resumen: { type: "string" }, grupo: { type: "string", description: "Categoría del curso en la academia (por defecto «Inteligencia artificial»; «Plataformas» para los cursos de cómo usar Soy Fungi, INNOVA o Agrovida)." } }) },
  { name: "armar_clase", description: "Manda a la fábrica de video una clase con el guion aprobado: voz, pizarra, clips y subida a Bunny. Gasta créditos: la persona lo confirma en pantalla.", parameters: obj({ ...PROYECTO, clase: { type: "string" } }, ["clase"]), confirmar: true },
  {
    name: "publicar_en_innova",
    description: "Publica una clase de un proyecto de INNOVA en la Academia de innovaloft.com (pestaña Tutoriales), donde la ven todos los usuarios. Sin «video» usa el que armó la fábrica. Repetirla actualiza la clase.",
    parameters: obj({ ...PROYECTO, clase: { type: "string" }, modulo: { type: "string", enum: ["bienvenida", "comprador", "constructor", "proveedor", "agente", "trabaja", "arquitecto", "campanas", "ventas", "pagina", "whatsapp", "cartera"], description: "Módulo de INNOVA donde sale. Obligatorio la primera vez." }, video: { type: "string", description: "Video de Bunny: bunny:<guid> o su enlace. Solo si la fábrica no lo armó." }, vertical: { type: "boolean", description: "true si el video es 9:16." }, titulo: { type: "string" }, objetivo: { type: "string", description: "Qué aprende la persona, en una frase." } }, ["clase"]),
    confirmar: true,
  },
  { name: "quitar_de_innova", description: "Quita de la Academia de INNOVA una clase publicada desde Nodus. No borra el video.", parameters: obj({ ...PROYECTO, clase: { type: "string" } }, ["clase"]), confirmar: true },
];

/** Lo que verá la persona antes de confirmar (qué se hará y cuánto cuesta). */
export async function presupuesto(db: Firestore, nombre: string, a: Record<string, unknown>, proyecto: string): Promise<{ resumen: string; costo: string }> {
  const p = texto(a.proyecto, 60) || proyecto;
  if (nombre === "quitar_de_innova") return { resumen: `Quitar la clase ${texto(a.clase, 40)} de la Academia de INNOVA.`, costo: "Gratis" };
  if (nombre === "publicar_en_innova") {
    const { prepararInnova, MODULOS_INNOVA } = await import("./innova.ts");
    const { datos, aviso } = await prepararInnova(db, p, a);
    return { resumen: `Publicar «${datos.titulo}» en la Academia de INNOVA (módulo ${MODULOS_INNOVA[datos.modulo]}, video ${datos.vertical ? "vertical" : "horizontal"}). La verán todos los usuarios.${aviso ? ` ${aviso}` : ""}`, costo: "Gratis" };
  }
  const g = await leerGuion(db, p, a.clase);
  const caracteres = (g.escenas as Escena[]).reduce((n, e) => n + String(e.voz).length, 0);
  if (nombre === "aprobar_guion") {
    const f = g.filtro;
    const filtro = a.forzar === true ? `SIN pasar el filtro anti-relleno (motivo: ${texto(a.motivo, 300) || "sin motivo"})` : f ? `filtro anti-relleno ${f.nota}/100${f.pasa ? " ✓" : " ✗"}${f.vigente ? "" : ", revisión vieja"}` : "sin revisar por el filtro";
    return { resumen: `Aprobar el guion de la clase ${g.clase} (${(g.escenas as unknown[]).length} escenas, ${filtro}${g.avisos.length ? `, ${g.avisos.length} avisos sin resolver` : ""}).`, costo: "Gratis" };
  }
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
      return { ...(await verProyecto(db, p)), notas: await listarNotas(db, p), molde: MOLDE };
    case "crear_proyecto":
      return crearProyecto(db, a.titulo, a.contexto);
    case "renombrar_proyecto": {
      const titulo = texto(a.titulo, 120);
      if (!titulo) throw new ErrorAcademia("El proyecto necesita un título.");
      await tocar(db, p, { titulo });
      return { ok: true, titulo };
    }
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
    case "ver_nota":
      return verNota(db, p, a.id);
    case "transcribir_nota":
      return notaDesdeEnlace(db, p, a.url, a.nombre);
    case "guardar_guion":
      return guardarGuion(db, p, a.clase, a.escenas);
    case "crear_imagen": {
      if (!(await ref(db, p).get()).exists) throw new ErrorAcademia("Ese proyecto no existe.", null, 404);
      const { crearImagen } = await import("./medios.ts");
      const r = await crearImagen(db, p, a.descripcion, a.nombre);
      return { ...r, uso: "Ponla en una escena foto: archivo = url (queda con origen «ia»)." };
    }
    case "crear_preguntas": {
      const { crearPreguntas } = await import("./practica.ts");
      return crearPreguntas(db, p, a.clase);
    }
    case "aprendizaje": {
      const { cursoId } = await verProyecto(db, p);
      if (!cursoId) throw new ErrorAcademia("Este proyecto todavía no tiene curso en la academia (crear_curso_borrador).");
      const { aprendizaje } = await import("./practica.ts");
      return aprendizaje(db, cursoId);
    }
    case "revisar_guion": {
      const { revisarGuion } = await import("./critico.ts");
      return revisarGuion(db, p, a.clase);
    }
    case "aprobar_guion": {
      const g = await leerGuion(db, p, a.clase);
      const motivo = texto(a.motivo, 300);
      if (a.forzar === true && motivo.length < 10) throw new ErrorAcademia("Para aprobarlo sin pasar el filtro, escribe el motivo (una frase de al menos 10 letras).");
      const forzado = a.forzar === true;
      if (!forzado) {
        if (!g.filtro) throw new ErrorAcademia("Primero pasa el guion por el filtro anti-relleno (revisar_guion).");
        if (!g.filtro.vigente) throw new ErrorAcademia("El guion cambió después de la última revisión: pásalo otra vez por el filtro (revisar_guion).");
        if (!g.filtro.pasa) throw new ErrorAcademia(`El guion no pasó el filtro anti-relleno (${g.filtro.nota}/100): corrige los cortes que marcó y revísalo de nuevo. Si la persona quiere aprobarlo así, usa «forzar» con el motivo.`);
      }
      await ref(db, p).collection("clases").doc(g.clase).set({ estado: "aprobado", aprobadoMs: Date.now(), ...(forzado ? { forzado: motivo } : {}) }, { merge: true });
      return { ok: true, clase: g.clase, estado: "aprobado", ...(forzado ? { forzado: motivo } : { filtro: g.filtro!.nota }) };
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
      return cursoDesdePensum(db, p, a.precio, a.resumen, a.grupo);
    case "publicar_en_innova":
      return (await import("./innova.ts")).publicarEnInnova(db, p, a);
    case "quitar_de_innova":
      return (await import("./innova.ts")).quitarDeInnova(db, p, a.clase);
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

// Conector de Claude (MCP por HTTP, sin sesión) para revisar y probar la academia en vivo: el estado de la base, de
// Bunny y de InnovaPay, los cursos, los videos y los pagos. Entra con una llave que crea el súper admin en su panel
// (pestaña «Claude»). Nada aquí publica un curso por su cuenta: publicar es una herramienta aparte que Claude usa solo
// después de confirmarlo con la persona. Cada llamada queda anotada en `auditoria_claude`.
import type { Firestore } from "firebase-admin/firestore";
import { borrarCurso, cambiarEstado, cursosAdmin, guardarCurso, resumenAdmin, revisarCobro, revisarPublicacion } from "./academia.ts";
import { borrarVideoBunny, bunny, llavesBunny, prepararSubida, reproductorBunny, traerVideoBunny, videosBunny, type EstadoVideo, type PlataformaVideo } from "./bunny.ts";
import { SITIO } from "./http.ts";
import { innovapay, type Pasarela } from "./innovapay.ts";
import type { LlaveVista } from "./llaves.ts";
import { ErrorAcademia, videoBunny } from "./reglas.ts";
import { revisarConexiones } from "./conexiones.ts";
import { vocesLucid, vozLucid } from "./fabrica.ts";
import { GENERAL, HERRAMIENTAS_ESTUDIO, usarEstudio } from "./estudio.ts";
import { fabricaGitHub } from "./fabrica.ts";

export const VERSION_MCP = "2025-06-18";

/** Lo que el conector usa de afuera (en las pruebas se cambia por versiones falsas). */
export type Servicios = {
  videos: PlataformaVideo;
  pasarela: Pasarela;
  bunny: {
    llaves: typeof llavesBunny;
    listar: typeof videosBunny;
    traer: typeof traerVideoBunny;
    preparar: typeof prepararSubida;
    borrar: typeof borrarVideoBunny;
    reproductor: typeof reproductorBunny;
  };
};
export const SERVICIOS: Servicios = { videos: bunny, pasarela: innovapay, bunny: { llaves: llavesBunny, listar: videosBunny, traer: traerVideoBunny, preparar: prepararSubida, borrar: borrarVideoBunny, reproductor: reproductorBunny } };

type Esquema = { type: "object"; properties: Record<string, unknown>; required?: string[]; additionalProperties?: boolean };
type Herramienta = { name: string; title: string; description: string; inputSchema: Esquema; annotations: { readOnlyHint: boolean; destructiveHint?: boolean; idempotentHint?: boolean } };

const obj = (properties: Record<string, unknown> = {}, required: string[] = []): Esquema => ({ type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false });
const lectura = { readOnlyHint: true };
const cambia = { readOnlyHint: false, destructiveHint: false };
const borra = { readOnlyHint: false, destructiveHint: true };
const CURSO_ESQUEMA = {
  type: "object",
  description: "El curso como lo guarda el editor del súper admin. Los módulos solo ordenan los videos: el curso se vende completo a un solo precio.",
  properties: {
    titulo: { type: "string" },
    resumen: { type: "string" },
    grupo: { type: "string", description: "Ruta o categoría del catálogo." },
    precio: { type: "integer", description: "Precio del curso completo en pesos colombianos, en miles (0 = gratis)." },
    portada: { type: ["string", "null"], description: "Enlace https de la portada." },
    aliado: { type: ["object", "null"], properties: { nombre: { type: "string" }, parte: { type: "integer", description: "Porcentaje de cada venta para el aliado." } } },
    modulos: { type: "array", items: { type: "object", properties: { nombre: { type: "string" } }, required: ["nombre"] } },
    lecciones: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string", description: "Identificador único dentro del curso (letras, números, - y _)." },
          modulo: { type: "string", description: "Nombre exacto del módulo." },
          titulo: { type: "string" },
          minutos: { type: "integer" },
          gratis: { type: "boolean", description: "Se puede ver sin comprar el curso." },
          video: { type: "string", description: "«bunny:<guid>» o un enlace de YouTube o Vimeo." },
        },
        required: ["id", "modulo", "titulo"],
      },
    },
  },
  required: ["titulo", "precio", "modulos", "lecciones"],
};

const LECTURA_ESTUDIO = ["proyectos", "ver_proyecto", "ver_guion", "ver_nota", "aprendizaje"];

export const HERRAMIENTAS: Herramienta[] = [
  { name: "estado", title: "Estado de la academia", description: "Revisión en vivo: base de datos, Bunny (llaves, si la llave sirve y cuántos videos hay), InnovaPay (si están la llave y el secreto del aviso) y conteo de cursos. Empieza por aquí.", inputSchema: obj(), annotations: lectura },
  { name: "resumen", title: "Números del súper admin", description: "Wallets, recargas, ventas, matrículas y últimos cobros (correos enmascarados).", inputSchema: obj(), annotations: lectura },
  { name: "cursos", title: "Cursos", description: "Todos los cursos (publicados y borradores) con su precio, módulos, videos, de dónde es cada video y lo que les falta para publicarse.", inputSchema: obj(), annotations: lectura },
  { name: "curso", title: "Un curso", description: "Detalle de un curso: temario, video de cada clase con su estado en Bunny y si ya se puede publicar (sin publicarlo).", inputSchema: obj({ id: { type: "string" } }, ["id"]), annotations: lectura },
  { name: "guardar_curso", title: "Crear o actualizar un curso", description: "Crea un curso nuevo (sin id) o actualiza uno (con id). Un curso nuevo queda en borrador; esta herramienta nunca publica.", inputSchema: obj({ id: { type: "string", description: "Vacío para crear uno nuevo." }, curso: CURSO_ESQUEMA }, ["curso"]), annotations: cambia },
  { name: "cambiar_estado", title: "Publicar o pasar a borrador", description: "Publica un curso (sale en el catálogo público y se puede comprar) o lo devuelve a borrador. Publicar se hace SOLO después de confirmarlo con la persona.", inputSchema: obj({ id: { type: "string" }, estado: { type: "string", enum: ["publicado", "borrador"] } }, ["id", "estado"]), annotations: cambia },
  { name: "borrar_curso", title: "Borrar un curso de prueba", description: "Borra un curso en borrador que nadie ha comprado. Un curso publicado o con estudiantes no se puede borrar.", inputSchema: obj({ id: { type: "string" } }, ["id"]), annotations: borra },
  { name: "bunny_videos", title: "Videos en Bunny", description: "Los videos de la biblioteca de Bunny, del más nuevo al más viejo, con su estado, duración, tamaño y si algún curso los usa.", inputSchema: obj({ pagina: { type: "integer", minimum: 1 }, por_pagina: { type: "integer", minimum: 1, maximum: 100 } }), annotations: lectura },
  { name: "bunny_traer_video", title: "Traer un video a Bunny desde un enlace", description: "Bunny descarga el video desde un enlace https público y lo procesa. Devuelve «bunny:<guid>» para ponerlo en una clase. Tarda unos minutos en quedar listo (míralo con bunny_videos).", inputSchema: obj({ url: { type: "string" }, titulo: { type: "string" } }, ["url", "titulo"]), annotations: cambia },
  { name: "bunny_preparar_subida", title: "Firmar una subida a Bunny", description: "Crea un video vacío en Bunny y devuelve la firma para subir el archivo por TUS (vence en 6 horas), igual que el botón «Subir video» del panel.", inputSchema: obj({ titulo: { type: "string" } }, ["titulo"]), annotations: cambia },
  { name: "bunny_borrar_video", title: "Borrar un video de Bunny", description: "Borra un video de la biblioteca. Solo si ningún curso lo usa.", inputSchema: obj({ guid: { type: "string" } }, ["guid"]), annotations: borra },
  { name: "reproductor", title: "Enlace del reproductor", description: "El enlace firmado del reproductor de Bunny para un video (el mismo que recibe un estudiante con acceso), para comprobar que se ve.", inputSchema: obj({ guid: { type: "string" }, minutos: { type: "integer", minimum: 1, maximum: 240 } }, ["guid"]), annotations: lectura },
  { name: "pagos", title: "Recargas por PSE", description: "Las últimas recargas de wallet con su estado (correos enmascarados).", inputSchema: obj({ limite: { type: "integer", minimum: 1, maximum: 100 } }), annotations: lectura },
  { name: "conexiones", title: "Conexiones de la fábrica de cursos", description: "Estado de OpenAI, ElevenLabs, LucidVoice, Magnific, APIMart, Bunny y la fábrica de video (GitHub Actions), y el consumo de IA del mes. Nunca muestra llaves.", inputSchema: obj(), annotations: lectura },
  { name: "voces_lucid", title: "Voces de LucidVoice", description: "Las voces de tu cuenta de LucidVoice (propias, clonadas e importadas) con su id y su muestra.", inputSchema: obj({ buscar: { type: "string" } }), annotations: lectura },
  { name: "probar_voz_lucid", title: "Probar una voz de LucidVoice", description: "Hace un audio corto de prueba (hasta 400 caracteres) con una voz de LucidVoice y devuelve el enlace del mp3. Gasta 1 crédito de LucidVoice por carácter (≈ US$0,03 por 400).", inputSchema: obj({ voz: { type: "string", description: "apiVoiceId (lucidbot-…)" }, texto: { type: "string" } }, ["voz", "texto"]), annotations: cambia },
  // Estudio de cursos: las mismas herramientas que usa Nodus IA en el panel.
  ...HERRAMIENTAS_ESTUDIO.map((h) => ({
    name: h.name,
    title: h.description.split(/[.:]/)[0].slice(0, 60),
    description: `[Estudio de cursos] ${h.description}${h.confirmar ? " Confírmalo con la persona antes de llamarla." : ""}${h.parameters.properties.proyecto ? " Sin «proyecto» se usa el proyecto «general»." : ""}`,
    inputSchema: h.parameters,
    // Solo estas leen; cualquier herramienta nueva del estudio queda como escritura hasta que se marque aquí.
    annotations: LECTURA_ESTUDIO.includes(h.name) ? lectura : cambia,
  })),
  { name: "negocio", title: "Negocio en cifras", description: "Solo cifras, sin datos personales: ventas (número, total, parte de aliados y por curso), recargas por PSE (pagadas, total y en proceso), saldo en wallets, estudiantes (número) y matrículas.", inputSchema: obj(), annotations: lectura },
  { name: "revisar_cobro", title: "Revisar una recarga con InnovaPay", description: "Le pregunta a InnovaPay por una recarga y, si el banco ya la aprobó, acredita el saldo (lo mismo que hace el aviso de InnovaPay).", inputSchema: obj({ referencia: { type: "string", description: "nd-… de la recarga." } }, ["referencia"]), annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true } },
];

/**
 * La llave de Celeste (CLAUDE_CELESTE_KEY) puede usar TODA herramienta marcada como lectura (`readOnlyHint: true`),
 * incluidas las que se agreguen después: cada herramienta debe decir si lee o cambia algo. Lo que escribe, publica,
 * borra, cobra o gasta créditos (`readOnlyHint: false`) responde «No autorizado». Los correos salen enmascarados.
 */
export const esLectura = (nombre: string) => HERRAMIENTAS.find((h) => h.name === nombre)?.annotations.readOnlyHint === true;
export const herramientasDeLectura = () => HERRAMIENTAS.filter((h) => h.annotations.readOnlyHint === true).map((h) => h.name);
export const puedeUsar = (quien: LlaveVista, nombre: string) => !quien.soloLectura || esLectura(nombre);
export const NO_AUTORIZADO = "No autorizado: la llave de Celeste es de solo lectura y no puede usar esta herramienta.";

/** «ana.perez@gmail.com» → «an***@gmail.com». */
export function enmascarar(email: string): string {
  const [u, d] = email.split("@");
  if (!d) return email ? "***" : "";
  return `${u.slice(0, 2)}***@${d}`;
}

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const entero = (v: unknown, def: number, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(Number(v)) || def));
const tipoVideo = (v: string | undefined) => (!v ? "sin video" : videoBunny(v) ? "bunny" : /youtu/.test(v) ? "youtube" : /vimeo/.test(v) ? "vimeo" : "enlace");

async function guidsEnUso(db: Firestore): Promise<Map<string, string[]>> {
  const uso = new Map<string, string[]>();
  for (const c of await cursosAdmin(db))
    for (const l of c.lecciones) {
      const g = videoBunny(c.videos[l.id]);
      if (g) uso.set(g, [...(uso.get(g) ?? []), `${c.titulo} › ${l.titulo}`]);
    }
  return uso;
}

async function estado(db: Firestore, s: Servicios) {
  const inicio = Date.now();
  const baseDatos = await db
    .doc("config/wallet")
    .get()
    .then(() => ({ ok: true, ms: Date.now() - inicio }))
    .catch((e: Error) => ({ ok: false, error: e.message.slice(0, 200) }));
  const llaves = s.bunny.llaves();
  let bunnyVivo: Record<string, unknown> = { ...llaves, conectado: s.videos.conectado() };
  if (s.videos.conectado()) {
    bunnyVivo = await s.bunny
      .listar(1, 1)
      .then((r) => ({ ...bunnyVivo, llaveFunciona: true, videos: r.total }))
      .catch((e: Error) => ({ ...bunnyVivo, llaveFunciona: false, error: e.message }));
  }
  const cursos = baseDatos.ok ? await cursosAdmin(db) : [];
  return {
    sitio: SITIO,
    modoReal: process.env.NEXT_PUBLIC_ACADEMIA_REAL === "1",
    baseDatos,
    bunny: { ...bunnyVivo, protegeReproductor: llaves.llaveToken ? "el enlace del reproductor va firmado (activa «Token authentication» en Bunny para exigirlo)" : "sin BUNNY_TOKEN_KEY: el enlace del reproductor no vence" },
    innovapay: { llave: s.pasarela.lista(), secretoDelAviso: Boolean(process.env.INNOVAPAY_WEBHOOK_SECRET), avisoEn: `${SITIO}/api/webhooks/innovapay` },
    cursos: { total: cursos.length, publicados: cursos.filter((c) => c.estado === "publicado").length, borradores: cursos.filter((c) => c.estado === "borrador").length },
  };
}

async function curso(db: Firestore, id: string, s: Servicios) {
  const lista = (await cursosAdmin(db)).find((c) => c.id === id);
  if (!lista) throw new ErrorAcademia("Ese curso no existe.", null, 404);
  const guids = lista.lecciones.map((l) => videoBunny(lista.videos[l.id])).filter((g): g is string => Boolean(g));
  const estados: Record<string, EstadoVideo> = guids.length && s.videos.conectado() ? await s.videos.estados(guids).catch(() => ({})) : {};
  const publicar = await revisarPublicacion(db, id, s.videos)
    .then((r) => r.falta)
    .catch((e: Error) => [e.message]);
  return {
    id: lista.id,
    titulo: lista.titulo,
    estado: lista.estado,
    precio: lista.precio,
    grupo: lista.grupo,
    resumen: lista.resumen,
    portada: lista.portada,
    aliado: lista.aliado,
    modulos: lista.modulos.map((m) => m.nombre),
    lecciones: lista.lecciones.map((l) => {
      const v = lista.videos[l.id];
      const g = videoBunny(v);
      return { ...l, video: v ?? null, origen: tipoVideo(v), ...(g ? { bunny: estados[g] ?? null } : {}) };
    }),
    sePuedePublicar: publicar.length === 0,
    faltaParaPublicar: publicar,
  };
}

async function pagos(db: Firestore, limite: number) {
  const snap = await db.collection("cobros").orderBy("creadoMs", "desc").limit(limite).get();
  return snap.docs.map((d) => {
    const x = d.data();
    return { referencia: d.id, email: enmascarar(texto(x.email)), valor: Number(x.valor) || 0, estado: texto(x.estado), innovapay: texto(x.ip) || null, creado: new Date(Number(x.creadoMs) || 0).toISOString() };
  });
}

/** Ventas, pagos y estudiantes solo en números (para Celeste): nada de correos, nombres ni referencias de cobro. */
async function negocio(db: Firestore) {
  const [r, cursos, matriculas, ventas] = await Promise.all([resumenAdmin(db), cursosAdmin(db), db.collection("matriculas").select("uid").get(), db.collection("ventas").select("cursoId", "valor").get()]);
  const estudiantes = new Set(matriculas.docs.map((d) => texto(d.data().uid)).filter(Boolean));
  const porCurso = new Map<string, { ventas: number; total: number }>();
  for (const d of ventas.docs) {
    const id = texto(d.data().cursoId);
    const t = porCurso.get(id) ?? { ventas: 0, total: 0 };
    porCurso.set(id, { ventas: t.ventas + 1, total: t.total + (Number(d.data().valor) || 0) });
  }
  const titulo = new Map(cursos.map((c) => [c.id, c.titulo]));
  return {
    ventas: { ...r.ventas, porCurso: [...porCurso].map(([id, v]) => ({ curso: titulo.get(id) ?? id, ...v })).sort((a, b) => b.total - a.total) },
    recargas: r.recargas,
    saldoEnWallets: r.saldoEnWallets,
    cuentasConWallet: r.wallets,
    estudiantes: estudiantes.size,
    matriculas: r.matriculas,
    cursos: { total: cursos.length, publicados: cursos.filter((c) => c.estado === "publicado").length, borradores: cursos.filter((c) => c.estado === "borrador").length },
  };
}

/** Ejecuta una herramienta. Lanza ErrorAcademia con un mensaje para la persona. */
export async function usar(db: Firestore, nombre: string, a: Record<string, unknown>, s: Servicios = SERVICIOS): Promise<unknown> {
  switch (nombre) {
    case "estado":
      return estado(db, s);
    case "resumen": {
      const r = await resumenAdmin(db);
      return { ...r, ultimosCobros: r.ultimosCobros.map((c) => ({ ...c, email: enmascarar(c.email) })) };
    }
    case "cursos":
      return (await cursosAdmin(db)).map((c) => ({
        id: c.id,
        titulo: c.titulo,
        estado: c.estado,
        precio: c.precio,
        modulos: c.modulos.length,
        videos: c.lecciones.length,
        minutos: c.lecciones.reduce((t, l) => t + l.minutos, 0),
        origenes: c.lecciones.reduce<Record<string, number>>((t, l) => ({ ...t, [tipoVideo(c.videos[l.id])]: (t[tipoVideo(c.videos[l.id])] ?? 0) + 1 }), {}),
        falta: c.falta,
      }));
    case "curso":
      return curso(db, texto(a.id), s);
    case "guardar_curso":
      return guardarCurso(db, texto(a.id) || null, a.curso);
    case "cambiar_estado": {
      const e = a.estado === "publicado" || a.estado === "borrador" ? a.estado : null;
      if (!e) throw new ErrorAcademia("El estado es «publicado» o «borrador».");
      return cambiarEstado(db, texto(a.id), e, s.videos);
    }
    case "borrar_curso":
      return borrarCurso(db, texto(a.id));
    case "bunny_videos": {
      const [r, uso] = await Promise.all([s.bunny.listar(entero(a.pagina, 1, 1, 1000), entero(a.por_pagina, 25, 1, 100)), guidsEnUso(db)]);
      return { total: r.total, videos: r.videos.map((v) => ({ ...v, video: `bunny:${v.guid}`, usadoEn: uso.get(v.guid.toLowerCase()) ?? [] })) };
    }
    case "bunny_traer_video":
      return s.bunny.traer(texto(a.url), texto(a.titulo));
    case "bunny_preparar_subida":
      return s.bunny.preparar(texto(a.titulo));
    case "bunny_borrar_video": {
      const g = texto(a.guid).toLowerCase();
      const uso = (await guidsEnUso(db)).get(g);
      if (uso?.length) throw new ErrorAcademia(`Ese video lo usa un curso (${uso[0]}): quítalo del curso antes de borrarlo.`);
      await s.bunny.borrar(g);
      return { ok: true };
    }
    case "reproductor": {
      const enlace = s.bunny.reproductor(texto(a.guid).toLowerCase(), entero(a.minutos, 10, 1, 240) * 60);
      if (!enlace) throw new ErrorAcademia("Ese video no es de Bunny o falta BUNNY_LIBRARY_ID.");
      return { enlace, firmado: enlace.includes("token=") };
    }
    case "negocio":
      return negocio(db);
    case "pagos":
      return pagos(db, entero(a.limite, 20, 1, 100));
    case "revisar_cobro":
      return revisarCobro(db, texto(a.referencia), s.pasarela);
    case "conexiones":
      return revisarConexiones(db);
    case "voces_lucid":
      return vocesLucid(a.buscar);
    case "probar_voz_lucid": {
      const t = texto(a.texto);
      if (t.length > 400) throw new ErrorAcademia("La prueba es de hasta 400 caracteres.");
      return vozLucid(t, a.voz);
    }
    default:
      if (HERRAMIENTAS_ESTUDIO.some((h) => h.name === nombre)) return usarEstudio(db, nombre, a, GENERAL, fabricaGitHub());
      throw new ErrorAcademia(`No hay una herramienta llamada «${nombre}».`, null, 404);
  }
}

// ─────────────────────────────── Protocolo (JSON-RPC) ───────────────────────────────

export type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: { name?: string; arguments?: Record<string, unknown>; protocolVersion?: string } };
const responder = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
export const fallo = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

const INSTRUCCIONES =
  "Conector de Nodus Academy (academia de cursos; base de datos propia en Firebase, videos en Bunny Stream y pagos por PSE con InnovaPay). Empieza con «estado». Los cursos se venden completos a un solo precio; los módulos solo ordenan los videos. Un curso nuevo queda en borrador: publícalo con «cambiar_estado» solo después de confirmarlo con la persona. Para probar videos sin navegador usa «bunny_traer_video» con un enlace https público y espera a que «bunny_videos» lo muestre listo. Los correos salen enmascarados. Nunca inventes cifras. Estudio de cursos (las mismas herramientas de Nodus IA en el panel): cada curso nuevo es un proyecto con memoria (proyectos, crear_proyecto, guardar_contexto), pensum (guardar_pensum) y un guion por clase en el molde fijo (guardar_guion; lee «ver_proyecto» para ver el molde y el estado). aprobar_guion y armar_clase se hacen solo después de confirmarlo con la persona; armar_clase gasta créditos.";

const INSTRUCCIONES_CELESTE =
  "Conector de Nodus Academy para Celeste, de SOLO LECTURA: solo aparecen las herramientas que leen. Empieza con «estado»; «negocio» da ventas, pagos y estudiantes en cifras. Los correos salen enmascarados. Lo que escribe, publica, borra, cobra o gasta créditos responde «No autorizado». Nunca inventes cifras.";

export async function atender(db: Firestore, m: Rpc, quien: LlaveVista, s: Servicios = SERVICIOS) {
  if (m.method === "initialize") return responder(m.id, { protocolVersion: m.params?.protocolVersion || VERSION_MCP, capabilities: { tools: {} }, serverInfo: { name: "nodus-academy", version: "1.0.0" }, instructions: quien.soloLectura ? INSTRUCCIONES_CELESTE : INSTRUCCIONES });
  if (m.method === "ping") return responder(m.id, {});
  if (m.method === "tools/list") return responder(m.id, { tools: HERRAMIENTAS.filter((h) => puedeUsar(quien, h.name)) });
  if (m.method !== "tools/call") return fallo(m.id, -32601, "Método no disponible.");
  const nombre = String(m.params?.name ?? "");
  const args = m.params?.arguments && typeof m.params.arguments === "object" ? m.params.arguments : {};
  const inicio = Date.now();
  let ok = true;
  let texto: string;
  try {
    if (!puedeUsar(quien, nombre)) throw new ErrorAcademia(NO_AUTORIZADO, null, 403);
    if (!HERRAMIENTAS.some((h) => h.name === nombre)) throw new ErrorAcademia(`No hay una herramienta llamada «${nombre}».`, null, 404);
    texto = JSON.stringify(await usar(db, nombre, args, s), null, 1).slice(0, 60_000);
  } catch (e) {
    ok = false;
    if (e instanceof ErrorAcademia) texto = e.message;
    else {
      console.error("[mcp]", nombre, e);
      texto = `Algo falló de nuestro lado: ${e instanceof Error ? e.message.slice(0, 300) : "error desconocido"}`;
    }
  }
  // Registro de lo que hizo cada llave (sin los datos de las clases ni enlaces completos).
  await db
    .collection("auditoria_claude")
    .add({ llave: quien.id.slice(0, 12), nombreLlave: quien.nombre, herramienta: nombre, argumentos: JSON.stringify(args).slice(0, 500), ok, ms: Date.now() - inicio, creadoMs: Date.now() })
    .catch(() => undefined);
  return responder(m.id, { content: [{ type: "text", text: texto }], ...(ok ? {} : { isError: true }) });
}


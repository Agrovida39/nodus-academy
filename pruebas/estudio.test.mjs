// Estudio de cursos y Nodus IA: proyectos, pensum, guiones con el molde, curso en borrador, confirmaciones de las
// herramientas que cuestan y la conversación guardada. OpenAI y la fábrica se simulan. Se corre con `npm test`.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { before, test } from "node:test";
import { base } from "../src/server/base.ts";
import { crearProyecto, estimarVoz, fraseCierre, GENERAL, ICONOS, revisarCierre, ICONOS_GRUPOS, ICONOS_SOY_FUNGI, limpiarGuion, limpiarPensum, listarProyectos, usarEstudio, verProyecto } from "../src/server/estudio.ts";
import { leerMensajes, limpiarAdjuntos, prepararTurno, resolverHerramienta, vuelta } from "../src/server/ia.ts";
import { tipoAudio } from "../src/server/nota.ts";
import { revisarGuion } from "../src/server/critico.ts";
import { atender, HERRAMIENTAS } from "../src/server/mcp.ts";

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "estas pruebas solo corren contra el emulador");
const db = base();

/** El filtro anti-relleno con una respuesta fija (sin OpenAI). Sin «usage» no se anota consumo. */
const critico = (d) => ({ chat: { completions: { create: async () => ({ model: "falso", choices: [{ message: { content: JSON.stringify(d) } }] }) } } });
const BUENO = { puntajes: { densidad: 22, prueba_real: 20, accionable: 18, claridad: 13, veracidad: 14 }, resumen: "Clase útil.", cortes: [], falta: [] };
const pasarFiltro = (id, clase = "1-1") => revisarGuion(db, id, clase, critico(BUENO));

const PENSUM = {
  modulos: [
    { titulo: "Bienvenida", clases: [{ id: "0-0", titulo: "Qué vas a lograr", minutos: 3 }] },
    { titulo: "La fórmula", clases: [{ id: "1-1", titulo: "Rol y tarea" }, { id: "1-2", titulo: "Contexto y formato" }] },
  ],
};
const GUION = [
  { id: "portada", etapa: "gancho", tipo: "portada", voz: "En 6 minutos vas a escribir un prompt que vende.", titulo: "Rol y tarea", subtitulo: "Clase 1.1", icono: "ia" },
  { etapa: "gancho", tipo: "objetivo", voz: "Al terminar vas a poder escribir un buen prompt.", texto: "Escribir un buen prompt", cuando: "Al terminar" },
  { etapa: "costo", tipo: "comparar", voz: "Mira la diferencia entre antes y después.", titulo: "Antes y después", antes: { texto: "Hazme un post", cuando: "antes" }, despues: [{ texto: "Eres…", parte: "Rol", cuando: "después" }] },
  { etapa: "mapa", tipo: "flujo", voz: "Primero el rol, luego la tarea y al final el formato.", titulo: "La fórmula", pasos: [{ texto: "Rol", cuando: "Primero el rol" }, { texto: "Tarea", cuando: "luego la tarea" }, { texto: "Formato", cuando: "el formato" }] },
  { etapa: "demo", tipo: "chat", voz: "Así se lo escribo a la IA, y esto responde.", titulo: "En vivo", mensajes: [{ de: "tu", texto: "Eres un vendedor…", cuando: "Así se lo escribo" }, { de: "ia", texto: "Claro…", cuando: "esto responde" }] },
  { etapa: "calle", tipo: "foto", voz: "En nuestra obra de Laureles lo aprendimos así.", archivo: "https://ejemplo.co/obra.jpg", pie: "Obra en Laureles" },
  { etapa: "accion", tipo: "resumen", voz: "En resumen: rol, tarea y formato.", titulo: "Resumen", puntos: [{ texto: "Rol", cuando: "rol" }, { texto: "Tarea", cuando: "tarea" }, { texto: "Formato", cuando: "formato" }] },
  { etapa: "accion", tipo: "cierre", voz: "Tu turno: escribe tu primer prompt.", titulo: "Tu turno", texto: "Escribe tu primer prompt", siguiente: "Siguiente clase: contexto", icono: "kit" },
];

before(async () => {
  for (const col of ["proyectos_ia", "cursos", "consumo_ia", "llaves_claude", "auditoria_claude"]) await db.recursiveDelete(db.collection(col));
});

test("pensum: valida módulos, ids únicos y títulos", () => {
  assert.equal(limpiarPensum(PENSUM).modulos[1].clases[0].minutos, 5, "sin minutos queda en 5");
  assert.throws(() => limpiarPensum({ modulos: [] }), /1 a 10 módulos/);
  assert.throws(() => limpiarPensum({ modulos: [{ titulo: "A", clases: [{ id: "1", titulo: "x" }, { id: "1", titulo: "y" }] }] }), /repetido/);
  assert.throws(() => limpiarPensum({ modulos: [{ titulo: "A", clases: [{ id: "1", titulo: "x" }] }, { titulo: "A", clases: [{ id: "2", titulo: "y" }] }] }), /dos módulos/);
  assert.throws(() => limpiarPensum({ modulos: [{ titulo: "A", clases: [{ id: "Hola Mundo", titulo: "x" }] }] }), /id corto/);
});

test("guion: el molde completo no deja avisos; lo que falta y las frases que la voz no dice sí", () => {
  const ok = limpiarGuion(GUION);
  assert.deepEqual(ok.avisos, []);
  assert.equal(ok.escenas[1].id, "objetivo", "sin id toma el tipo");
  const malo = limpiarGuion([{ tipo: "flujo", voz: "Uno y dos.", pasos: [{ texto: "x", cuando: "tres" }] }]);
  assert.ok(malo.avisos.some((a) => /empezar con la portada/.test(a)));
  assert.ok(malo.avisos.some((a) => /falta la etapa/.test(a)));
  assert.ok(malo.avisos.some((a) => /Demo real/.test(a)), "dice qué etapas faltan");
  assert.ok(malo.avisos.some((a) => /no dice «tres»/.test(a)));
  assert.ok(malo.avisos.some((a) => /falta el título/.test(a)), "a cada tipo se le revisan sus campos");
  const clip = limpiarGuion([{ tipo: "clip", voz: "Mira.", rotulo: "Ejemplo", archivo: "mi-clip.mp4" }]);
  assert.ok(clip.avisos.some((a) => /sale como tarjeta/.test(a)), "un clip sin enlace https avisa que sale como tarjeta");
  assert.throws(() => limpiarGuion([{ tipo: "video", voz: "x" }]), /tipo que no existe/);
  // Etapas: orden, tipo permitido, gancho corto y sin saludo; la bienvenida (con pensum) no las lleva.
  const cambiado = limpiarGuion([GUION[0], GUION[1], GUION[3], GUION[2], ...GUION.slice(4)]);
  assert.ok(cambiado.avisos.some((a) => /van en este orden/.test(a)));
  const tipoMalo = limpiarGuion(GUION.map((e) => (e.etapa === "calle" ? { ...e, tipo: "lista", titulo: "x", lista: [{ texto: "a" }, { texto: "b" }] } : e)));
  assert.ok(tipoMalo.avisos.some((a) => /etapa «calle» va foto o clip/.test(a)));
  const saludo = limpiarGuion([{ ...GUION[0], voz: "Hola, bienvenidos al módulo tres. " + "x".repeat(500) }, ...GUION.slice(1)]);
  assert.ok(saludo.avisos.some((a) => /saludo/.test(a)));
  assert.ok(saludo.avisos.some((a) => /gancho dura/.test(a)));
  const fotoSin = limpiarGuion([{ tipo: "foto", voz: "Mira.", pie: "Obra" }]);
  assert.ok(fotoSin.avisos.some((a) => /foto real sale como tarjeta/.test(a)));
  const bienvenida = limpiarGuion([GUION[0], { tipo: "pensum", voz: "Estos son los módulos.", modulos: [{ titulo: "Uno" }] }, GUION.at(-1)]);
  assert.ok(!bienvenida.avisos.some((a) => /etapa/i.test(a)), "la bienvenida no lleva etapas");
  assert.throws(() => limpiarGuion([{ tipo: "portada", voz: "" }]), /le falta la voz/);
  assert.ok(estimarVoz(1000) > 200 && estimarVoz(1000) < 250);
});

test("íconos de Soy Fungi: la pizarra los acepta y cada uno tiene su archivo", () => {
  assert.ok(ICONOS_SOY_FUNGI.length >= 30 && ICONOS_SOY_FUNGI.every((n) => n.startsWith("sf-")));
  for (const n of ICONOS_SOY_FUNGI) assert.ok(existsSync(new URL(`../public/iconos/${n}.webp`, import.meta.url)), `falta public/iconos/${n}.webp`);
  const conSf = limpiarGuion(GUION.map((e) => (e.tipo === "portada" || e.tipo === "cierre" ? { ...e, icono: "sf-fungia" } : e)));
  assert.deepEqual(conSf.avisos, []);
  const inventado = limpiarGuion(GUION.map((e) => (e.tipo === "portada" ? { ...e, icono: "sf-no-existe" } : e)));
  assert.ok(inventado.avisos.some((a) => /el ícono debe ser uno de/.test(a)));
});

test("íconos por grupo: cada uno tiene su archivo y ningún nombre se repite", () => {
  assert.equal(new Set(ICONOS).size, ICONOS.length, "hay un ícono repetido entre grupos");
  for (const g of ["cursos", "agro", "fungi", "soy-fungi"]) assert.ok(ICONOS_GRUPOS[g]?.length >= 16, `falta el grupo ${g}`);
  for (const n of ICONOS) assert.ok(existsSync(new URL(`../public/iconos/${n}.webp`, import.meta.url)), `falta public/iconos/${n}.webp`);
  const hongos = limpiarGuion(GUION.map((e) => (e.tipo === "portada" ? { ...e, icono: "fructificacion" } : e.tipo === "cierre" ? { ...e, icono: "cosecha-hongos" } : e)));
  assert.deepEqual(hongos.avisos, []);
});

test("cierre de los videos de módulos: Fungía en Soy Fungi, INNOVA IA en INNOVA, nada en los demás cursos", () => {
  assert.match(fraseCierre("Soy Fungi · Meta y campañas"), /preguntarle a Fungía\. No olvides recargar tus tokens\.$/);
  assert.match(fraseCierre("INNOVA · Ventas"), /preguntarle a INNOVA IA\./);
  assert.equal(fraseCierre("Innovación para tu negocio"), null);
  assert.match(fraseCierre("Innovaloft plataforma"), /preguntarle a INNOVA IA/);
  assert.match(fraseCierre("Soy Fungi plataforma"), /preguntarle a Fungía/);
  assert.equal(fraseCierre("Cultivo de orellanas"), null);
  const voz = "Tu tarea de hoy. Y recuerda que si no entiendes algun paso, puedes preguntarle a Fungia. No olvides recargar tus tokens";
  assert.deepEqual(revisarCierre("Soy Fungi · Meta", [{ tipo: "cierre", voz }]), []);
  assert.equal(revisarCierre("Soy Fungi · Meta", [{ tipo: "cierre", voz: "Tu tarea de hoy." }]).length, 1);
  assert.deepEqual(revisarCierre("Crea contenido con IA", [{ tipo: "cierre", voz: "Tu tarea de hoy." }]), []);
});

test("proyecto: pensum, guion, aprobación, curso en borrador y fábrica", async () => {
  const { id } = await crearProyecto(db, "Prompts para tu negocio", "Para emprendedores, tono cercano.");
  assert.equal((await verProyecto(db, id)).voz.proveedor, "lucidvoice", "LucidVoice es la primera opción");
  assert.equal((await verProyecto(db, id)).voz.id, "", "sin voz elegida todavía");
  await assert.rejects(usarEstudio(db, "guardar_guion", { clase: "1-1", escenas: GUION }, id), /no está en el pensum/);
  await usarEstudio(db, "guardar_pensum", PENSUM, id);
  const g = await usarEstudio(db, "guardar_guion", { clase: "1-1", escenas: GUION }, id);
  assert.equal(g.escenas, 8);
  assert.deepEqual(g.avisos, []);
  await assert.rejects(usarEstudio(db, "armar_clase", { clase: "1-1" }, id), /Primero aprueba/);
  await assert.rejects(usarEstudio(db, "aprobar_guion", { clase: "1-1" }, id), /filtro anti-relleno/, "sin revisar no se aprueba");
  await pasarFiltro(id);
  await usarEstudio(db, "aprobar_guion", { clase: "1-1" }, id);
  await assert.rejects(usarEstudio(db, "armar_clase", { clase: "1-1" }, id), /Falta la voz del narrador/, "sin voz no gasta nada");
  // Un proyecto viejo con Alejo (Magnific, sin llave) pasa a la voz predeterminada.
  await db.collection("proyectos_ia").doc(id).update({ voz: { proveedor: "magnific", id: "76", nombre: "Alejo Vargas" } });
  assert.equal((await verProyecto(db, id)).voz.proveedor, "lucidvoice");
  await usarEstudio(db, "elegir_voz", { proveedor: "lucidvoice", id: "lucidbot-prueba", nombre: "Mi voz" }, id);
  assert.equal((await verProyecto(db, id)).voz.id, "lucidbot-prueba");
  await assert.rejects(usarEstudio(db, "armar_clase", { clase: "1-1" }, id), /fábrica de video todavía no está conectada/);

  const curso = await usarEstudio(db, "crear_curso_borrador", { precio: 149_500 }, id);
  const c = (await db.collection("cursos").doc(curso.cursoId).get()).data();
  assert.equal(c.estado, "borrador");
  assert.equal(c.precio, 150_000, "el precio se redondea a miles");
  assert.deepEqual(c.lecciones.map((l) => l.id), ["0-0", "1-1", "1-2"]);
  assert.equal(c.lecciones[0].gratis, true, "la bienvenida es gratis");
  // Un video puesto a mano en el editor no se pierde al actualizar el borrador desde el pensum.
  await db.collection("cursos").doc(curso.cursoId).collection("privado").doc("videos").set({ videos: { "1-2": "https://youtu.be/abc" } });
  const otra = await usarEstudio(db, "crear_curso_borrador", {}, id);
  assert.equal(otra.cursoId, curso.cursoId, "es el mismo curso");
  assert.equal((await db.collection("cursos").doc(curso.cursoId).collection("privado").doc("videos").get()).data().videos["1-2"], "https://youtu.be/abc");
  // El curso toma el nombre nuevo del proyecto y la categoría que se le pida.
  assert.deepEqual(await usarEstudio(db, "renombrar_proyecto", { titulo: "  Soy Fungi plataforma " }, id), { ok: true, titulo: "Soy Fungi plataforma" });
  await assert.rejects(usarEstudio(db, "renombrar_proyecto", { titulo: "  " }, id), /necesita un título/);
  await usarEstudio(db, "crear_curso_borrador", { precio: 0, grupo: "Plataformas" }, id);
  const gratis = (await db.collection("cursos").doc(curso.cursoId).get()).data();
  assert.equal(gratis.titulo, "Soy Fungi plataforma");
  assert.equal(gratis.grupo, "Plataformas");
  assert.equal(gratis.precio, 0);

  const ordenes = [];
  const r = await usarEstudio(db, "armar_clase", { clase: "1-1" }, id, { armar: async (p, cl) => (ordenes.push([p, cl]), { ok: true, detalle: "ok" }) });
  assert.equal(r.ok, true);
  assert.deepEqual(ordenes, [[id, "1-1"]]);
  const v = await verProyecto(db, id);
  assert.equal(v.clases.find((x) => x.id === "1-1").estado, "en_fabrica");
  await assert.rejects(usarEstudio(db, "guardar_guion", { clase: "1-1", escenas: GUION }, id), /armando en la fábrica/);
  assert.ok((await listarProyectos(db)).some((x) => x.id === GENERAL), "siempre existe el proyecto general");
});

/** OpenAI simulado: devuelve las vueltas en orden, cada una como un flujo de partes. */
function openaiFalso(vueltas) {
  const pedidos = [];
  return {
    pedidos,
    chat: {
      completions: {
        create: async (cuerpo) => {
          pedidos.push(cuerpo);
          const v = vueltas.shift();
          return (async function* () {
            if (v.texto) for (const p of v.texto.match(/.{1,5}/g)) yield { model: "gpt-prueba", choices: [{ delta: { content: p } }] };
            for (const [i, c] of (v.llamadas ?? []).entries()) {
              yield { model: "gpt-prueba", choices: [{ delta: { tool_calls: [{ index: i, id: c.id, function: { name: c.nombre, arguments: "" } }] } }] };
              yield { model: "gpt-prueba", choices: [{ delta: { tool_calls: [{ index: i, function: { arguments: JSON.stringify(c.args) } }] } }] };
            }
            yield { model: "gpt-prueba", choices: [], usage: { prompt_tokens: 100, completion_tokens: 20 } };
          })();
        },
      },
    },
  };
}

test("Nodus IA: la conversación se guarda, las herramientas que cuestan esperan el sí y se anota el consumo", async () => {
  const { id } = await crearProyecto(db, "Curso de IA", "");
  await usarEstudio(db, "guardar_pensum", PENSUM, id);
  await usarEstudio(db, "guardar_guion", { clase: "1-1", escenas: GUION }, id);
  await pasarFiltro(id);
  const quien = { uid: "admin", nombre: "Equipo" };
  const ia = openaiFalso([
    { texto: "Listo, guardo la memoria y apruebo el guion.", llamadas: [{ id: "c1", nombre: "guardar_contexto", args: { contexto: "Para emprendedores." } }, { id: "c2", nombre: "aprobar_guion", args: { clase: "1-1" } }] },
    { texto: "Hecho." },
  ]);
  const eventos = [];
  await vuelta(db, id, await prepararTurno(db, id, "Aprueba la clase 1-1", []), quien, (e) => eventos.push(e), undefined, ia);
  assert.match(ia.pedidos[0].messages[0].content, /Molde fijo de Nodus Academy/);
  assert.match(ia.pedidos[0].messages[0].content, /\[1-1\] Rol y tarea · guion/, "el modelo ve el pensum con el estado de cada clase");
  const done = eventos.find((e) => e.t === "done");
  assert.deepEqual(done.mensaje.llamadas.map((c) => [c.function.name, c.confirmar]), [["guardar_contexto", false], ["aprobar_guion", true]]);

  // No se puede seguir sin responder las herramientas.
  await assert.rejects(prepararTurno(db, id, "", []), /Falta responder/);
  assert.equal((await resolverHerramienta(db, id, "c1")).ok, true);
  const tarjeta = await resolverHerramienta(db, id, "c2");
  assert.equal(tarjeta.estado, "confirmar");
  assert.match(tarjeta.resumen, /Aprobar el guion de la clase 1-1/);
  assert.equal((await verProyecto(db, id)).clases.find((c) => c.id === "1-1").estado, "guion", "sin el sí no se aprueba");
  assert.equal((await resolverHerramienta(db, id, "c2", "si")).ok, true);
  assert.equal((await verProyecto(db, id)).clases.find((c) => c.id === "1-1").estado, "aprobado");
  await assert.rejects(resolverHerramienta(db, id, "c2", "si"), /ya se resolvió/);
  assert.equal((await verProyecto(db, id)).contexto, "Para emprendedores.");

  await vuelta(db, id, await prepararTurno(db, id, "", []), quien, () => undefined, undefined, ia);
  const h = await leerMensajes(db, id);
  assert.deepEqual(h.map((m) => m.rol), ["user", "assistant", "tool", "tool", "assistant"]);
  assert.equal(h.at(-1).texto, "Hecho.");
  const consumo = (await db.collection("consumo_ia").doc(new Date().toISOString().slice(0, 7)).get()).data();
  assert.equal(consumo.vueltas, 2);
  assert.equal(consumo.entrada, 200);
});

test("Nodus IA: si la persona sigue escribiendo, la tarjeta pendiente se cierra sin hacerse", async () => {
  const { id } = await crearProyecto(db, "Otro curso", "");
  await usarEstudio(db, "guardar_pensum", PENSUM, id);
  await usarEstudio(db, "guardar_guion", { clase: "1-1", escenas: GUION }, id);
  await pasarFiltro(id);
  const ia = openaiFalso([{ llamadas: [{ id: "x1", nombre: "aprobar_guion", args: { clase: "1-1" } }] }, { texto: "Ok." }]);
  await vuelta(db, id, await prepararTurno(db, id, "Apruébala", []), { uid: "a", nombre: "" }, () => undefined, undefined, ia);
  const conv = await prepararTurno(db, id, "Mejor no, cambia el título", []);
  assert.equal(conv.at(-1).content, "Mejor no, cambia el título");
  assert.ok(conv.some((m) => m.role === "tool" && /sin confirmarlo/.test(m.content)));
  assert.equal((await verProyecto(db, id)).clases.find((c) => c.id === "1-1").estado, "guion");
  assert.equal((await resolverHerramienta(db, id, "x1", "no").catch((e) => e.message)), "Esa acción ya se resolvió o no existe.");
});

test("MCP: el conector de Claude tiene las mismas herramientas del estudio", async () => {
  for (const n of ["proyectos", "crear_proyecto", "guardar_pensum", "guardar_guion", "armar_clase", "conexiones"]) assert.ok(HERRAMIENTAS.some((h) => h.name === n), n);
  assert.match(HERRAMIENTAS.find((h) => h.name === "armar_clase").description, /Confírmalo con la persona/);
  const quien = { id: "llave-prueba", nombre: "Pruebas" };
  const r = await atender(db, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "crear_proyecto", arguments: { titulo: "Desde Claude", contexto: "x" } } }, quien);
  const { id } = JSON.parse(r.result.content[0].text);
  const v = await atender(db, { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "ver_proyecto", arguments: { proyecto: id } } }, quien);
  const d = JSON.parse(v.result.content[0].text);
  assert.equal(d.titulo, "Desde Claude");
  assert.match(d.molde, /6 etapas/);
});

test("la voz de todos: elegir_voz con para_todos", async () => {
  const { id } = await crearProyecto(db, "Voz común", "");
  await usarEstudio(db, "elegir_voz", { proveedor: "lucidvoice", id: "lucidbot-mia", nombre: "Mi voz", para_todos: true }, id);
  assert.equal((await verProyecto(db, id)).voz.id, "lucidbot-mia", "el proyecto sin voz propia toma la de todos");
  await db.collection("estudio_ajustes").doc("voz").delete();
});

test("nota de voz: se transcribe, se guarda en el proyecto y llega como texto (no como audio)", async () => {
  const { id } = await crearProyecto(db, "Notas", "");
  const audio = `data:audio/webm;codecs=opus;base64,${Buffer.alloc(3000, 7).toString("base64")}`;
  assert.equal(limpiarAdjuntos([{ tipo: "audio", nombre: "nota.webm", datos: audio }])[0].tipo, "audio");
  assert.throws(() => limpiarAdjuntos([{ tipo: "audio", nombre: "x.aac", datos: `data:audio/aac;base64,${"A".repeat(10)}` }]), /formato/);
  assert.throws(() => limpiarAdjuntos([{ tipo: "audio", nombre: "x.mp3", datos: `data:audio/mpeg;base64,${"A".repeat(4_400_000)}` }]), /3 MB/);
  assert.equal(tipoAudio("audio/webm;codecs=opus"), "audio/webm");
  assert.equal(tipoAudio("audio/aac"), null);
  const oidas = [];
  const oir = async (buf, tipo) => (oidas.push([buf.length, tipo]), { texto: "En la obra de Laureles el presupuesto de acabados se pasó un 30 %.", segundos: 95 });
  const conv = await prepararTurno(db, id, "", limpiarAdjuntos([{ tipo: "audio", nombre: "nota.webm", datos: audio }]), oir);
  assert.deepEqual(oidas, [[3000, "audio/webm"]]);
  const ultimo = conv.at(-1);
  assert.equal(typeof ultimo.content, "string", "el audio no viaja al modelo: va el texto");
  assert.match(ultimo.content, /Te mando una nota de voz[\s\S]*1:35[\s\S]*Laureles/);
  const { notas } = await usarEstudio(db, "ver_proyecto", {}, id);
  assert.equal(notas.length, 1);
  const nota = await usarEstudio(db, "ver_nota", { id: notas[0].id }, id);
  assert.match(nota.texto, /30 %/);
  await assert.rejects(usarEstudio(db, "ver_nota", { id: "no-existe" }, id), /no existe/);
  await assert.rejects(usarEstudio(db, "transcribir_nota", { url: "http://inseguro.co/a.mp3" }, id), /https/);
});

test("filtro anti-relleno: nota, cortes reales, revisión vieja y aprobación forzada con motivo", async () => {
  const { id } = await crearProyecto(db, "Filtro", "");
  await usarEstudio(db, "guardar_pensum", PENSUM, id);
  await usarEstudio(db, "guardar_guion", { clase: "1-1", escenas: GUION }, id);
  // Un guion genérico: nota baja, una frase inventada que no está en la voz no cuenta como corte.
  const malo = await revisarGuion(db, id, "1-1", critico({
    puntajes: { densidad: 30, prueba_real: 8, accionable: 15, claridad: 12, veracidad: 12 },
    resumen: "Genérico.",
    cortes: [
      { escena: "portada", frase: "vas a escribir un prompt que vende", problema: "promesa", cambio: "borrar" },
      { escena: "portada", frase: "esta frase no existe", problema: "relleno", cambio: "borrar" },
    ],
    falta: ["un caso real"],
  }));
  assert.equal(malo.puntajes.densidad, 25, "el puntaje no pasa del máximo");
  assert.equal(malo.nota, 72);
  assert.equal(malo.pasa, false);
  assert.deepEqual(malo.cortes.map((c) => c.frase), ["vas a escribir un prompt que vende"], "solo cortes con la frase exacta");
  let v = await verProyecto(db, id);
  assert.deepEqual(v.clases.find((c) => c.id === "1-1").filtro, { nota: 72, pasa: false, vigente: true });
  await assert.rejects(usarEstudio(db, "aprobar_guion", { clase: "1-1" }, id), /no pasó el filtro anti-relleno \(72\/100\)/);
  await assert.rejects(usarEstudio(db, "aprobar_guion", { clase: "1-1", forzar: true, motivo: "ya" }, id), /escribe el motivo/);

  // Nota alta pero con una promesa: no pasa.
  const promesa = await revisarGuion(db, id, "1-1", critico({ ...BUENO, cortes: [{ escena: "portada", frase: "un prompt que vende", problema: "promesa", cambio: "un prompt claro" }] }));
  assert.equal(promesa.nota, 87);
  assert.equal(promesa.pasa, false);

  // Pasa, pero si el guion cambia la revisión queda vieja.
  assert.equal((await pasarFiltro(id)).pasa, true);
  await usarEstudio(db, "guardar_guion", { clase: "1-1", escenas: [{ ...GUION[0], voz: "En 5 minutos vas a escribir un prompt." }, ...GUION.slice(1)] }, id);
  v = await verProyecto(db, id);
  assert.equal(v.clases.find((c) => c.id === "1-1").filtro.vigente, false);
  await assert.rejects(usarEstudio(db, "aprobar_guion", { clase: "1-1" }, id), /cambió después/);
  const forzado = await usarEstudio(db, "aprobar_guion", { clase: "1-1", forzar: true, motivo: "La persona lo grabó así a propósito." }, id);
  assert.equal(forzado.forzado, "La persona lo grabó así a propósito.");
  assert.equal((await verProyecto(db, id)).clases.find((c) => c.id === "1-1").estado, "aprobado");

  // Las frases vacías se avisan al guardar, sin gastar IA.
  const vacio = limpiarGuion([{ ...GUION[0], voz: "Hoy en día la IA está revolucionando todo." }, ...GUION.slice(1)]);
  assert.ok(vacio.avisos.some((a) => /es relleno/.test(a)));
});

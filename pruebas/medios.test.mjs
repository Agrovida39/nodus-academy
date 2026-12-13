// Imágenes de las clases (mixto IA + realidad): las ilustraciones con IA (OpenAI simulado) y las fotos reales del chat
// se guardan con su origen, el guion no deja pasar una ilustración por foto real y la demo y el tip de calle piden
// material real. Se corre con `npm test`.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import OpenAI from "openai";
import { base } from "../src/server/base.ts";
import { crearProyecto, usarEstudio } from "../src/server/estudio.ts";
import { prepararTurno } from "../src/server/ia.ts";
import { crearImagen, formatoDe, guardarMedio, leerMedio, MAX_IMAGENES_DIA, origenDe, urlMedio } from "../src/server/medios.ts";
import { ErrorAcademia } from "../src/server/reglas.ts";

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "estas pruebas solo corren contra el emulador");
const db = base();
const falla = async (promesa, patron) => assert.rejects(promesa, (e) => e instanceof ErrorAcademia && patron.test(e.message), `debía fallar con ${patron}`);

const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 "), Buffer.alloc(40, 7)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60, 3)]);
const hoy = () => `imagenes-${new Date().toISOString().slice(0, 10)}`;

/** Un cliente de imágenes falso: el primer modelo «no existe» y el segundo devuelve la imagen. */
function iaFalsa() {
  const pedidos = [];
  return {
    pedidos,
    images: {
      generate: async (o) => {
        pedidos.push(o);
        if (pedidos.length === 1) throw OpenAI.APIError.generate(404, { message: "The model does not exist" }, "The model does not exist", new Headers());
        return { data: [{ b64_json: WEBP.toString("base64") }] };
      },
    },
  };
}

before(async () => {
  for (const col of ["proyectos_ia", "medios", "consumo_ia"]) await db.recursiveDelete(db.collection(col));
});

test("los medios se guardan con su formato real y su origen, y se leen por su enlace", async () => {
  assert.equal(formatoDe(WEBP), "webp");
  assert.equal(formatoDe(JPG), "jpeg");
  assert.equal(formatoDe(Buffer.from("<html>no soy foto</html>")), null);
  await falla(guardarMedio(db, { datos: Buffer.from("<html>"), origen: "real", proyecto: "x", nombre: "a" }), /JPG, PNG o WebP/);
  await falla(guardarMedio(db, { datos: Buffer.concat([JPG, Buffer.alloc(950_000)]), origen: "real", proyecto: "x", nombre: "a" }), /900 KB/);

  const m = await guardarMedio(db, { datos: JPG, origen: "real", proyecto: "x", nombre: "obra.jpg" });
  assert.equal(m.url, urlMedio(m.id));
  const l = await leerMedio(db, m.id);
  assert.equal(l.tipo, "image/jpeg");
  assert.equal(l.origen, "real");
  assert.ok(l.datos.equals(JPG));
  assert.equal(await leerMedio(db, "no-existe-123"), null);
  assert.equal(await leerMedio(db, "../../x"), null, "un id raro ni se busca");
  assert.equal(await origenDe(db, m.url), "real");
  assert.equal(await origenDe(db, "https://otro.com/api/medios/abc"), null, "un enlace ajeno no es nuestro");
});

test("crear_imagen: estilo de la casa, prueba el siguiente modelo si uno no existe y respeta el tope diario", async () => {
  await falla(crearImagen(db, "p", "corto", "x", iaFalsa()), /Describe la imagen/);
  const ia = iaFalsa();
  const r = await crearImagen(db, "p", "Una emprendedora en su cocina mirando el celular con un pedido nuevo", "1-1 gancho", ia);
  assert.equal(r.origen, "ia");
  assert.equal(ia.pedidos.length, 2, "el primer modelo no existía: probó el siguiente");
  assert.notEqual(ia.pedidos[0].model, ia.pedidos[1].model);
  assert.match(ia.pedidos[1].prompt, /Sin texto/);
  assert.equal(ia.pedidos[1].size, "1536x1024");
  assert.equal(ia.pedidos[1].output_format, "webp");
  assert.equal((await leerMedio(db, r.id)).tipo, "image/webp");
  const mes = (await db.collection("consumo_ia").doc(new Date().toISOString().slice(0, 7)).get()).data();
  assert.ok(mes.imagenes >= 1, "el mes cuenta las ilustraciones");

  // Otro error (no de modelo) no se esconde probando más modelos.
  const rota = { images: { generate: async () => { throw OpenAI.APIError.generate(400, { message: "Your request was rejected by the safety system" }, "Your request was rejected by the safety system", new Headers()); } } };
  await falla(crearImagen(db, "p", "Una descripción suficientemente larga de la escena", "x", rota), /No se pudo crear la imagen/);

  await db.collection("consumo_ia").doc(hoy()).set({ n: MAX_IMAGENES_DIA });
  await falla(crearImagen(db, "p", "Una descripción suficientemente larga de la escena", "x", iaFalsa()), /tope diario/);
  await db.collection("consumo_ia").doc(hoy()).delete();
});

test("el guion marca las ilustraciones como IA aunque digan «real» y pide material real en la demo y el tip de calle", async () => {
  const { id } = await crearProyecto(db, "Contenido con IA", "Emprendedores");
  await usarEstudio(db, "guardar_pensum", { modulos: [{ titulo: "Uno", clases: [{ id: "1-1", titulo: "Rol" }] }] }, id);
  const ilus = await crearImagen(db, id, "Un taller de costura con la dueña revisando un post en el computador", "1-1 mapa", iaFalsa());
  const real = await guardarMedio(db, { datos: JPG, origen: "real", proyecto: id, nombre: "tienda.jpg" });
  const voz = "Mira el rol, luego el contexto y al final el formato.";
  const escenas = [
    { tipo: "portada", etapa: "gancho", voz: "Hoy escribes un post en dos minutos.", titulo: "Rol", icono: "ia" },
    { tipo: "foto", etapa: "mapa", voz, archivo: ilus.url, origen: "real", pie: "Así se arma", puntos: [{ texto: "Rol", cuando: "el rol" }, { texto: "Contexto", cuando: "el contexto" }, { texto: "Formato", cuando: "el formato" }, { texto: "Sobra" }] },
    { tipo: "foto", etapa: "calle", voz: "En la tienda de Marta pasó esto.", archivo: ilus.url, pie: "La tienda" },
    { tipo: "foto", etapa: "demo", voz: "Esta es la foto real.", archivo: real.url, pie: "La tienda real" },
    { tipo: "cierre", etapa: "accion", voz: "Tu turno.", texto: "Escribe tu post", icono: "ia" },
  ];
  const g = await usarEstudio(db, "guardar_guion", { clase: "1-1", escenas }, id);
  const { escenas: guardadas } = await usarEstudio(db, "ver_guion", { clase: "1-1" }, id);
  const [, mapa, calle, demo] = guardadas;
  assert.equal(mapa.origen, "ia", "una ilustración de crear_imagen no pasa por foto real");
  assert.equal(mapa.credito, "Ilustración hecha con IA");
  assert.equal(mapa.rotulo, "", "fuera del tip de calle no dice «Tip de calle»");
  assert.equal(mapa.puntos.length, 3, "máximo 3 notas");
  assert.equal(calle.rotulo, "Tip de calle");
  assert.equal(demo.origen, "real");
  assert.equal(demo.credito, undefined);
  assert.ok(g.avisos.some((a) => /«foto-3».*etapa «calle».*material real/.test(a)), "el tip de calle con ilustración avisa");
  assert.ok(!g.avisos.some((a) => /foto-4.*material real/.test(a)), "la foto real de la demo no avisa");
  assert.ok(!g.avisos.some((a) => /en la etapa «mapa» va/.test(a)), "una foto en el mapa está permitida");
});

test("las fotos que la persona adjunta en el chat quedan guardadas como material real con su enlace", async () => {
  const { id } = await crearProyecto(db, "Orellanas", "Cultivadores");
  const datos = `data:image/jpeg;base64,${JPG.toString("base64")}`;
  const conv = await prepararTurno(db, id, "Esta es la bolsa contaminada", [{ tipo: "imagen", nombre: "bolsa.jpg", datos }]);
  const ultimo = conv.at(-1);
  const texto = ultimo.content[0].text;
  const url = /\[Foto real «bolsa\.jpg» guardada: (\S+) /.exec(texto)?.[1];
  assert.ok(url, "el mensaje lleva el enlace de la foto");
  assert.equal(await origenDe(db, url), "real");
  assert.equal(ultimo.content[1].type, "image_url", "la IA también la ve en esta vuelta");
});

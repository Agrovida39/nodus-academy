// Bunny Stream contra un Bunny simulado: firma de la subida, estados del video y enlace firmado del reproductor.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { borrarVideoBunny, bunnyConectado, estadosBunny, prepararSubida, reproductorBunny, traerVideoBunny, videosBunny } from "../src/server/bunny.ts";
import { ErrorAcademia, limpiarCurso, videoBunny } from "../src/server/reglas.ts";

const GUID = "0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0";
const sha = (t) => createHash("sha256").update(t).digest("hex");
const vistos = [];
let servidor;
const videos = { [GUID]: { status: 3, encodeProgress: 42, length: 0 }, "11111111-2222-3333-4444-555555555555": { status: 4, length: 301 }, "66666666-7777-8888-9999-000000000000": { status: 5 } };

before(async () => {
  servidor = createServer((req, res) => {
    vistos.push({ metodo: req.method, ruta: req.url, llave: req.headers.accesskey });
    let cuerpo = "";
    req.on("data", (c) => (cuerpo += c));
    req.on("end", () => {
      const json = (estado, d) => res.writeHead(estado, { "content-type": "application/json" }).end(JSON.stringify(d));
      if (req.headers.accesskey !== "llave-api") return json(401, { error: "llave" });
      if (req.method === "POST" && req.url === "/library/lib-9/videos") return json(200, { guid: GUID, title: JSON.parse(cuerpo).title });
      if (req.method === "GET" && req.url?.startsWith("/library/lib-9/videos?")) {
        const items = Object.entries(videos).map(([guid, v]) => ({ guid, title: v.title ?? "", dateUploaded: v.fecha ?? "2026-12-01T10:00:00Z", storageSize: v.peso ?? 0, ...v })).reverse();
        return json(200, { totalItems: items.length, currentPage: 1, itemsPerPage: 25, items });
      }
      if (req.method === "POST" && req.url === "/library/lib-9/videos/fetch") {
        const b = JSON.parse(cuerpo);
        if (!/^https:\/\//.test(b.url)) return json(400, { success: false, message: "Invalid URL", statusCode: 400 });
        videos["99999999-8888-7777-6666-555555555555"] = { title: b.title, status: 1, length: 0, peso: 2_500_000, fecha: "2026-12-13T10:00:00Z", fuente: b.url };
        return json(200, { success: true, message: "OK", statusCode: 200 });
      }
      const m = /^\/library\/lib-9\/videos\/([\w-]+)$/.exec(req.url ?? "");
      if (req.method === "GET" && m) return videos[m[1]] ? json(200, videos[m[1]]) : json(404, {});
      if (req.method === "DELETE" && m) return videos[m[1]] ? (delete videos[m[1]], json(200, { success: true })) : json(404, {});
      json(404, {});
    });
  });
  await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
  Object.assign(process.env, { BUNNY_API: `http://127.0.0.1:${servidor.address().port}`, BUNNY_LIBRARY_ID: "lib-9", BUNNY_API_KEY: "llave-api", BUNNY_TOKEN_KEY: "llave-token" });
});
after(() => servidor.close());

test("sin llaves de Bunny no se puede subir", async () => {
  const antes = process.env.BUNNY_API_KEY;
  delete process.env.BUNNY_API_KEY;
  assert.equal(bunnyConectado(), false);
  await assert.rejects(prepararSubida("x"), (e) => e instanceof ErrorAcademia && e.datos.code === "sin_bunny" && e.estado === 503);
  process.env.BUNNY_API_KEY = antes;
  assert.equal(bunnyConectado(), true);
});

test("subida: crea el video en Bunny y firma solo ese video, con vencimiento", async () => {
  const p = await prepararSubida("Tu primer video");
  assert.equal(p.video, `bunny:${GUID}`);
  assert.equal(p.subida.endpoint, `${process.env.BUNNY_API}/tusupload`);
  assert.equal(p.subida.videoId, GUID);
  assert.equal(p.subida.libraryId, "lib-9");
  const ahora = Math.floor(Date.now() / 1000);
  assert.ok(p.subida.expire > ahora + 5 * 3600 && p.subida.expire <= ahora + 6 * 3600 + 1);
  assert.equal(p.subida.signature, sha(`lib-9llave-api${p.subida.expire}${GUID}`), "firma = SHA-256(biblioteca + llave + vence + video)");
  assert.ok(!JSON.stringify(p).includes("llave-api"), "la llave no sale del servidor");
  assert.deepEqual(vistos.at(-1), { metodo: "POST", ruta: "/library/lib-9/videos", llave: "llave-api" });
});

test("estados: procesando, listo con su duración y error", async () => {
  const e = await estadosBunny([GUID, "11111111-2222-3333-4444-555555555555", "66666666-7777-8888-9999-000000000000", "no-es-un-id", "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"]);
  assert.deepEqual(e[GUID], { estado: "procesando", progreso: 42, segundos: 0 });
  assert.deepEqual(e["11111111-2222-3333-4444-555555555555"], { estado: "listo", progreso: 100, segundos: 301 });
  assert.equal(e["66666666-7777-8888-9999-000000000000"].estado, "error");
  assert.equal(e["aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"].estado, "error", "un video borrado en Bunny cuenta como error");
  assert.equal(e["no-es-un-id"], undefined, "lo que no es un id de Bunny ni se consulta");
});

test("reproductor: enlace firmado que vence; sin llave de token, enlace simple", () => {
  const url = new URL(reproductorBunny(GUID, 3600));
  assert.equal(`${url.origin}${url.pathname}`, `https://iframe.mediadelivery.net/embed/lib-9/${GUID}`);
  const vence = Number(url.searchParams.get("expires"));
  assert.ok(Math.abs(vence - (Math.floor(Date.now() / 1000) + 3600)) <= 1);
  assert.equal(url.searchParams.get("token"), sha(`llave-token${GUID}${vence}`), "token = SHA-256(llave de token + video + vence)");
  const antes = process.env.BUNNY_TOKEN_KEY;
  delete process.env.BUNNY_TOKEN_KEY;
  assert.equal(new URL(reproductorBunny(GUID)).searchParams.get("token"), null);
  process.env.BUNNY_TOKEN_KEY = antes;
  assert.equal(reproductorBunny("../otra-cosa"), null);
});

test("el curso guarda un video subido como bunny:<id>", () => {
  assert.equal(videoBunny(`bunny:${GUID.toUpperCase()}`), GUID);
  assert.equal(videoBunny("bunny:123"), null);
  assert.equal(videoBunny("https://youtu.be/x"), null);
  const c = limpiarCurso({ titulo: "Curso", precio: 100_000, modulos: [{ nombre: "Uno" }], lecciones: [{ id: "a", modulo: "Uno", titulo: "A", video: `bunny:${GUID}` }] });
  assert.deepEqual(c.videos, { a: `bunny:${GUID}` });
  assert.throws(() => limpiarCurso({ titulo: "Curso", precio: 100_000, modulos: [{ nombre: "Uno" }], lecciones: [{ id: "a", modulo: "Uno", titulo: "A", video: "bunny:../../x" }] }), /no es válido/);
});

test("lista de videos, traer uno desde un enlace y borrarlo", async () => {
  const antes = (await videosBunny()).total;
  await assert.rejects(traerVideoBunny("http://inseguro.example/v.mp4", "x"), /https/);
  const r = await traerVideoBunny("https://nodus.example/clase.mp4", "Clase de prueba");
  assert.equal(r.guid, "99999999-8888-7777-6666-555555555555");
  assert.equal(r.video, `bunny:${r.guid}`);
  assert.match(r.titulo, /^Clase de prueba · [0-9a-z]+$/, "el título lleva una marca para encontrarlo");
  const lista = await videosBunny();
  assert.equal(lista.total, antes + 1);
  assert.deepEqual({ ...lista.videos.find((v) => v.guid === r.guid), subidoMs: 0 }, { guid: r.guid, titulo: r.titulo, estado: "procesando", progreso: 0, segundos: 0, megas: 2.5, subidoMs: 0 });
  await borrarVideoBunny(r.guid);
  assert.equal((await videosBunny()).total, antes);
  await assert.rejects(borrarVideoBunny(r.guid), /no existe/);
  await assert.rejects(borrarVideoBunny("../x"), /no existe/);
});

test("una llave de Bunny equivocada se nota en la lista", async () => {
  const antes = process.env.BUNNY_API_KEY;
  process.env.BUNNY_API_KEY = "otra";
  await assert.rejects(videosBunny(), (e) => e instanceof ErrorAcademia && e.datos.code === "bunny_llave");
  process.env.BUNNY_API_KEY = antes;
});

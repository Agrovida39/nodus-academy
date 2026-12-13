// Fábrica de video de Nodus Academy: arma una clase de punta a punta. Corre en GitHub Actions (.github/workflows/
// fabrica.yml) y no guarda ninguna llave: le pide todo a Nodus con el certificado OIDC de GitHub, y Nodus usa sus
// propias llaves de Magnific, ElevenLabs, OpenAI y Bunny.
//
//   PROYECTO=<id> CLASE=<id> node herramientas/fabrica/armar.mjs
//
// 1. Pide el guion aprobado de la clase.
// 2. Voz de cada escena (Magnific o ElevenLabs) con el tiempo de cada letra. Se guarda en VOZ_CACHE: si el texto de
//    una escena no cambió, no se vuelve a pagar.
// 3. Baja los clips y las fotos reales (https) y arma la pizarra con herramientas/pizarra/render.mjs.
// 4. Revisa que el video no arranque en negro, lo sube a Bunny y avisa a Nodus (o avisa el error).
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { alinear, letrasDePalabras } from "./alinear.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const NODUS = (process.env.NODUS_URL || "https://nodus-academy.netlify.app").replace(/\/$/, "");
const { PROYECTO, CLASE } = process.env;
const TRABAJO = resolve(process.env.TRABAJO || ".fabrica");
const CACHE = resolve(process.env.VOZ_CACHE || join(TRABAJO, "voz-cache"));
const corrida = process.env.GITHUB_RUN_ID || "";

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// ─────────────── Hablar con Nodus ───────────────

let certificado = { valor: "", vence: 0 };
async function token() {
  if (certificado.valor && Date.now() < certificado.vence) return certificado.valor;
  if (process.env.NODUS_FABRICA_TOKEN) return process.env.NODUS_FABRICA_TOKEN; // solo pruebas locales
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: llave } = process.env;
  if (!url || !llave) throw new Error("Sin certificado de GitHub: el flujo necesita «permissions: id-token: write».");
  const r = await fetch(`${url}&audience=nodus-academy-fabrica`, { headers: { authorization: `bearer ${llave}` } });
  if (!r.ok) throw new Error(`GitHub no dio el certificado (${r.status}).`);
  certificado = { valor: (await r.json()).value, vence: Date.now() + 4 * 60_000 };
  return certificado.valor;
}

async function nodus(accion, datos = {}, intentos = 3) {
  for (let k = 1; ; k++) {
    const r = await fetch(`${NODUS}/api/fabrica`, {
      method: "POST",
      headers: { authorization: `Bearer ${await token()}`, "content-type": "application/json" },
      body: JSON.stringify({ accion, ...datos }),
    }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: String(e) }) }));
    const d = await r.json().catch(() => ({}));
    if (r.ok) return d;
    if (k >= intentos || (r.status >= 400 && r.status < 500)) throw new Error(`Nodus (${accion}) respondió ${r.status}: ${d.error ?? ""}`);
    await pausa(2000 * k);
  }
}

async function tiemposDe(mp3) {
  const r = await fetch(`${NODUS}/api/fabrica/tiempos`, { method: "POST", headers: { authorization: `Bearer ${await token()}`, "content-type": "audio/mpeg" }, body: readFileSync(mp3) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Nodus (tiempos) respondió ${r.status}: ${d.error ?? ""}`);
  return d.palabras;
}

// ─────────────── Voz ───────────────

async function vozDe(escena, i, escenas, voz) {
  const huella = createHash("sha256").update(`${voz.proveedor}|${voz.id}|${escena.voz}`).digest("hex").slice(0, 16);
  const mp3 = join(CACHE, `${huella}.mp3`);
  const json = join(CACHE, `${huella}.json`);
  if (existsSync(mp3) && existsSync(json)) return { mp3, json, nueva: false };
  let letras;
  if (voz.proveedor === "elevenlabs") {
    const d = await nodus("voz_elevenlabs", { texto: escena.voz, voz: voz.id, antes: escenas[i - 1]?.voz, despues: escenas[i + 1]?.voz });
    writeFileSync(mp3, Buffer.from(d.audio, "base64"));
    letras = { letras: d.letras, inicio: d.inicio, fin: d.fin };
  } else {
    let url = null;
    if (voz.proveedor === "lucidvoice") url = (await nodus("voz_lucid", { texto: escena.voz, voz: voz.id })).url;
    const tarea = url ? null : (await nodus("voz", { texto: escena.voz, voz: voz.id })).tarea;
    for (let k = 0; k < 90 && !url; k++) {
      await pausa(k < 5 ? 2500 : 4000);
      const e = await nodus("estado_voz", { tarea });
      if (e.estado === "error") throw new Error(`Voz de la escena «${escena.id}»: ${e.detalle}`);
      if (e.estado === "listo") url = e.url;
    }
    if (!url) throw new Error(`La voz de la escena «${escena.id}» no estuvo lista a tiempo.`);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`No pude bajar la voz de «${escena.id}» (${r.status}).`);
    writeFileSync(mp3, Buffer.from(await r.arrayBuffer()));
    // El guion manda: las palabras escritas toman el tiempo de lo que se oye.
    letras = letrasDePalabras(escena.voz, alinear(escena.voz, await tiemposDe(mp3)).palabras);
  }
  writeFileSync(json, JSON.stringify({ huella, texto: escena.voz, ...letras }));
  return { mp3, json, nueva: true };
}

async function enParalelo(lista, n, fn) {
  const out = [];
  let k = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, lista.length) }, async () => {
      while (k < lista.length) {
        const i = k++;
        out[i] = await fn(lista[i], i);
      }
    }),
  );
  return out;
}

// ─────────────── Bunny (TUS) ───────────────

async function subir(archivo, s) {
  const tam = statSync(archivo).size;
  const b64 = (x) => Buffer.from(x).toString("base64");
  const firma = { AuthorizationSignature: s.signature, AuthorizationExpire: String(s.expire), VideoId: s.videoId, LibraryId: String(s.libraryId), "Tus-Resumable": "1.0.0" };
  const r = await fetch(s.endpoint, { method: "POST", headers: { ...firma, "Upload-Length": String(tam), "Upload-Metadata": `filetype ${b64("video/mp4")},title ${b64(s.titulo)}` } });
  if (r.status !== 201) throw new Error(`Bunny no abrió la subida (${r.status}).`);
  const destino = new URL(r.headers.get("location"), s.endpoint).href;
  const TROZO = 32 * 1024 * 1024;
  for (let desde = 0; desde < tam; ) {
    const hasta = Math.min(tam, desde + TROZO);
    const trozo = await new Promise((ok, mal) => {
      const partes = [];
      createReadStream(archivo, { start: desde, end: hasta - 1 })
        .on("data", (c) => partes.push(c))
        .on("end", () => ok(Buffer.concat(partes)))
        .on("error", mal);
    });
    const p = await fetch(destino, { method: "PATCH", headers: { ...firma, "Upload-Offset": String(desde), "Content-Type": "application/offset+octet-stream" }, body: trozo });
    if (p.status !== 204) throw new Error(`Bunny cortó la subida en ${desde} bytes (${p.status}).`);
    desde = Number(p.headers.get("upload-offset")) || hasta;
    console.log(`  subida ${Math.round((desde / tam) * 100)} %`);
  }
}

// ─────────────── Video ───────────────

const duracion = (f) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout.trim());

/** Brillo medio (0-255) del primer cuadro: ningún video de Nodus arranca en negro. */
function brilloPrimerCuadro(f) {
  const r = spawnSync("ffmpeg", ["-v", "info", "-i", f, "-frames:v", "1", "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG", "-f", "null", "-"], { encoding: "utf8" });
  return Number(/YAVG=([\d.]+)/.exec(r.stderr + r.stdout)?.[1] ?? 0);
}

async function bajarClip(url, destino) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status}`);
  const n = Number(r.headers.get("content-length") || 0);
  if (n > 300 * 1024 * 1024) throw new Error("pesa más de 300 MB");
  writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
}

/** Baja una foto real (JPG, PNG o WebP, hasta 25 MB) y devuelve el nombre con que quedó. */
async function bajarFoto(url, carpeta, id) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > 25 * 1024 * 1024) throw new Error("pesa más de 25 MB");
  // Se mira el contenido, no la extensión del enlace.
  const ext = b[0] === 0xff && b[1] === 0xd8 ? "jpg" : b.subarray(1, 4).toString() === "PNG" ? "png" : b.subarray(8, 12).toString() === "WEBP" ? "webp" : null;
  if (!ext) throw new Error("no es una foto JPG, PNG o WebP");
  writeFileSync(join(carpeta, `${id}.${ext}`), b);
  return `${id}.${ext}`;
}

async function armar() {
  if (!PROYECTO || !CLASE) throw new Error("Faltan PROYECTO y CLASE.");
  mkdirSync(CACHE, { recursive: true });
  const voces = join(TRABAJO, "voz");
  const recursos = join(TRABAJO, "recursos");
  mkdirSync(voces, { recursive: true });
  mkdirSync(recursos, { recursive: true });

  const c = await nodus("clase", { proyecto: PROYECTO, clase: CLASE });
  console.log(`Clase ${c.clase} · «${c.titulo}» · ${c.escenas.length} escenas · voz ${c.voz.nombre} (${c.voz.proveedor})`);

  // Voz: 3 escenas a la vez.
  const hechas = await enParalelo(c.escenas, 3, async (e, i) => {
    const v = await vozDe(e, i, c.escenas, c.voz);
    console.log(`  voz ${e.id}: ${v.nueva ? "nueva" : "ya estaba"} (${duracion(v.mp3).toFixed(1)} s)`);
    return v;
  });
  for (const [i, e] of c.escenas.entries()) {
    writeFileSync(join(voces, `${e.id}.mp3`), readFileSync(hechas[i].mp3));
    writeFileSync(join(voces, `${e.id}.json`), readFileSync(hechas[i].json));
  }

  // Clips y fotos reales: los https se bajan; uno que no se puede bajar sale como tarjeta.
  const escenas = [];
  for (const e of c.escenas) {
    if (e.tipo !== "clip" && e.tipo !== "foto") {
      escenas.push(e);
      continue;
    }
    const { archivo, ...resto } = e;
    if (typeof archivo === "string" && /^https:\/\//.test(archivo)) {
      try {
        if (e.tipo === "foto") escenas.push({ ...resto, archivo: await bajarFoto(archivo, recursos, e.id) });
        else {
          await bajarClip(archivo, join(recursos, `${e.id}.mp4`));
          escenas.push({ ...resto, archivo: `${e.id}.mp4` });
        }
        continue;
      } catch (x) {
        console.warn(`  ${e.tipo} ${e.id}: no se pudo bajar (${x.message}); va como tarjeta.`);
      }
    }
    escenas.push(resto);
  }
  const leccion = join(TRABAJO, "leccion.json");
  writeFileSync(leccion, JSON.stringify({ curso: c.curso, titulo: c.titulo, escenas }));

  const salida = join(TRABAJO, `clase-${c.clase}.mp4`);
  const r = spawnSync(process.execPath, [join(AQUI, "../pizarra/render.mjs"), leccion, voces, recursos, salida], { stdio: "inherit" });
  if (r.status !== 0) throw new Error(`La pizarra falló (salió con ${r.status}).`);

  const brillo = brilloPrimerCuadro(salida);
  if (brillo < 20) throw new Error(`El video arranca casi en negro (brillo ${brillo.toFixed(0)}).`);
  const segundos = duracion(salida);
  console.log(`Video: ${segundos.toFixed(1)} s · primer cuadro con brillo ${brillo.toFixed(0)}`);

  const titulo = `${c.curso} · ${c.titulo}`;
  const s = await nodus("subida", { titulo });
  await subir(salida, { ...s.subida, titulo });
  await nodus("resultado", { proyecto: c.proyecto, clase: c.clase, estado: "listo", video: s.video, segundos, detalle: `Armado en ${Math.round(process.uptime() / 60)} min.` });
  console.log(`Listo: ${s.video}`);
}

armar().catch(async (e) => {
  console.error(e);
  if (PROYECTO && CLASE) await nodus("resultado", { proyecto: PROYECTO, clase: CLASE, estado: "error", detalle: `${String(e.message || e).slice(0, 400)}${corrida ? ` (corrida ${corrida})` : ""}` }, 2).catch(() => {});
  process.exit(1);
});

// Arma el video de una clase «pizarra narrada»: la pizarra (pizarra.html) se pinta cuadro por cuadro con el tiempo de
// cada palabra de la voz, los clips reales entran a pantalla completa y al final se une todo con la voz en un MP4.
//
//   node herramientas/pizarra/render.mjs <leccion.json> <carpeta de la voz> <carpeta de recursos> <salida.mp4> [--muestras]
//   En la lección, "formato": "vertical" arma el video en 9:16 (1080×1920), con capturas de celular que se desplazan solas.
//
// <carpeta de recursos>: donde están los clips que nombra la lección (los de stock no se suben al repositorio).
// --muestras: además guarda una imagen de cada escena (a los tres cuartos), para revisar sin ver todo el video.
// --solo-muestras: solo esas imágenes, sin armar el video (para ajustar el diseño rápido).
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AQUI = dirname(fileURLToPath(import.meta.url));
const FPS = 30;

const [, , archivo, carpetaVoz, recursos, salida, ...resto] = process.argv;
if (!salida) {
  console.error("Uso: node render.mjs <leccion.json> <voz/> <recursos/> <salida.mp4> [--muestras]");
  process.exit(1);
}
const muestras = resto.includes("--muestras") || resto.includes("--solo-muestras");
const soloMuestras = resto.includes("--solo-muestras");
// --muestra-en=0.97: en qué punto de cada escena se toma la muestra (por defecto, a los tres cuartos).
const muestraEn = Number(resto.find((a) => a.startsWith("--muestra-en="))?.split("=")[1]) || 0.75;
const leccion = JSON.parse(readFileSync(resolve(archivo), "utf8"));
// «formato»: "vertical" arma el video en 9:16 (1080×1920) para el celular y los Reels; por defecto, 16:9 (1920×1080).
const V = leccion.formato === "vertical";
const [ANCHO, ALTO] = V ? [720, 1280] : [1280, 720];
const trabajo = join(dirname(resolve(salida)), ".pizarra-trabajo");
rmSync(trabajo, { recursive: true, force: true });
mkdirSync(trabajo, { recursive: true });

const duracion = (f) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout.trim());
const ffmpeg = (args) => {
  const r = spawnSync("ffmpeg", ["-y", "-v", "error", ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
};

// 1. Línea de tiempo: cada escena dura lo que dura su voz, con un respiro antes y después.
let inicio = 0;
const escenas = leccion.escenas.map((e, n) => {
  const t = JSON.parse(readFileSync(join(carpetaVoz, `${e.id}.json`), "utf8"));
  const audio = duracion(join(carpetaVoz, `${e.id}.mp3`));
  const t0 = n === 0 ? 0.5 : 0.35;
  // «pausa»: segundos de más al final de la escena, para que un dibujo nombrado al final alcance a terminarse.
  let dur = t0 + audio + (n === leccion.escenas.length - 1 ? 1.6 : 0.7) + (Number(e.pausa) || 0);
  // Palabras con su tiempo (inicio de la primera letra y fin de la última).
  const palabras = [];
  let actual = null;
  t.letras.forEach((c, i) => {
    if (/\s/.test(c)) {
      if (actual) palabras.push(actual);
      actual = null;
    } else if (!actual) actual = { p: c, i: t.inicio[i], f: t.fin[i] };
    else {
      actual.p += c;
      actual.f = t.fin[i];
    }
  });
  if (actual) palabras.push(actual);
  const esc = { ...e, inicio, dur, voz: { t0, texto: t.texto, inicio: t.inicio, palabras } };
  // Un clip sin archivo (o que no está en la carpeta de recursos) sale como tarjeta con su rótulo.
  const fuente = e.tipo === "clip" && typeof e.archivo === "string" && e.archivo ? join(recursos, e.archivo) : null;
  if (fuente && !existsSync(fuente)) console.warn(`  ${e.id}: no encontré el clip ${e.archivo}; va como tarjeta.`);
  if (fuente && existsSync(fuente)) {
    esc.dur = dur = Math.min(Math.max(dur, 4.5), duracion(fuente));
    const dir = join(trabajo, `clip-${e.id}`);
    mkdirSync(dir);
    ffmpeg(["-i", fuente, "-t", String(dur + 0.2), "-vf", `${V ? "scale=1080:1920:force_original_aspect_ratio=decrease:flags=lanczos,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x0c0a1e" : "scale=1920:1080:flags=lanczos"},fps=${FPS}`, "-q:v", "3", join(dir, "%04d.jpg")]);
    esc.cuadros = readdirSync(dir).sort().map((f) => pathToFileURL(join(dir, f)).href);
  }
  // Una foto real: la pizarra la carga desde la carpeta de recursos.
  if (e.tipo === "foto" && typeof e.archivo === "string" && e.archivo) {
    const f = join(recursos, e.archivo);
    if (existsSync(f)) esc.imagen = pathToFileURL(f).href;
    else console.warn(`  ${e.id}: no encontré la foto ${e.archivo}; va como tarjeta.`);
  }
  inicio += dur;
  return esc;
});
const total = inicio;
console.log(`Clase: ${leccion.titulo} · ${escenas.length} escenas · ${total.toFixed(1)} s`);

// 2. Voz: cada escena en su lugar, con el volumen parejo.
const entradas = escenas.flatMap((e) => ["-i", join(carpetaVoz, `${e.id}.mp3`)]);
const filtros = escenas.map((e, k) => `[${k}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${Math.round(e.voz.t0 * 1000)}:all=1,apad=whole_dur=${e.dur.toFixed(3)}[a${k}]`);
const audio = join(trabajo, "voz.m4a");
if (!soloMuestras) ffmpeg([...entradas, "-filter_complex", `${filtros.join(";")};${escenas.map((_, k) => `[a${k}]`).join("")}concat=n=${escenas.length}:v=0:a=1,loudnorm=I=-16:TP=-1.5:LRA=11[voz]`, "-map", "[voz]", "-c:a", "aac", "-b:a", "160k", audio]);

// 3. Pizarra cuadro por cuadro, directo al codificador.
const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 1.5 });
const errores = [];
pagina.on("pageerror", (e) => errores.push(String(e)));
pagina.on("console", (m) => m.type() === "warning" && errores.push(m.text()));
await pagina.goto(pathToFileURL(join(AQUI, "pizarra.html")).href);
await pagina.evaluate((d) => window.cargar(d), {
  curso: leccion.curso,
  vertical: V,
  titulo: leccion.titulo,
  escenas,
  iconos: pathToFileURL(resolve(AQUI, "../../public/iconos")).href,
  disponibles: readdirSync(resolve(AQUI, "../../public/iconos")).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)),
  // Una lección puede traer su propia marca (por ejemplo, el logo de la plataforma que explica), relativa a la lección.
  marca: pathToFileURL(leccion.marca ? resolve(dirname(resolve(archivo)), leccion.marca) : resolve(AQUI, "../../public/brand/nodus-academy-ia.webp")).href,
  recursos: pathToFileURL(resolve(recursos)).href,
  // «sello»: el logo de la marca, pequeño, en una esquina de todo el video (en lugar de la marca de Nodus).
  sello: leccion.sello ? pathToFileURL(resolve(dirname(resolve(archivo)), leccion.sello)).href : null,
  // «agua»: el logo de Nodus como marca de agua tenue en la otra esquina (true = el logo de Nodus; o una ruta propia).
  agua: leccion.agua ? pathToFileURL(leccion.agua === true ? resolve(AQUI, "../../public/brand/nodus-academy-ia.webp") : resolve(dirname(resolve(archivo)), leccion.agua)).href : null,
});

if (soloMuestras) {
  for (const f of [0, ...[...new Set(escenas.map((e) => Math.floor((e.inicio + e.dur * muestraEn) * FPS)))]]) {
    await pagina.evaluate((t) => window.pintar(t), f / FPS);
    await pagina.screenshot({ path: join(dirname(resolve(salida)), `muestra-${String(f).padStart(4, "0")}.png`) });
  }
  await navegador.close();
  if (errores.length) console.warn("Avisos de la pizarra:", errores);
  rmSync(trabajo, { recursive: true, force: true });
  console.log("Muestras listas.");
  process.exit(0);
}

// La pizarra se arma por tramos de 20 s que quedan guardados aparte: si el proceso se corta, al volver a correr el
// mismo comando retoma desde el primer tramo que falte (los tramos se atan a la lección y a la voz con una huella).
const video = join(trabajo, "pizarra.mp4");
const cuadros = Math.ceil(total * FPS);
const mitades = new Set(escenas.map((e) => Math.floor((e.inicio + e.dur * muestraEn) * FPS)));
const huella = createHash("sha1").update(readFileSync(resolve(archivo))).update(String(total)).update(String(ANCHO)).digest("hex").slice(0, 12);
const partes = join(dirname(resolve(salida)), `.pizarra-partes-${huella}`);
mkdirSync(partes, { recursive: true });
const TRAMO = FPS * 20;
const lista = [];
for (let a = 0; a < cuadros; a += TRAMO) {
  const parte = join(partes, `parte-${String(a / TRAMO).padStart(3, "0")}.mp4`);
  lista.push(parte);
  if (existsSync(parte)) continue;
  const tmp = `${parte}.tmp.mp4`;
  const cod = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", tmp], { stdio: ["pipe", "inherit", "inherit"] });
  for (let f = a; f < Math.min(cuadros, a + TRAMO); f++) {
    await pagina.evaluate((t) => window.pintar(t), f / FPS);
    const img = await pagina.screenshot({ type: "jpeg", quality: 92 });
    if (!cod.stdin.write(img)) await new Promise((r) => cod.stdin.once("drain", r));
    if (muestras && (f === 0 || mitades.has(f))) await pagina.screenshot({ path: join(dirname(resolve(salida)), `muestra-${String(f).padStart(4, "0")}.png`) });
    if (f % (FPS * 10) === 0) process.stdout.write(`  ${Math.round((f / cuadros) * 100)} %\n`);
  }
  cod.stdin.end();
  await new Promise((r, x) => cod.on("close", (c) => (c === 0 ? r() : x(new Error(`ffmpeg salió con ${c}`)))));
  renameSync(tmp, parte);
}
writeFileSync(join(trabajo, "partes.txt"), lista.map((p) => `file '${p}'`).join("\n"));
ffmpeg(["-f", "concat", "-safe", "0", "-i", join(trabajo, "partes.txt"), "-c", "copy", video]);
await navegador.close();
if (errores.length) console.warn("Avisos de la pizarra:", errores);

// 4. Unir imagen y voz.
ffmpeg(["-i", video, "-i", audio, "-c:v", "copy", "-c:a", "copy", "-shortest", "-movflags", "+faststart", resolve(salida)]);
rmSync(trabajo, { recursive: true, force: true });
rmSync(partes, { recursive: true, force: true });
console.log(`Listo: ${resolve(salida)} (${duracion(resolve(salida)).toFixed(1)} s)`);

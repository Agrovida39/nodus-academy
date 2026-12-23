// Voz de la clase con ElevenLabs, escena por escena, con el tiempo exacto de cada letra (para que la pizarra muestre
// cada cosa justo cuando se nombra y para los subtítulos). Guarda cada escena una vez: si el texto no cambió, no se
// vuelve a pagar. La llave de ElevenLabs no va aquí: va en ELEVENLABS_API_KEY (o la pone el proxy de la sesión).
//
//   node herramientas/pizarra/voz.mjs lecciones/prompt-4-partes.json salida/
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { letrasEscritas, paraVoz } from "../../src/server/pronunciacion.ts";

const [, , archivo, carpeta] = process.argv;
if (!archivo || !carpeta) {
  console.error("Uso: node voz.mjs <leccion.json> <carpeta de salida>");
  process.exit(1);
}
const leccion = JSON.parse(readFileSync(resolve(archivo), "utf8"));
mkdirSync(carpeta, { recursive: true });

const total = leccion.escenas.reduce((n, e) => n + e.voz.length, 0);
console.log(`Voz: ${leccion.voz.nombre} · ${total} caracteres en ${leccion.escenas.length} escenas`);

let gastados = 0;
for (const [i, e] of leccion.escenas.entries()) {
  const huella = createHash("sha256").update(`${leccion.voz.id}|${leccion.voz.modelo}|${paraVoz(e.voz)}`).digest("hex").slice(0, 12);
  const mp3 = join(carpeta, `${e.id}.mp3`);
  const tiempos = join(carpeta, `${e.id}.json`);
  if (existsSync(tiempos) && JSON.parse(readFileSync(tiempos, "utf8")).huella === huella && existsSync(mp3)) {
    console.log(`  ${e.id}: ya estaba`);
    continue;
  }
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${leccion.voz.id}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "content-type": "application/json", "xi-api-key": process.env.ELEVENLABS_API_KEY || "la-pone-el-proxy" },
    body: JSON.stringify({
      text: paraVoz(e.voz),
      model_id: leccion.voz.modelo,
      // El texto de al lado mantiene el tono parejo entre escenas.
      previous_text: leccion.escenas[i - 1] && paraVoz(leccion.escenas[i - 1].voz),
      next_text: leccion.escenas[i + 1] && paraVoz(leccion.escenas[i + 1].voz),
      voice_settings: { stability: 0.55, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true },
    }),
  });
  if (!res.ok) {
    console.error(`  ${e.id}: ElevenLabs respondió ${res.status}: ${(await res.text()).slice(0, 300)}`);
    process.exit(1);
  }
  const d = await res.json();
  writeFileSync(mp3, Buffer.from(d.audio_base64, "base64"));
  const a = d.alignment;
  writeFileSync(tiempos, JSON.stringify({ huella, texto: e.voz, letras: letrasEscritas(a.characters, e.voz), inicio: a.character_start_times_seconds, fin: a.character_end_times_seconds }));
  gastados += e.voz.length;
  console.log(`  ${e.id}: ${e.voz.length} caracteres · ${a.character_end_times_seconds.at(-1).toFixed(1)} s`);
}
console.log(`Listo. Caracteres cobrados en esta corrida: ${gastados}`);

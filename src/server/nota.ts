// Notas de voz para los guiones (regla 70/30): la persona cuenta en 2 o 3 minutos lo que sabe de un tema y Nodus IA
// arma la clase con eso. Aquí solo se transcribe (Whisper de OpenAI, ≈ US$0,006 por minuto); la nota se guarda en el
// proyecto desde estudio.ts.
import OpenAI, { toFile } from "openai";
import { ErrorAcademia } from "./reglas.ts";

/** Lo que Whisper acepta, por tipo de archivo. Las notas de WhatsApp (.opus) son Ogg. */
const EXTENSION: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/opus": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/flac": "flac",
};
export const MAX_NOTA = 12_000_000;

/** El tipo de audio sin parámetros («audio/webm;codecs=opus» → «audio/webm»), o null si no sirve. */
export function tipoAudio(tipo: string): string | null {
  const t = tipo.toLowerCase().split(";")[0].trim();
  return EXTENSION[t] ? t : null;
}

/** El texto de una nota de voz y cuánto dura. */
export async function transcribir(audio: Buffer, tipo: string, cliente?: Pick<OpenAI, "audio">): Promise<{ texto: string; segundos: number }> {
  const t = tipoAudio(tipo);
  if (!t) throw new ErrorAcademia("Esa nota de voz no tiene un formato que se pueda transcribir (sirven m4a, mp3, ogg/opus, webm y wav).");
  if (audio.length < 1000) throw new ErrorAcademia("La nota de voz está vacía.");
  if (audio.length > MAX_NOTA) throw new ErrorAcademia("La nota de voz pesa más de 12 MB: pártela en notas más cortas.");
  const oa = cliente ?? new OpenAI({ apiKey: (process.env.OPENAI_API_KEY || "").replace(/\s+/g, ""), timeout: 50_000, maxRetries: 1 });
  const r = (await oa.audio.transcriptions.create({
    file: await toFile(audio, `nota.${EXTENSION[t]}`, { type: t }),
    model: "whisper-1",
    language: "es",
    response_format: "verbose_json",
    // Palabras que Whisper suele escribir mal en estas notas.
    prompt: "Nodus Academy, INNOVA, CRM, ERP, WhatsApp, flipping, coliving, prompts, ChatGPT, Claude.",
  })) as unknown as { text?: string; duration?: number };
  const texto = String(r.text ?? "").trim();
  if (!texto) throw new ErrorAcademia("No se entendió nada en la nota de voz: grábala de nuevo, más cerca del micrófono.");
  return { texto, segundos: Math.round(Number(r.duration ?? 0)) };
}

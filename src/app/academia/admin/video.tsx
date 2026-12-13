"use client";

// Campo de video del editor de cursos: subir el archivo directo a Bunny (con barra de avance) o pegar un enlace de
// YouTube o Vimeo. El archivo va del navegador a Bunny sin pasar por nuestro servidor; el servidor solo firma la
// subida. Después se consulta a Bunny hasta que el video queda procesado y se llena la duración sola.
import { useEffect, useRef, useState } from "react";
import { Upload } from "tus-js-client";
import { api } from "@/lib/nodus";

type Estado = { estado: "subiendo" | "procesando" | "listo" | "error"; progreso: number; segundos: number };
type Preparado = { video: string; subida: { endpoint: string; libraryId: string; videoId: string; expire: number; signature: string } };

const campo = "w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-base text-white outline-none placeholder:text-white/35 focus:border-cian";
const guidDe = (v: string) => /^bunny:([0-9a-f-]{36})$/i.exec(v)?.[1] ?? null;
const mensaje = (e: unknown) => (e instanceof Error ? e.message : "No se pudo subir el video.");

export function CampoVideo({ id, valor, titulo, conectado, cambiar, duracion }: { id: string; valor: string; titulo: string; conectado: boolean; cambiar: (video: string) => void; duracion: (minutos: number) => void }) {
  const [subida, setSubida] = useState<number | null>(null);
  const [estado, setEstado] = useState<Estado | null>(null);
  const [falla, setFalla] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const guid = guidDe(valor);
  const duracionRef = useRef(duracion);
  duracionRef.current = duracion;

  // Mientras Bunny procesa, se pregunta cada 5 segundos.
  useEffect(() => {
    if (!guid || subida !== null) return;
    let vivo = true;
    let espera: ReturnType<typeof setTimeout>;
    const revisar = async () => {
      try {
        const r = await api<{ estados: Record<string, Estado> }>(`admin/videos?ids=${guid}`);
        const e = r.estados[guid] ?? null;
        if (!vivo) return;
        setEstado(e);
        if (e?.estado === "listo") {
          if (e.segundos > 0) duracionRef.current(Math.max(1, Math.round(e.segundos / 60)));
          return;
        }
        if (e?.estado === "error") return;
      } catch {
        // Si falla la consulta se reintenta en la siguiente vuelta.
      }
      if (vivo) espera = setTimeout(revisar, 5000);
    };
    revisar();
    return () => {
      vivo = false;
      clearTimeout(espera);
    };
  }, [guid, subida]);

  // No cerrar la pestaña con una subida a medias.
  useEffect(() => {
    if (subida === null) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [subida]);

  async function subir(f: File) {
    setFalla(null);
    setEstado(null);
    setSubida(0);
    try {
      const p = await api<Preparado>("admin/videos", { cuerpo: { accion: "subir", titulo: titulo || f.name } });
      await new Promise<void>((listo, mal) => {
        const u = new Upload(f, {
          endpoint: p.subida.endpoint,
          retryDelays: [0, 3000, 5000, 10000, 20000],
          chunkSize: 50 * 1024 * 1024,
          headers: { AuthorizationSignature: p.subida.signature, AuthorizationExpire: String(p.subida.expire), VideoId: p.subida.videoId, LibraryId: p.subida.libraryId },
          metadata: { filetype: f.type, title: titulo || f.name },
          onProgress: (enviado, total) => setSubida(total ? Math.round((enviado / total) * 100) : 0),
          onSuccess: () => listo(),
          onError: (e) => mal(e),
        });
        u.start();
      });
      cambiar(p.video);
    } catch (e) {
      setFalla(mensaje(e));
    } finally {
      setSubida(null);
      if (archivo.current) archivo.current.value = "";
    }
  }

  const elegir = (
    <input
      ref={archivo}
      type="file"
      accept="video/*"
      className="hidden"
      aria-label={`Archivo del video ${titulo}`}
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) subir(f);
      }}
    />
  );

  if (subida !== null)
    return (
      <div className="grid gap-1 text-xs font-bold text-white/70" data-testid="subiendo">
        Subiendo a Bunny… {subida}%
        <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
          <div className="fondo-marca h-full transition-all" style={{ width: `${subida}%` }} />
        </div>
        <span className="font-normal text-white/50">No cierres esta pestaña.</span>
      </div>
    );

  if (guid)
    return (
      <div className="grid gap-1 text-xs font-bold text-white/70">
        Video
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="estado-video"
            className={`rounded-full border px-3 py-2 text-sm ${estado?.estado === "listo" ? "border-emerald-300/50 text-emerald-200" : estado?.estado === "error" ? "border-rose-300/50 text-rose-200" : "border-amber-300/50 text-amber-200"}`}
          >
            {!estado ? "Consultando…" : estado.estado === "listo" ? "Subido y listo ✓" : estado.estado === "error" ? "Bunny no pudo procesarlo: súbelo de nuevo" : `Procesando en Bunny${estado.progreso ? ` ${estado.progreso}%` : "…"}`}
          </span>
          {conectado && (
            <button onClick={() => archivo.current?.click()} className="rounded-xl border border-white/15 px-3 py-2 text-sm text-white/80">
              Cambiar archivo
            </button>
          )}
          <button onClick={() => cambiar("")} className="rounded-xl border border-white/15 px-3 py-2 text-sm text-white/60">
            Usar un enlace
          </button>
        </div>
        {elegir}
        {falla && <span className="text-rose-200">{falla}</span>}
      </div>
    );

  return (
    <div className="grid gap-1 text-xs font-bold text-white/70">
      <label htmlFor={`enlace-${id}`}>{conectado ? "Video (súbelo o pega un enlace)" : "Enlace del video"}</label>
      <div className="flex gap-2">
        {conectado && (
          <button onClick={() => archivo.current?.click()} className="fondo-marca shrink-0 rounded-xl px-3 py-2.5 text-sm font-extrabold text-white">
            Subir video
          </button>
        )}
        <input id={`enlace-${id}`} className={campo} value={valor} onChange={(e) => cambiar(e.target.value)} placeholder="https://youtu.be/…" />
      </div>
      {elegir}
      {falla && <span className="text-rose-200">{falla}</span>}
    </div>
  );
}

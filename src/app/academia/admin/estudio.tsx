"use client";

// Nodus IA: el chat del súper admin para crear cursos de principio a fin. Cada curso es un proyecto con su memoria,
// su pensum y el guion de cada clase; la conversación queda guardada en el servidor. Lo que cuesta dinero o aprueba
// algo sale como tarjeta y solo se hace con «Sí, hazlo». El servidor vuelve a comprobar todo; esta pantalla no decide.
import Image from "next/image";
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, apiFlujo, ErrorApi } from "@/lib/nodus";
import { EnInnova } from "./innova";

type Llamada = { id: string; function: { name: string; arguments: string }; confirmar?: boolean };
type Mensaje = { id: string; rol: "user" | "assistant" | "tool"; texto: string; llamadas?: Llamada[]; llamadaId?: string; herramienta?: string; ok?: boolean; adjuntos?: string[] };
type ProyectoLista = { id: string; titulo: string; modulos: number; clases: number; cursoId: string | null };
type Clase = { enInnova?: string | null; id: string; modulo: string; titulo: string; estado: string; escenas: number; avisos: string[]; video: string | null; detalle?: string; filtro: { nota: number; pasa: boolean; vigente: boolean } | null; practica: { preguntas: number; vigentes: boolean; acierto: number | null; respuestas: number; rehacer: boolean } | null };
type Proyecto = { id: string; titulo: string; contexto: string; voz: { proveedor: string; id: string; nombre: string }; cursoId: string | null; pensum: { modulos: { titulo: string; clases: { id: string }[] }[] } | null; clases: Clase[] };
type Vista = { proyectos: ProyectoLista[]; proyecto: Proyecto; mensajes: Mensaje[]; conIa: boolean };
type Evento = { t: "text"; v: string } | { t: "tool"; name: string } | { t: "done"; mensaje: { texto: string; llamadas: Llamada[] } } | { t: "error"; message: string };
type Tarjeta = { llamada: Llamada; resumen: string; costo: string; resto: Llamada[] };
type Adjunto = { tipo: "imagen" | "pdf" | "audio"; nombre: string; datos: string };
const ICONO_ADJUNTO = { imagen: "🖼", pdf: "📄", audio: "🎙" };
// Por la extensión, cuando el celular no dice el tipo del audio (pasa con las notas .opus de WhatsApp).
const TIPO_AUDIO: Record<string, string> = { m4a: "audio/mp4", mp3: "audio/mpeg", ogg: "audio/ogg", opus: "audio/ogg", oga: "audio/ogg", webm: "audio/webm", wav: "audio/wav" };
const MAX_NOTA = 3_000_000;
const MAX_GRABACION = 8 * 60_000;

const ACCION: Record<string, string> = {
  proyectos: "Revisó los proyectos",
  ver_proyecto: "Revisó el proyecto",
  crear_proyecto: "Creó un proyecto",
  guardar_contexto: "Actualizó la memoria",
  guardar_pensum: "Guardó el pensum",
  ver_guion: "Leyó un guion",
  guardar_guion: "Guardó un guion",
  revisar_guion: "Revisó un guion",
  crear_preguntas: "Creó las preguntas de práctica",
  crear_imagen: "Creó una ilustración",
  aprendizaje: "Revisó cuánto se aprende",
  aprobar_guion: "Aprobó un guion",
  elegir_voz: "Cambió la voz",
  crear_curso_borrador: "Actualizó el curso en borrador",
  armar_clase: "Mandó una clase a la fábrica",
  publicar_en_innova: "Publicó una clase en INNOVA",
  quitar_de_innova: "Quitó una clase de INNOVA",
  cursos: "Revisó los cursos",
  curso: "Revisó un curso",
  conexiones: "Revisó las conexiones",
};
const ESTADO_CLASE: Record<string, string> = { "sin guion": "text-white/40", guion: "text-amber-200", aprobado: "text-cian", en_fabrica: "text-violet-200", listo: "text-emerald-200", error: "text-rose-200" };
const SUGERENCIAS = ["Armemos un curso nuevo", "Propón el pensum de este curso", "Escribe el guion de la clase de bienvenida", "¿Cómo va este proyecto?", "Revisa las conexiones"];
const mensajeDe = (e: unknown) => (e instanceof ErrorApi || e instanceof Error ? e.message : "Algo salió mal. Intenta de nuevo.");

/** Markdown mínimo: títulos, listas, **negrita** y `código`. */
function Texto({ texto }: { texto: string }) {
  const enLinea = (t: string): ReactNode[] =>
    t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
      p.startsWith("**") && p.endsWith("**") ? (
        <strong key={i} className="font-bold text-white">
          {p.slice(2, -2)}
        </strong>
      ) : p.startsWith("`") && p.endsWith("`") ? (
        <code key={i} className="rounded bg-white/10 px-1 text-[0.9em]">
          {p.slice(1, -1)}
        </code>
      ) : (
        <Fragment key={i}>{p}</Fragment>
      ),
    );
  return (
    <div className="space-y-1.5 text-[15px] leading-relaxed text-white/90">
      {texto.split("\n").map((l, i) => {
        const h = /^#{1,4}\s+(.*)/.exec(l);
        if (h) return <p key={i} className="pt-1 text-base font-bold text-white">{enLinea(h[1])}</p>;
        const li = /^\s*(?:[-*•]|\d+[.)])\s+(.*)/.exec(l);
        if (li) return <p key={i} className="pl-4 -indent-3">• {enLinea(li[1])}</p>;
        return l.trim() ? <p key={i}>{enLinea(l)}</p> : <div key={i} className="h-1" />;
      })}
    </div>
  );
}

async function leerArchivo(f: File): Promise<Adjunto> {
  const comoUrl = (b: Blob) => new Promise<string>((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => mal(new Error("No se pudo leer el archivo."));
    r.readAsDataURL(b);
  });
  const ext = /\.(\w+)$/.exec(f.name)?.[1]?.toLowerCase() ?? "";
  if (f.type.startsWith("audio/") || TIPO_AUDIO[ext]) {
    if (f.size > MAX_NOTA) throw new Error("La nota de voz pesa más de 3 MB: grábala más corta o mándala por enlace.");
    const tipo = TIPO_AUDIO[ext] ?? f.type;
    const datos = (await comoUrl(f)).replace(/^data:[^;,]*/, `data:${tipo}`);
    return { tipo: "audio", nombre: f.name, datos };
  }
  if (f.type === "application/pdf") {
    if (f.size > 3_000_000) throw new Error("El PDF pesa más de 3 MB.");
    return { tipo: "pdf", nombre: f.name, datos: await comoUrl(f) };
  }
  if (!f.type.startsWith("image/")) throw new Error("Solo fotos, un PDF o una nota de voz.");
  // Las fotos se reducen en el navegador a JPG antes de mandarlas.
  const img = await createImageBitmap(f);
  for (const lado of [1600, 1200, 900]) {
    const k = Math.min(1, lado / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const datos = c.toDataURL("image/jpeg", 0.8);
    if (datos.length <= 420_000) return { tipo: "imagen", nombre: f.name.replace(/\.\w+$/, ".jpg"), datos };
  }
  throw new Error("La foto pesa demasiado.");
}

type Reconocedor = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

export function NodusIA() {
  const [vista, setVista] = useState<Vista | null>(null);
  const [proyecto, setProyecto] = useState("general");
  const [lista, setLista] = useState<Mensaje[]>([]);
  const [enVivo, setEnVivo] = useState<{ texto: string; herramientas: string[] } | null>(null);
  const [tarjeta, setTarjeta] = useState<Tarjeta | null>(null);
  const [entrada, setEntrada] = useState("");
  const [adjuntos, setAdjuntos] = useState<Adjunto[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);
  const [oyendo, setOyendo] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const reconocedor = useRef<Reconocedor | null>(null);
  const grabadora = useRef<MediaRecorder | null>(null);
  const [grabando, setGrabando] = useState(0); // segundos grabados (0 = no está grabando)

  const cargar = useCallback(async (p: string) => {
    try {
      const v = await api<Vista>(`admin/ia?proyecto=${encodeURIComponent(p)}`);
      setVista(v);
      setLista(v.mensajes);
    } catch (e) {
      setError(mensajeDe(e));
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- los datos llegan del servidor
    cargar(proyecto);
  }, [cargar, proyecto]);
  /** Publica o quita una clase de la Academia de INNOVA y refresca el panel (sin tocar la conversación). */
  async function enInnova(cuerpo: Record<string, unknown>) {
    const r = await api<{ aviso?: string }>("admin/innova", { cuerpo: { proyecto, ...cuerpo } });
    setVista(await api<Vista>(`admin/ia?proyecto=${encodeURIComponent(proyecto)}`));
    return r;
  }
  // Mientras una clase está en la fábrica, el panel se pone al día solo cada 30 s.
  const enFabrica = Boolean(vista?.proyecto?.clases.some((c) => c.estado === "en_fabrica"));
  useEffect(() => {
    if (!enFabrica || ocupado) return;
    const t = setInterval(() => {
      api<Vista>(`admin/ia?proyecto=${encodeURIComponent(proyecto)}`)
        .then((v) => setVista(v))
        .catch(() => undefined);
    }, 30_000);
    return () => clearInterval(t);
  }, [enFabrica, ocupado, proyecto]);
  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [lista, enVivo, tarjeta]);

  const agregar = (m: Omit<Mensaje, "id">) => setLista((l) => [...l, { ...m, id: `local-${Date.now()}-${Math.random()}` }]);

  /** Una vuelta del modelo; devuelve las herramientas que pidió. */
  async function vueltaIa(cuerpo: Record<string, unknown>): Promise<Llamada[]> {
    let texto = "";
    let llamadas: Llamada[] = [];
    let fallo: string | null = null;
    setEnVivo({ texto: "", herramientas: [] });
    await apiFlujo<Evento>("admin/ia", { proyecto, ...cuerpo }, (e) => {
      if (e.t === "text") {
        texto += e.v;
        setEnVivo((x) => ({ texto, herramientas: x?.herramientas ?? [] }));
      } else if (e.t === "tool") setEnVivo((x) => ({ texto, herramientas: [...(x?.herramientas ?? []), e.name] }));
      else if (e.t === "done") llamadas = e.mensaje.llamadas;
      else if (e.t === "error") fallo = e.message;
    });
    setEnVivo(null);
    if (texto || llamadas.length) agregar({ rol: "assistant", texto, llamadas });
    if (fallo) throw new Error(fallo);
    return llamadas;
  }

  /** Corre las herramientas pedidas; se detiene en la primera que pide confirmación. true = se puede seguir. */
  async function herramientas(llamadas: Llamada[], decision?: { id: string; valor: "si" | "no" }): Promise<boolean> {
    for (let i = 0; i < llamadas.length; i++) {
      const c = llamadas[i];
      const r = await api<{ estado: "confirmar" | "hecho"; ok?: boolean; resultado?: string; resumen?: string; costo?: string }>("admin/ia/herramienta", { cuerpo: { proyecto, llamada: c.id, ...(decision?.id === c.id ? { decision: decision.valor } : {}) } });
      if (r.estado === "confirmar") {
        setTarjeta({ llamada: c, resumen: r.resumen ?? "", costo: r.costo ?? "", resto: llamadas.slice(i + 1) });
        return false;
      }
      agregar({ rol: "tool", texto: r.resultado ?? "", herramienta: c.function.name, ok: r.ok, llamadaId: c.id });
    }
    return true;
  }

  async function conversar(inicial: Record<string, unknown> | null, pendientes: Llamada[] = []) {
    setOcupado(true);
    setError(null);
    try {
      let llamadas = pendientes;
      let cuerpo = inicial;
      for (let paso = 0; paso < 10; paso++) {
        if (cuerpo) llamadas = await vueltaIa(cuerpo);
        if (!llamadas.length) break;
        if (!(await herramientas(llamadas))) return;
        cuerpo = {};
        llamadas = [];
      }
    } catch (e) {
      setEnVivo(null);
      setError(mensajeDe(e));
    } finally {
      setOcupado(false);
      api<Vista>(`admin/ia?proyecto=${encodeURIComponent(proyecto)}`)
        .then((v) => setVista(v))
        .catch(() => undefined);
    }
  }

  async function enviar(texto = entrada) {
    const conNota = adjuntos.some((a) => a.tipo === "audio");
    const t = texto.trim() || (conNota ? "Te mando una nota de voz para el guion." : "");
    if (!t || ocupado) return;
    setEntrada("");
    setTarjeta(null);
    const adj = adjuntos;
    setAdjuntos([]);
    agregar({ rol: "user", texto: t, ...(adj.length ? { adjuntos: adj.map((a) => a.nombre) } : {}) });
    await conversar({ texto: t, ...(adj.length ? { adjuntos: adj } : {}) });
  }

  async function decidir(valor: "si" | "no") {
    if (!tarjeta || ocupado) return;
    const t = tarjeta;
    setTarjeta(null);
    setOcupado(true);
    try {
      if (!(await herramientas([t.llamada, ...t.resto], { id: t.llamada.id, valor }))) return setOcupado(false);
    } catch (e) {
      setOcupado(false);
      return setError(mensajeDe(e));
    }
    await conversar({});
  }

  async function nuevoProyecto() {
    const titulo = window.prompt("Nombre del curso nuevo (puedes cambiarlo después):")?.trim();
    if (!titulo) return;
    try {
      const r = await api<{ id: string }>("admin/ia", { cuerpo: { accion: "crear_proyecto", titulo } });
      setProyecto(r.id);
    } catch (e) {
      setError(mensajeDe(e));
    }
  }

  async function adjuntar(files: FileList | null) {
    setError(null);
    try {
      const nuevos = await Promise.all([...(files ?? [])].slice(0, 3 - adjuntos.length).map(leerArchivo));
      setAdjuntos((a) => [...a, ...nuevos].slice(0, 3));
    } catch (e) {
      setError(mensajeDe(e));
    }
    if (archivo.current) archivo.current.value = "";
  }

  /** Graba una nota de voz en el navegador (hasta 8 minutos) y la deja como adjunto. */
  async function notaDeVoz() {
    if (grabadora.current) return grabadora.current.stop();
    setError(null);
    let flujo: MediaStream;
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setError("No pude usar el micrófono: dale permiso en el navegador.");
    }
    const tipo = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((x) => MediaRecorder.isTypeSupported(x));
    const g = new MediaRecorder(flujo, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32_000 });
    const partes: Blob[] = [];
    const inicio = Date.now();
    const reloj = setInterval(() => {
      const s = Math.floor((Date.now() - inicio) / 1000);
      setGrabando(Math.max(1, s));
      if (Date.now() - inicio >= MAX_GRABACION) g.stop();
    }, 500);
    g.ondataavailable = (e) => e.data.size && partes.push(e.data);
    g.onstop = async () => {
      clearInterval(reloj);
      flujo.getTracks().forEach((x) => x.stop());
      grabadora.current = null;
      setGrabando(0);
      const blob = new Blob(partes, { type: g.mimeType || "audio/webm" });
      if (blob.size < 2000) return setError("La nota quedó vacía: intenta de nuevo.");
      const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
      const hora = new Date().toTimeString().slice(0, 5).replace(":", "");
      try {
        const nota = await leerArchivo(new File([blob], `nota-de-voz-${hora}.${ext}`, { type: blob.type.split(";")[0] }));
        setAdjuntos((a) => [...a, nota].slice(0, 3));
      } catch (e) {
        setError(mensajeDe(e));
      }
    };
    grabadora.current = g;
    setGrabando(1);
    g.start(1000);
  }

  function microfono() {
    if (oyendo) return reconocedor.current?.stop();
    const W = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
    const R = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!R) return setError("Este navegador no deja dictar. Prueba en Chrome.");
    const r = new R();
    r.lang = "es-CO";
    r.interimResults = false;
    r.continuous = true;
    const antes = entrada ? `${entrada.trimEnd()} ` : "";
    let dicho = "";
    r.onresult = (e) => {
      dicho = Array.from(e.results, (x) => x[0].transcript).join(" ");
      setEntrada(antes + dicho);
    };
    r.onend = () => setOyendo(false);
    r.onerror = () => setOyendo(false);
    reconocedor.current = r;
    setOyendo(true);
    r.start();
  }

  const p = vista?.proyecto;
  const vacio = lista.filter((m) => m.rol !== "tool").length === 0 && !enVivo;

  return (
    <div className="mt-6">
      {/* Proyectos de curso */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {vista?.proyectos.map((x) => (
          <button key={x.id} onClick={() => !ocupado && setProyecto(x.id)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold ${x.id === proyecto ? "bg-cian text-noche-900" : "border border-white/15 bg-white/5 text-white/80"}`}>
            {x.titulo}
            {x.clases ? <span className="ml-1.5 font-normal opacity-70">· {x.clases} clases</span> : null}
          </button>
        ))}
        <button onClick={nuevoProyecto} disabled={ocupado} className="whitespace-nowrap rounded-full border border-dashed border-white/30 px-4 py-2 text-sm font-bold text-white/80 disabled:opacity-50">
          + Curso nuevo
        </button>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto]">
        <section className="flex min-h-[60vh] flex-col rounded-3xl border border-white/10 bg-noche-800">
          <header className="flex items-center gap-3 border-b border-white/10 p-4">
            <Image src="/iconos/ia.webp" alt="" width={44} height={44} className="rounded-[22%]" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold tracking-widest text-cian">NODUS IA</p>
              <p className="truncate text-lg font-bold text-white">{p ? p.titulo : "Cargando…"}</p>
            </div>
            <button onClick={() => setPanel((x) => !x)} className="rounded-full border border-white/15 px-3 py-1.5 text-sm text-white/80 lg:hidden">
              {panel ? "Ocultar" : "Ver proyecto"}
            </button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto p-4" style={{ maxHeight: "65vh" }}>
            {vacio && (
              <div className="py-8 text-center">
                <Image src="/iconos/ia.webp" alt="" width={84} height={84} className="mx-auto rounded-[22%]" />
                <p className="mt-4 text-2xl font-bold text-white">¿Qué curso armamos hoy?</p>
                <p className="mx-auto mt-2 max-w-md text-sm text-white/60">Cuéntame la idea: para quién es, qué va a lograr y en cuánto tiempo. Yo propongo el pensum, escribo los guiones en el molde de Nodus y los mando a la fábrica cuando los apruebes.</p>
                {vista && !vista.conIa && <p className="mx-auto mt-4 max-w-md rounded-2xl border border-amber-300/40 bg-amber-300/10 p-3 text-sm text-amber-100">Falta OPENAI_API_KEY en Netlify (la misma llave de INNOVA). Mírala en la pestaña Conexiones.</p>}
              </div>
            )}
            {lista.map((m) =>
              m.rol === "user" ? (
                <div key={m.id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-cian/15 px-4 py-3 text-[15px] text-white">
                  <p className="whitespace-pre-wrap">{m.texto}</p>
                  {m.adjuntos?.length ? <p className="mt-1 text-xs text-white/60">📎 {m.adjuntos.join(", ")}</p> : null}
                </div>
              ) : m.rol === "assistant" ? (
                m.texto ? (
                  <div key={m.id} className="max-w-[92%]">
                    <Texto texto={m.texto} />
                  </div>
                ) : null
              ) : (
                <p key={m.id} className={`text-xs font-bold ${m.ok === false ? "text-rose-200" : "text-emerald-200"}`} title={m.texto}>
                  {m.ok === false ? "✕" : "✓"} {ACCION[m.herramienta ?? ""] ?? m.herramienta}
                  {m.ok === false && m.texto ? <span className="font-normal text-white/60"> — {m.texto.slice(0, 160)}</span> : null}
                </p>
              ),
            )}
            {enVivo && (
              <div className="max-w-[92%]">
                {enVivo.texto ? <Texto texto={enVivo.texto} /> : <p className="animate-pulse text-sm text-white/50">Pensando…</p>}
                {enVivo.herramientas.map((h, i) => (
                  <p key={i} className="mt-1 animate-pulse text-xs font-bold text-cian">
                    ⚙ {ACCION[h] ?? h}…
                  </p>
                ))}
              </div>
            )}
            {tarjeta && (
              <div className="max-w-md rounded-2xl border border-cian/40 bg-cian/10 p-4">
                <p className="text-xs font-bold tracking-widest text-cian">CONFIRMA</p>
                <p className="mt-1 text-[15px] text-white">{tarjeta.resumen}</p>
                <p className="mt-2 text-sm text-white/70">Costo: {tarjeta.costo}</p>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => decidir("si")} className="rounded-full bg-cian px-5 py-2 text-sm font-bold text-noche-900">
                    Sí, hazlo
                  </button>
                  <button onClick={() => decidir("no")} className="rounded-full border border-white/20 px-5 py-2 text-sm font-bold text-white/80">
                    No
                  </button>
                </div>
              </div>
            )}
            <div ref={fin} />
          </div>

          {error && <p className="mx-4 mb-2 rounded-xl border border-rose-300/40 bg-rose-300/10 px-3 py-2 text-sm text-rose-100">{error}</p>}

          {vacio && (
            <div className="flex flex-wrap gap-2 px-4 pb-3">
              {SUGERENCIAS.map((s) => (
                <button key={s} onClick={() => enviar(s)} disabled={ocupado} className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-sm text-white/80 hover:border-cian disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
          )}

          <div className="border-t border-white/10 p-3">
            {adjuntos.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {adjuntos.map((a, i) => (
                  <span key={i} className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-white/80">
                    {ICONO_ADJUNTO[a.tipo]} {a.nombre}
                    <button onClick={() => setAdjuntos((x) => x.filter((_, k) => k !== i))} className="ml-2 text-white/50" aria-label="Quitar">
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}
            <textarea
              value={entrada}
              onChange={(e) => setEntrada(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  enviar();
                }
              }}
              rows={2}
              placeholder="Escribe, dicta o graba una nota de voz con lo que sabes del tema…"
              className="w-full resize-none rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-base text-white outline-none placeholder:text-white/35 focus:border-cian"
            />
            <div className="mt-2 flex items-center gap-2">
              <input ref={archivo} type="file" accept="image/*,application/pdf,audio/*,.opus,.ogg,.m4a" multiple hidden onChange={(e) => adjuntar(e.target.files)} />
              <button onClick={() => archivo.current?.click()} disabled={ocupado || adjuntos.length >= 3} className="grid h-11 w-11 place-items-center rounded-full border border-white/15 text-xl text-white/80 disabled:opacity-40" aria-label="Adjuntar foto, PDF o nota de voz">
                +
              </button>
              <button onClick={microfono} className={`grid h-11 w-11 place-items-center rounded-full border text-lg ${oyendo ? "animate-pulse border-rose-300 bg-rose-300/20" : "border-white/15 text-white/80"}`} aria-label={oyendo ? "Dejar de dictar" : "Dictar"}>
                🎙
              </button>
              <button
                onClick={notaDeVoz}
                disabled={ocupado || (!grabando && adjuntos.length >= 3)}
                className={`flex h-11 items-center gap-2 rounded-full border px-3 text-sm font-bold disabled:opacity-40 ${grabando ? "border-rose-300 bg-rose-300/20 text-rose-100" : "border-white/15 text-white/80"}`}
                aria-label={grabando ? "Terminar la nota de voz" : "Grabar una nota de voz"}
              >
                <span className={`h-3 w-3 rounded-full bg-rose-400 ${grabando ? "animate-pulse" : ""}`} />
                {grabando ? `Terminar ${Math.floor(grabando / 60)}:${String(grabando % 60).padStart(2, "0")}` : "Nota de voz"}
              </button>
              <button onClick={() => enviar()} disabled={ocupado || Boolean(grabando) || (!entrada.trim() && !adjuntos.some((a) => a.tipo === "audio"))} className="ml-auto rounded-full bg-cian px-5 py-2.5 text-sm font-bold text-noche-900 disabled:opacity-40">
                {ocupado ? "Trabajando…" : "Preguntar a Nodus IA"}
              </button>
            </div>
          </div>
        </section>

        {/* El proyecto: memoria, voz, pensum y estado de cada clase */}
        {p && (
          <aside className={`${panel ? "block" : "hidden"} w-full space-y-4 rounded-3xl border border-white/10 bg-noche-800 p-4 lg:block lg:w-80`}>
            <div>
              <p className="text-xs font-bold tracking-widest text-white/50">MEMORIA</p>
              <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap text-sm text-white/80">{p.contexto || "Todavía vacía: cuéntale a Nodus IA de qué es el curso."}</p>
            </div>
            <div>
              <p className="text-xs font-bold tracking-widest text-white/50">VOZ</p>
              <p className="mt-1 text-sm text-white/80">{p.voz.nombre}</p>
            </div>
            {p.cursoId && (
              <p className="text-sm text-white/70">
                Curso en la academia: <span className="font-bold text-white">borrador {p.cursoId.slice(0, 6)}…</span> (pestaña Cursos)
              </p>
            )}
            <div>
              <p className="text-xs font-bold tracking-widest text-white/50">PENSUM</p>
              {!p.pensum && <p className="mt-1 text-sm text-white/60">Sin pensum todavía.</p>}
              {p.pensum?.modulos.map((m, i) => (
                <div key={i} className="mt-3">
                  <p className="text-sm font-bold text-white">
                    {i + 1}. {m.titulo}
                  </p>
                  {p.clases
                    .filter((c) => c.modulo === m.titulo)
                    .map((c) => (
                      <div key={c.id} className="mt-1 pl-3 text-sm">
                        <span className="text-white/80">{c.titulo}</span> <span className={`text-xs font-bold ${ESTADO_CLASE[c.estado] ?? "text-white/50"}`}>· {c.estado.replace("_", " ")}</span>
                        {c.avisos.length > 0 && <p className="text-xs text-amber-200/80">⚠ {c.avisos.length} aviso(s) del molde</p>}
                        {c.filtro && (
                          <p className={`text-xs ${!c.filtro.vigente ? "text-white/45" : c.filtro.pasa ? "text-emerald-200/90" : "text-rose-200/90"}`}>
                            Filtro anti-relleno: {c.filtro.nota}/100 {!c.filtro.vigente ? "· el guion cambió, falta revisarlo" : c.filtro.pasa ? "✓" : "✗ no pasa"}
                          </p>
                        )}
                        {c.practica && (
                          <p className={`text-xs ${c.practica.rehacer ? "text-rose-200/90" : !c.practica.vigentes ? "text-white/45" : "text-cyan-200/80"}`}>
                            Preguntas de práctica: {c.practica.preguntas}
                            {!c.practica.vigentes ? " · el guion cambió, hay que crearlas otra vez" : ""}
                            {c.practica.acierto !== null ? ` · aciertan ${c.practica.acierto} % a la primera (${c.practica.respuestas} respuestas)` : ""}
                            {c.practica.rehacer ? " · ✗ no se está entendiendo: rehacer" : ""}
                          </p>
                        )}
                        {c.estado === "error" && c.detalle && <p className="text-xs text-rose-200/80">✖ {c.detalle}</p>}
                        {c.estado === "en_fabrica" && <p className="text-xs text-violet-200/70">Armándose: tarda entre 5 y 15 minutos.</p>}
                        {c.enInnova !== undefined && <EnInnova clase={c} publicada={c.enInnova} enviar={enInnova} />}
                      </div>
                    ))}
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

"use client";

// Preguntas de práctica al terminar cada clase y «Repaso de hoy»: el estudiante recuerda de memoria lo que vio y cada
// pregunta le vuelve con días de separación (2, 7, 21 y 60 si la acierta; al día siguiente si la falla). La respuesta
// correcta la tiene el servidor: aquí solo se muestra lo que él devuelve.
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { api, type Practica, type PreguntaPractica, type Repaso, type ResultadoPractica } from "@/lib/nodus";

type Resultado = ResultadoPractica["results"][number];
const boton = "rounded-xl px-5 py-3 font-extrabold disabled:cursor-not-allowed disabled:opacity-50";
const mensaje = (e: unknown) => (e instanceof Error ? e.message : "Algo salió mal. Intenta de nuevo.");

function cuando(ms: number) {
  const dias = Math.round((ms - Date.now()) / 86_400_000);
  if (dias <= 0) return "hoy";
  if (dias === 1) return "mañana";
  return `en ${dias} días`;
}

function Pregunta({ p, n, elegida, elegir, resultado }: { p: PreguntaPractica; n?: number; elegida: number | undefined; elegir: (i: number) => void; resultado?: Resultado }) {
  return (
    <fieldset className="mt-4" disabled={Boolean(resultado)}>
      <legend className="font-bold leading-snug">
        {n ? `${n}. ` : ""}
        {p.question}
      </legend>
      <div className="mt-2 grid gap-2">
        {p.options.map((o, i) => {
          const bien = resultado && i === resultado.answer;
          const mal = resultado && i === elegida && !resultado.correct;
          return (
            <label key={i} className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-sm ${bien ? "border-emerald-300/60 bg-emerald-300/10" : mal ? "border-rose-300/60 bg-rose-300/10" : elegida === i ? "border-cian bg-white/10" : "border-white/15 bg-white/5 hover:border-white/30"}`}>
              <input type="radio" name={p.id} checked={elegida === i} onChange={() => elegir(i)} className="mt-0.5 accent-cyan-300" />
              <span>{o}</span>
            </label>
          );
        })}
      </div>
      {resultado && (
        <p className={`mt-2 text-sm ${resultado.correct ? "text-emerald-200" : "text-rose-200"}`}>
          <b>{resultado.correct ? "✓ Correcto." : "✗ No es esa."}</b> {resultado.explanation}
        </p>
      )}
    </fieldset>
  );
}

/** Debajo del video de una clase: 3 preguntas para fijar lo que se vio. */
export function PracticaClase({ cursoId, leccionId, falloSesion }: { cursoId: string; leccionId: string; falloSesion: (e: unknown) => void }) {
  const [practica, setPractica] = useState<Practica | null>(null);
  const [elegidas, setElegidas] = useState<Record<string, number>>({});
  const [resultado, setResultado] = useState<ResultadoPractica | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    api<Practica>(`academia/cursos/${cursoId}?practica=${encodeURIComponent(leccionId)}`)
      .then((p) => vivo && setPractica(p))
      .catch(() => vivo && setPractica(null));
    return () => {
      vivo = false;
    };
  }, [cursoId, leccionId]);

  if (!practica || practica.questions.length === 0) return null;

  async function enviar() {
    setOcupado(true);
    setError(null);
    try {
      setResultado(await api<ResultadoPractica>(`academia/cursos/${cursoId}`, { cuerpo: { action: "practica", lessonId: leccionId, answers: Object.entries(elegidas).map(([id, option]) => ({ id, option })) } }));
    } catch (e) {
      falloSesion(e);
      setError(mensaje(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="mt-4 rounded-2xl border border-white/10 bg-noche-800 p-4">
      <div className="flex items-center gap-3">
        <Image src="/iconos/laboratorio.webp" alt="" width={44} height={44} className="shrink-0" style={{ width: 44, height: 44 }} />
        <div>
          <p className="font-extrabold">Pon a prueba lo que aprendiste</p>
          <p className="text-xs text-white/65">Responder de memoria es lo que más ayuda a no olvidarlo. Te volverán en repasos cortos.</p>
        </div>
      </div>
      {practica.answered && !resultado ? (
        <p className="mt-3 text-sm text-emerald-200">Ya la practicaste ✓{practica.nextReviewMs ? ` · tu próximo repaso de esta clase es ${cuando(practica.nextReviewMs)}.` : ""}</p>
      ) : (
        <>
          {practica.questions.map((p, i) => (
            <Pregunta key={p.id} p={p} n={i + 1} elegida={elegidas[p.id]} elegir={(o) => setElegidas((x) => ({ ...x, [p.id]: o }))} resultado={resultado?.results.find((r) => r.id === p.id)} />
          ))}
          {error && <p className="mt-3 text-sm font-semibold text-rose-200">{error}</p>}
          {resultado ? (
            <p className="mt-4 rounded-xl bg-white/5 px-4 py-3 text-sm font-bold">
              Acertaste {resultado.score} de {resultado.total}. Te las vuelvo a preguntar {cuando(resultado.nextReviewMs)}.
            </p>
          ) : (
            <button disabled={ocupado || Object.keys(elegidas).length < practica.questions.length} onClick={enviar} className={`${boton} fondo-marca mt-4`}>
              Revisar mis respuestas
            </button>
          )}
        </>
      )}
    </section>
  );
}

/** En «Mis cursos»: las preguntas que tocan hoy, una por una. */
export function RepasoDeHoy({ falloSesion }: { falloSesion: (e: unknown) => void }) {
  const [repaso, setRepaso] = useState<Repaso | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [i, setI] = useState(0);
  const [elegida, setElegida] = useState<number | undefined>(undefined);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [aciertos, setAciertos] = useState(0);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(() => {
    api<Repaso>("academia/repaso")
      .then(setRepaso)
      .catch(() => setRepaso(null));
  }, []);
  useEffect(cargar, [cargar]);

  if (!repaso || repaso.pending === 0) return null;
  const p = repaso.questions[i];

  async function responder() {
    if (!p || elegida === undefined) return;
    setOcupado(true);
    try {
      const r = await api<ResultadoPractica>(`academia/cursos/${p.courseId}`, { cuerpo: { action: "practica", lessonId: p.lessonId, answers: [{ id: p.id, option: elegida }] } });
      setResultado(r.results[0] ?? null);
      if (r.results[0]?.correct) setAciertos((n) => n + 1);
    } catch (e) {
      falloSesion(e);
    } finally {
      setOcupado(false);
    }
  }

  function siguiente() {
    setResultado(null);
    setElegida(undefined);
    setI((n) => n + 1);
  }

  return (
    <section className="mt-6 rounded-2xl border border-cian/30 bg-noche-800 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Image src="/iconos/laboratorio.webp" alt="" width={48} height={48} className="shrink-0" style={{ width: 48, height: 48 }} />
          <div>
            <p className="font-extrabold">Repaso de hoy</p>
            <p className="text-xs text-white/65">
              {repaso.pending} {repaso.pending === 1 ? "pregunta" : "preguntas"} de lo que ya viste · 2 minutos
            </p>
          </div>
        </div>
        {!abierto && (
          <button onClick={() => setAbierto(true)} className={`${boton} fondo-marca py-2 text-sm`}>
            Empezar
          </button>
        )}
      </div>
      {abierto &&
        (p ? (
          <>
            <p className="mt-3 text-xs font-bold text-white/55">
              {i + 1} de {repaso.questions.length} · {p.course} · {p.lesson}
            </p>
            <Pregunta p={p} elegida={elegida} elegir={setElegida} resultado={resultado ?? undefined} />
            {resultado ? (
              <button onClick={siguiente} className={`${boton} mt-4 border border-white/20 bg-white/5 py-2 text-sm`}>
                {i + 1 < repaso.questions.length ? "Siguiente" : "Terminar"}
              </button>
            ) : (
              <button disabled={ocupado || elegida === undefined} onClick={responder} className={`${boton} fondo-marca mt-4 py-2 text-sm`}>
                Responder
              </button>
            )}
          </>
        ) : (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-bold text-emerald-200">
              Listo: {aciertos} de {repaso.questions.length} bien. Las que fallaste vuelven mañana.
            </p>
            <button
              onClick={() => {
                setAbierto(false);
                setI(0);
                setAciertos(0);
                cargar();
              }}
              className="text-sm font-semibold text-white/70 underline underline-offset-4"
            >
              Cerrar
            </button>
          </div>
        ))}
    </section>
  );
}

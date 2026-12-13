"use client";

// Estado de los servicios de la fábrica de cursos. Las llaves se ponen en Netlify (Site configuration → Environment
// variables); aquí solo se ve si están y si responden. Ninguna llave sale del servidor.
import { useCallback, useEffect, useState } from "react";
import { api, ErrorApi } from "@/lib/nodus";

type Conexion = { id: string; nombre: string; para: string; variable: string; estado: "ok" | "falta" | "error"; detalle: string };
type Vista = { conexiones: Conexion[]; consumoIa: { mes: string; tokensEntrada: number; tokensSalida: number; vueltas: number; imagenes?: number } };

const COLOR = { ok: "border-emerald-300/50 text-emerald-200", falta: "border-amber-300/50 text-amber-200", error: "border-rose-300/50 text-rose-200" };
const TEXTO = { ok: "Conectado", falta: "Falta", error: "Falla" };

export function Conexiones() {
  const [v, setV] = useState<Vista | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setV(await api<Vista>("admin/conexiones"));
    } catch (e) {
      setError(e instanceof ErrorApi || e instanceof Error ? e.message : "No se pudo revisar.");
    } finally {
      setCargando(false);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- los datos llegan del servidor
    cargar();
  }, [cargar]);

  return (
    <div className="mt-6">
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm text-white/60">Las llaves se ponen en Netlify → Site configuration → Environment variables, y se vuelve a publicar el sitio. Aquí nunca se muestran.</p>
        <button onClick={cargar} disabled={cargando} className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-bold text-white/80 disabled:opacity-50">
          {cargando ? "Revisando…" : "Revisar de nuevo"}
        </button>
      </div>
      {error && <p className="mt-4 rounded-xl border border-rose-300/40 bg-rose-300/10 px-3 py-2 text-sm text-rose-100">{error}</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {v?.conexiones.map((c) => (
          <div key={c.id} className="rounded-2xl border border-white/10 bg-noche-800 p-4">
            <div className="flex items-center gap-2">
              <p className="flex-1 text-lg font-bold text-white">{c.nombre}</p>
              <span className={`rounded-full border px-3 py-0.5 text-xs font-bold ${COLOR[c.estado]}`}>{TEXTO[c.estado]}</span>
            </div>
            <p className="mt-1 text-sm text-white/60">{c.para}</p>
            <p className="mt-2 text-sm text-white/85">{c.detalle}</p>
            <p className="mt-2 font-mono text-xs text-white/40">{c.variable}</p>
          </div>
        ))}
      </div>
      {v && (
        <div className="mt-4 rounded-2xl border border-white/10 bg-noche-800 p-4 text-sm text-white/80">
          <p className="font-bold text-white">Consumo de Nodus IA en {v.consumoIa.mes}</p>
          <p className="mt-1">
            {v.consumoIa.vueltas.toLocaleString("es-CO")} respuestas · {v.consumoIa.tokensEntrada.toLocaleString("es-CO")} tokens de entrada · {v.consumoIa.tokensSalida.toLocaleString("es-CO")} de salida{v.consumoIa.imagenes ? ` · ${v.consumoIa.imagenes} ilustraciones` : ""}
          </p>
        </div>
      )}
    </div>
  );
}

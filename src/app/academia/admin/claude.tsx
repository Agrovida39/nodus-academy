"use client";

// Llaves del conector de Claude: con una llave, Claude revisa y prueba la academia en vivo (base de datos, Bunny,
// pagos y cursos). La llave completa se ve una sola vez; aquí solo quedan su nombre y sus últimos 4 caracteres.
import { useCallback, useEffect, useState } from "react";
import { api, ErrorApi } from "@/lib/nodus";

type Llave = { id: string; nombre: string; final: string; creadaMs: number; usadaMs: number | null; revocadaMs: number | null };

const fecha = (ms: number) => new Date(ms).toLocaleString("es-CO", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const mensaje = (e: unknown) => (e instanceof ErrorApi || e instanceof Error ? e.message : "Algo salió mal. Intenta de nuevo.");

export function LlavesClaude() {
  const [llaves, setLlaves] = useState<Llave[] | null>(null);
  const [nombre, setNombre] = useState("Claude");
  const [nueva, setNueva] = useState<string | null>(null);
  const [copiada, setCopiada] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setLlaves((await api<{ llaves: Llave[] }>("admin/llaves")).llaves);
    } catch (e) {
      setError(mensaje(e));
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- los datos llegan del servidor
    cargar();
  }, [cargar]);

  async function crear() {
    setOcupado(true);
    setError(null);
    setCopiada(false);
    try {
      const r = await api<{ llave: string }>("admin/llaves", { cuerpo: { accion: "crear", nombre } });
      setNueva(r.llave);
      await cargar();
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setOcupado(false);
    }
  }

  async function revocar(l: Llave) {
    if (!window.confirm(`¿Revocar la llave «${l.nombre}» (…${l.final})? Claude deja de entrar con ella de inmediato.`)) return;
    setError(null);
    try {
      await api("admin/llaves", { cuerpo: { accion: "revocar", id: l.id } });
      await cargar();
    } catch (e) {
      setError(mensaje(e));
    }
  }

  async function copiar() {
    if (!nueva) return;
    await navigator.clipboard.writeText(nueva).catch(() => undefined);
    setCopiada(true);
  }

  const activas = (llaves ?? []).filter((l) => !l.revocadaMs);

  return (
    <section className="mt-6">
      <h2 className="text-lg font-extrabold">Conector de Claude</h2>
      <p className="mt-1 max-w-2xl text-sm text-white/65">
        Con una llave, Claude revisa la academia en vivo: la base de datos, Bunny, los pagos y los cursos. Puede crear cursos en borrador, pero solo publica cuando tú se lo confirmas. Copia la llave en el formulario seguro que te abre Claude, nunca en el chat.
      </p>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl border border-rose-300/40 bg-rose-300/10 px-4 py-3 text-sm font-semibold text-rose-100">
          {error}
        </p>
      )}

      {nueva ? (
        <div data-testid="llave-nueva" className="mt-5 rounded-2xl border border-emerald-300/40 bg-emerald-300/10 p-4">
          <p className="text-sm font-bold text-emerald-100">Llave creada. Cópiala ahora: no se vuelve a mostrar.</p>
          <p className="mt-3 break-all rounded-xl bg-black/30 px-3 py-2.5 font-mono text-sm">{nueva}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={copiar} className="fondo-marca rounded-xl px-5 py-2.5 font-extrabold">
              {copiada ? "Copiada ✓" : "Copiar llave"}
            </button>
            <button onClick={() => setNueva(null)} className="rounded-xl border border-white/20 px-5 py-2.5 font-bold text-white/80">
              Ya la guardé
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap items-end gap-2">
          <label className="block min-w-[220px] flex-1 sm:max-w-xs">
            <span className="text-xs font-bold text-white/60">Nombre de la llave</span>
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} className="mt-1 w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-base text-white outline-none focus:border-cian" />
          </label>
          <button onClick={crear} disabled={ocupado} className="fondo-marca rounded-xl px-5 py-2.5 font-extrabold disabled:opacity-60">
            {ocupado ? "Creando…" : "Crear llave"}
          </button>
        </div>
      )}

      <h3 className="mt-8 text-sm font-extrabold text-white/80">
        {activas.length} {activas.length === 1 ? "llave activa" : "llaves activas"}
      </h3>
      {!llaves && !error && <p className="mt-3 text-sm text-white/60">Cargando…</p>}
      <ul className="mt-3 space-y-2">
        {(llaves ?? []).map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-noche-800 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">
                {l.nombre} <span className="font-mono text-xs text-white/50">…{l.final}</span>
              </p>
              <p className="text-xs text-white/55">
                Creada {fecha(l.creadaMs)} · {l.usadaMs ? `usada ${fecha(l.usadaMs)}` : "sin usar"}
              </p>
            </div>
            {l.revocadaMs ? (
              <span className="rounded-full border border-white/25 px-3 py-1 text-xs font-bold text-white/55">Revocada</span>
            ) : (
              <button onClick={() => revocar(l)} className="rounded-xl border border-rose-300/50 px-4 py-2 text-sm font-bold text-rose-200">
                Revocar
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

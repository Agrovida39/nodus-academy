"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { CURSOS, INGRESO_MINIMO, RECARGAS, RUTAS, type Curso, leccionesCurso, pesos, precioCurso } from "@/lib/academia";

type Movimiento = { id: number; tipo: "recarga" | "compra"; detalle: string; valor: number };
type Estado = {
  ingreso: boolean;
  saldo: number;
  modulos: Record<string, number[]>;
  kits: string[];
  movimientos: Movimiento[];
};

const VACIO: Estado = { ingreso: false, saldo: 0, modulos: {}, kits: [], movimientos: [] };
const LLAVE = "nodus-academia-demo";
const BANCOS = ["Bancolombia", "Davivienda", "Banco de Bogotá", "BBVA", "Nequi", "Daviplata"];

function Icono({ nombre, tam = 64 }: { nombre: string; tam?: number }) {
  return <Image src={`/iconos/${nombre}.webp`} alt="" width={tam} height={tam} className="shrink-0 rounded-2xl" style={{ width: tam, height: tam }} />;
}

const pagadoDe = (e: Estado, c: Curso) => (e.modulos[c.slug] ?? []).length;
const cursoCompleto = (e: Estado, c: Curso) => pagadoDe(e, c) === c.modulos.length && (!c.kit || e.kits.includes(c.slug));
const faltaCurso = (e: Estado, c: Curso) =>
  c.modulos.reduce((s, m, i) => s + ((e.modulos[c.slug] ?? []).includes(i) ? 0 : m.precio), 0) + (c.kit && !e.kits.includes(c.slug) ? c.kit.precio : 0);

export default function PanelEstudiante() {
  const [e, setE] = useState<Estado>(VACIO);
  const [listo, setListo] = useState(false);
  const [vista, setVista] = useState<"inicio" | "cursos" | "wallet">("inicio");
  const [curso, setCurso] = useState<string | null>(null);
  const [recarga, setRecarga] = useState<number | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; malo?: boolean } | null>(null);
  const [falta, setFalta] = useState(0);

  useEffect(() => {
    try {
      const guardado = localStorage.getItem(LLAVE);
      if (guardado) setE(JSON.parse(guardado));
    } catch {}
    setListo(true);
  }, []);
  useEffect(() => {
    if (listo) localStorage.setItem(LLAVE, JSON.stringify(e));
  }, [e, listo]);

  if (!listo) return <main className="mx-auto max-w-5xl px-4 py-16 text-white/60">Cargando…</main>;

  const acreditar = (valor: number) => {
    setE((p) => ({
      ...p,
      ingreso: true,
      saldo: p.saldo + valor,
      movimientos: [{ id: Date.now(), tipo: "recarga", detalle: "Recarga PSE · InnovaPay", valor }, ...p.movimientos],
    }));
    setRecarga(null);
    setAviso({ texto: `Recarga aprobada: ${pesos(valor)} en tu wallet.` });
  };

  const comprar = (c: Curso, indices: number[], kit: boolean) => {
    const valor = indices.reduce((s, i) => s + c.modulos[i].precio, 0) + (kit && c.kit ? c.kit.precio : 0);
    if (valor > e.saldo) {
      setFalta(valor - e.saldo);
      setRecarga(sugerida(valor - e.saldo));
      return;
    }
    const detalle =
      indices.length === c.modulos.length
        ? `${c.titulo} · curso completo${kit ? " con kit" : ""}`
        : [...indices.map((i) => `${c.titulo} · módulo ${i + 1}`), ...(kit && c.kit ? [c.kit.nombre] : [])].join(" + ");
    setE((p) => ({
      ...p,
      saldo: p.saldo - valor,
      modulos: { ...p.modulos, [c.slug]: [...(p.modulos[c.slug] ?? []), ...indices].sort((a, b) => a - b) },
      kits: kit ? [...p.kits, c.slug] : p.kits,
      movimientos: [{ id: Date.now(), tipo: "compra", detalle, valor: -valor }, ...p.movimientos],
    }));
    setAviso({ texto: `Listo: se desbloqueó ${detalle}.` });
  };

  const reiniciar = () => {
    setE(VACIO);
    setCurso(null);
    setVista("inicio");
    setAviso(null);
  };

  const seleccionado = CURSOS.find((c) => c.slug === curso) ?? null;
  const misCursos = CURSOS.filter((c) => pagadoDe(e, c) > 0);

  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 pt-6">
      {!e.ingreso ? (
        <Ingreso onElegir={(v) => { setFalta(0); setRecarga(v); }} />
      ) : (
        <>
          {/* Wallet siempre visible */}
          <section className="fondo-marca flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <Icono nombre="wallet" tam={64} />
              <div>
                <p className="text-sm font-bold text-white/85">Saldo de tu wallet</p>
                <p className="text-4xl font-black" data-testid="saldo">{pesos(e.saldo)}</p>
              </div>
            </div>
            <button onClick={() => { setFalta(0); setRecarga(RECARGAS[1]); }} className="rounded-xl bg-white px-6 py-3 font-extrabold text-noche-900 hover:bg-white/90">
              Recargar
            </button>
          </section>

          {aviso && (
            <p
              role="status"
              className={`mt-3 rounded-xl border px-4 py-3 text-sm font-semibold ${aviso.malo ? "border-rose-300/40 bg-rose-300/10 text-rose-200" : "border-emerald-300/40 bg-emerald-300/10 text-emerald-200"}`}
            >
              {aviso.texto}
            </p>
          )}

          {seleccionado ? (
            <DetalleCurso c={seleccionado} e={e} volver={() => setCurso(null)} comprar={comprar} />
          ) : (
            <>
              <div className="mt-5 flex gap-1.5 overflow-x-auto">
                {(["inicio", "cursos", "wallet"] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => setVista(v)}
                    className={`whitespace-nowrap rounded-full px-5 py-2.5 text-sm font-bold ${vista === v ? "bg-white text-noche-900" : "border border-white/15 bg-white/5 text-white/80"}`}
                  >
                    {v === "inicio" ? "Mis cursos" : v === "cursos" ? "Todos los cursos" : "Movimientos"}
                  </button>
                ))}
              </div>

              {vista === "inicio" && (
                <section className="mt-6">
                  {misCursos.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/25 p-8 text-center">
                      <p className="text-lg font-extrabold">Todavía no tienes cursos</p>
                      <p className="mt-1 text-sm text-white/70">Tienes {pesos(e.saldo)} para empezar.</p>
                      <button onClick={() => setVista("cursos")} className="fondo-marca mt-4 rounded-xl px-6 py-3 font-bold">Ver los cursos</button>
                    </div>
                  ) : (
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {misCursos.map((c) => (
                        <li key={c.slug}>
                          <button onClick={() => { setAviso(null); setCurso(c.slug); }} className="flex w-full items-center gap-4 rounded-2xl border border-white/10 bg-noche-800 p-4 text-left hover:border-cian/50">
                            <Icono nombre={c.icono} />
                            <div className="min-w-0 flex-1">
                              <p className="font-extrabold leading-snug">{c.titulo}</p>
                              <p className="mt-1 text-xs text-white/65">{pagadoDe(e, c)} de {c.modulos.length} módulos desbloqueados</p>
                              <div className="mt-2 h-2 rounded-full bg-white/10">
                                <div className="fondo-marca h-2 rounded-full" style={{ width: `${(pagadoDe(e, c) / c.modulos.length) * 100}%` }} />
                              </div>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {vista === "cursos" &&
                RUTAS.map((ruta) => (
                  <section key={ruta} className="mt-6">
                    <h2 className="text-xs font-bold uppercase tracking-[.18em] text-white/60">{ruta}</h2>
                    <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                      {CURSOS.filter((c) => c.ruta === ruta).map((c) => (
                        <li key={c.slug}>
                          <button onClick={() => { setAviso(null); setCurso(c.slug); }} className="flex w-full items-center gap-4 rounded-2xl border border-white/10 bg-noche-800 p-4 text-left hover:border-cian/50">
                            <Icono nombre={c.icono} />
                            <div className="min-w-0 flex-1">
                              <p className="font-extrabold leading-snug">{c.titulo}</p>
                              <p className="mt-1 text-xs text-white/65">{c.modulos.length} módulos · {leccionesCurso(c)} lecciones{c.kit ? " · con kit" : ""}</p>
                              <p className="mt-1.5 font-black text-cian">
                                {cursoCompleto(e, c) ? "Curso desbloqueado" : pagadoDe(e, c) > 0 ? `Te falta ${pesos(faltaCurso(e, c))}` : pesos(precioCurso(c))}
                              </p>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}

              {vista === "wallet" && (
                <section className="mt-6">
                  <ul className="space-y-2">
                    {e.movimientos.map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-noche-800 px-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold">{m.detalle}</p>
                          <p className="text-xs text-white/55">{m.tipo === "recarga" ? "Recarga" : "Compra"}</p>
                        </div>
                        <p className={`shrink-0 font-black ${m.valor > 0 ? "text-emerald-300" : "text-white"}`}>
                          {m.valor > 0 ? "+ " : "− "}
                          {pesos(Math.abs(m.valor))}
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}

          <button onClick={reiniciar} className="mt-10 text-sm font-semibold text-white/50 underline underline-offset-4 hover:text-white/80">
            Reiniciar la demostración
          </button>
        </>
      )}

      {recarga !== null && (
        <PagoPSE
          inicial={recarga}
          minimo={e.ingreso ? RECARGAS[0] : INGRESO_MINIMO}
          falta={falta}
          cerrar={() => setRecarga(null)}
          rechazar={() => {
            setRecarga(null);
            setAviso({ texto: "Pago rechazado: no se cargó nada. Puedes intentar de nuevo.", malo: true });
          }}
          aprobar={acreditar}
        />
      )}
    </main>
  );
}

function sugerida(falta: number) {
  return RECARGAS.find((r) => r >= falta) ?? Math.ceil(falta / 50000) * 50000;
}

function Ingreso({ onElegir }: { onElegir: (v: number) => void }) {
  return (
    <section className="mx-auto max-w-xl py-8 text-center">
      <div className="flex justify-center"><Icono nombre="wallet" tam={112} /></div>
      <h1 className="mt-6 text-3xl font-black leading-tight sm:text-4xl">Carga tu wallet para entrar</h1>
      <p className="mt-3 text-white/75">
        Tu primera carga es de mínimo <b className="text-white">{pesos(INGRESO_MINIMO)}</b>. Queda completa como saldo para pagar los cursos que escojas.
      </p>
      <div className="mt-6 grid grid-cols-3 gap-2">
        {[200000, 300000, 500000].map((v) => (
          <button key={v} onClick={() => onElegir(v)} className="rounded-2xl border border-cian/40 bg-cian/10 px-2 py-4 text-lg font-black text-cian hover:bg-cian/20">
            {pesos(v)}
          </button>
        ))}
      </div>
      <p className="mt-4 text-xs text-white/50">Pago por PSE con InnovaPay · en esta demostración el pago es simulado</p>
    </section>
  );
}

function PagoPSE({ inicial, minimo, falta, cerrar, rechazar, aprobar }: { inicial: number; minimo: number; falta: number; cerrar: () => void; rechazar: () => void; aprobar: (v: number) => void }) {
  const opciones = Array.from(new Set([...RECARGAS, inicial])).filter((r) => r >= minimo).sort((a, b) => a - b);
  const [valor, setValor] = useState(inicial);
  const [banco, setBanco] = useState("");
  const [paso, setPaso] = useState<"datos" | "banco">("datos");

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Recargar la wallet">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-noche-800 p-5 sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black">{paso === "datos" ? "Recargar la wallet" : "Tu banco"}</h2>
          <button onClick={cerrar} aria-label="Cerrar" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-xl font-bold">×</button>
        </div>

        {paso === "datos" ? (
          <>
            {falta > 0 && (
              <p className="mt-4 rounded-xl border border-magenta/40 bg-magenta/10 px-4 py-3 text-sm font-semibold text-white">
                Tu saldo no alcanza: te faltan <b>{pesos(falta)}</b>. Recarga y vuelve a desbloquear.
              </p>
            )}
            <p className="mt-4 text-sm font-bold text-white/70">¿Cuánto quieres recargar?</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {opciones.map((r) => (
                <button key={r} onClick={() => setValor(r)} className={`rounded-xl px-2 py-3 text-sm font-extrabold ${valor === r ? "fondo-marca text-white" : "border border-white/15 bg-white/5 text-white/85"}`}>
                  {pesos(r)}
                </button>
              ))}
            </div>
            <label className="mt-4 block text-sm font-bold text-white/70" htmlFor="banco">Tu banco</label>
            <select id="banco" value={banco} onChange={(ev) => setBanco(ev.target.value)} className="mt-2 w-full rounded-xl border border-white/15 bg-noche-900 px-4 py-3 text-base font-semibold text-white">
              <option value="">Escoge tu banco</option>
              {BANCOS.map((b) => <option key={b}>{b}</option>)}
            </select>
            <button disabled={!banco} onClick={() => setPaso("banco")} className="fondo-marca mt-5 w-full rounded-xl px-6 py-4 font-extrabold text-white disabled:opacity-40">
              Pagar {pesos(valor)} con PSE
            </button>
            <p className="mt-3 text-center text-xs text-white/50">Procesado por InnovaPay</p>
          </>
        ) : (
          <>
            <div className="mt-4 rounded-2xl border border-white/10 bg-noche-900 p-4 text-sm">
              <p className="text-white/60">Aquí se abre la página de <b className="text-white">{banco}</b>. El estudiante aprueba el débito y vuelve a la academia.</p>
              <dl className="mt-3 space-y-1">
                <div className="flex justify-between"><dt className="text-white/60">Comercio</dt><dd className="font-bold">Nodus Academy</dd></div>
                <div className="flex justify-between"><dt className="text-white/60">Valor</dt><dd className="font-bold">{pesos(valor)}</dd></div>
              </dl>
            </div>
            <button onClick={() => aprobar(valor)} className="mt-5 w-full rounded-xl bg-emerald-400 px-6 py-4 font-extrabold text-noche-950">
              Simular pago aprobado
            </button>
            <button onClick={rechazar} className="mt-2 w-full rounded-xl border border-white/15 px-6 py-3 text-sm font-bold text-white/75">
              Simular pago rechazado
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function DetalleCurso({ c, e, volver, comprar }: { c: Curso; e: Estado; volver: () => void; comprar: (c: Curso, indices: number[], kit: boolean) => void }) {
  const pagados = e.modulos[c.slug] ?? [];
  const pendientes = c.modulos.map((_, i) => i).filter((i) => !pagados.includes(i));
  const kitPendiente = !!c.kit && !e.kits.includes(c.slug);
  const falta = faltaCurso(e, c);
  const empezado = pagados.length > 0 || (!!c.kit && !kitPendiente);
  const [abierta, setAbierta] = useState<string | null>(null);

  return (
    <section className="mt-5">
      <button onClick={volver} className="text-sm font-bold text-cian">← Volver a los cursos</button>
      <div className="mt-4 flex items-center gap-4">
        <Icono nombre={c.icono} tam={88} />
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-white/55">{c.ruta}</p>
          <h1 className="text-2xl font-black leading-tight sm:text-3xl">{c.titulo}</h1>
          <p className="mt-1 text-sm text-white/75">{c.resumen}</p>
        </div>
      </div>

      {falta > 0 ? (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-cian/30 bg-cian/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-white/75">{empezado ? "Lo que te falta del curso" : `Curso completo${c.kit ? " con kit" : ""}`}</p>
            <p className="text-2xl font-black">{pesos(falta)}</p>
            {falta > e.saldo && <p className="text-sm font-semibold text-magenta">Te faltan {pesos(falta - e.saldo)} de saldo</p>}
          </div>
          <button onClick={() => comprar(c, pendientes, kitPendiente)} className="fondo-marca rounded-xl px-6 py-3.5 font-extrabold text-white">
            {falta > e.saldo ? "Recargar y desbloquear" : "Desbloquear todo"}
          </button>
        </div>
      ) : (
        <p className="mt-5 rounded-2xl border border-emerald-300/40 bg-emerald-300/10 p-4 font-bold text-emerald-200">Tienes el curso completo desbloqueado.</p>
      )}

      <ol className="mt-5 space-y-3">
        {c.modulos.map((m, i) => {
          const abierto = pagados.includes(i);
          return (
            <li key={m.titulo} className={`rounded-2xl border p-4 ${abierto ? "border-emerald-300/30 bg-noche-800" : "border-white/10 bg-noche-800/60"}`}>
              <div className="flex flex-wrap items-start gap-3">
                {abierto ? (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-300/15 text-lg font-black text-emerald-300">✓</span>
                ) : (
                  <Icono nombre="candado" tam={44} />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white/55">Módulo {i + 1}</p>
                  <p className="font-extrabold leading-snug">{m.titulo}</p>
                  <p className="mt-0.5 text-xs text-white/60">{m.lecciones} lecciones · {m.minutos} min</p>
                </div>
                {!abierto && (
                  <button onClick={() => comprar(c, [i], false)} className="w-full shrink-0 rounded-xl border border-cian/50 bg-cian/10 px-3 py-2.5 text-sm font-extrabold text-cian sm:w-auto">
                    Desbloquear {pesos(m.precio)}
                  </button>
                )}
              </div>
              <ul className="mt-3 space-y-1.5">
                {Array.from({ length: m.lecciones }, (_, l) => {
                  const muestra = i === 0 && l === 0;
                  const puede = abierto || muestra;
                  const id = `${i}-${l}`;
                  return (
                    <li key={id}>
                      <button
                        disabled={!puede}
                        onClick={() => setAbierta(abierta === id ? null : id)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${puede ? "bg-white/5 font-semibold hover:bg-white/10" : "text-white/40"}`}
                      >
                        <span aria-hidden>{puede ? "▶" : "🔒"}</span>
                        <span className="flex-1">Lección {l + 1}</span>
                        {muestra && !abierto && <span className="rounded-full bg-cian/15 px-2.5 py-0.5 text-[11px] font-bold text-cian">Vista previa gratis</span>}
                      </button>
                      {abierta === id && puede && (
                        <div className="mt-1.5 flex aspect-video items-center justify-center rounded-xl bg-black text-sm text-white/60">
                          Aquí se reproduce el video de la lección
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}

        {c.kit && (
          <li className="rounded-2xl border border-white/10 bg-noche-800 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Icono nombre="kit" tam={56} />
              <div className="min-w-0 flex-1">
                <p className="font-extrabold leading-snug">{c.kit.nombre}</p>
                <p className="text-xs text-white/60">
                  {kitPendiente ? "Se despacha a tu casa cuando lo pagas" : "Pagado · en preparación para despacho"}
                </p>
              </div>
              {kitPendiente && (
                <button onClick={() => comprar(c, [], true)} className="w-full shrink-0 rounded-xl border border-cian/50 bg-cian/10 px-3 py-2.5 text-sm font-extrabold text-cian sm:w-auto">
                  Pagar {pesos(c.kit.precio)}
                </button>
              )}
            </div>
          </li>
        )}
      </ol>
    </section>
  );
}

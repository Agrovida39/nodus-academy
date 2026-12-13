"use client";

import Image from "next/image";
import { useState } from "react";
import { CURSOS, leccionesCurso, pesos, precioCurso } from "@/lib/academia";

type Pago = { ref: string; estudiante: string; valor: number; banco: string; estado: "Aprobado" | "En proceso" | "Rechazado"; fecha: string };
type Estudiante = { nombre: string; saldo: number; cursos: string[]; recargado: number; kit?: "Por despachar" | "Enviado" };

// Datos de ejemplo para mostrar cómo se ve el panel.
const ESTUDIANTES: Estudiante[] = [
  { nombre: "Estudiante 01", saldo: 50000, cursos: ["contenido-ia"], recargado: 200000 },
  { nombre: "Estudiante 02", saldo: 0, cursos: ["orellanas"], recargado: 1300000, kit: "Por despachar" },
  { nombre: "Estudiante 03", saldo: 120000, cursos: ["agentes-web", "contenido-ia"], recargado: 620000 },
  { nombre: "Estudiante 04", saldo: 200000, cursos: [], recargado: 200000 },
  { nombre: "Estudiante 05", saldo: 30000, cursos: ["flipping", "inteligencia-financiera"], recargado: 700000 },
  { nombre: "Estudiante 06", saldo: 400000, cursos: ["orellanas"], recargado: 900000, kit: "Enviado" },
];

const PAGOS: Pago[] = [
  { ref: "IP-000128", estudiante: "Estudiante 03", valor: 300000, banco: "Bancolombia", estado: "Aprobado", fecha: "Hoy, 10:42" },
  { ref: "IP-000127", estudiante: "Estudiante 05", valor: 500000, banco: "Davivienda", estado: "Aprobado", fecha: "Hoy, 09:15" },
  { ref: "IP-000126", estudiante: "Estudiante 04", valor: 200000, banco: "Nequi", estado: "En proceso", fecha: "Hoy, 08:57" },
  { ref: "IP-000125", estudiante: "Estudiante 02", valor: 500000, banco: "BBVA", estado: "Aprobado", fecha: "Ayer, 18:20" },
  { ref: "IP-000124", estudiante: "Estudiante 01", valor: 100000, banco: "Banco de Bogotá", estado: "Rechazado", fecha: "Ayer, 16:03" },
  { ref: "IP-000123", estudiante: "Estudiante 06", valor: 300000, banco: "Bancolombia", estado: "Aprobado", fecha: "Ayer, 11:48" },
];

const COLOR_ESTADO: Record<Pago["estado"], string> = {
  Aprobado: "text-emerald-300 border-emerald-300/40 bg-emerald-300/10",
  "En proceso": "text-amber-300 border-amber-300/40 bg-amber-300/10",
  Rechazado: "text-rose-300 border-rose-300/40 bg-rose-300/10",
};

const TABS = ["Resumen", "Cursos", "Estudiantes", "Pagos", "Kits"] as const;
type Tab = (typeof TABS)[number];

function Icono({ nombre, tam = 56 }: { nombre: string; tam?: number }) {
  return <Image src={`/iconos/${nombre}.webp`} alt="" width={tam} height={tam} className="shrink-0 rounded-2xl" style={{ width: tam, height: tam }} />;
}

const titulo = (slug: string) => CURSOS.find((c) => c.slug === slug)?.titulo ?? slug;

export default function PanelAdmin() {
  const [tab, setTab] = useState<Tab>("Resumen");
  const [editando, setEditando] = useState<string | null>(null);
  const [borradores, setBorradores] = useState<string[]>(["coaching"]);
  const [subidos, setSubidos] = useState<string[]>([]);

  const aprobadas = PAGOS.filter((p) => p.estado === "Aprobado");
  const totalRecargas = aprobadas.reduce((s, p) => s + p.valor, 0);
  const saldoEnWallets = ESTUDIANTES.reduce((s, x) => s + x.saldo, 0);
  const curso = CURSOS.find((c) => c.slug === editando) ?? null;

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 pt-6">
      <h1 className="text-2xl font-black sm:text-3xl">Panel súper admin</h1>
      <p className="mt-1 text-sm text-white/65">Desde aquí se montan los cursos y se controla el dinero de la academia.</p>

      <div className="mt-5 flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => {
              setTab(t);
              setEditando(null);
            }}
            className={`whitespace-nowrap rounded-full px-5 py-2.5 text-sm font-bold ${tab === t ? "bg-white text-noche-900" : "border border-white/15 bg-white/5 text-white/80"}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Resumen" && (
        <section className="mt-6">
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { rotulo: "Recargas aprobadas", valor: pesos(totalRecargas), nota: `${aprobadas.length} pagos por PSE · últimos 2 días` },
              { rotulo: "Saldo en wallets", valor: pesos(saldoEnWallets), nota: "Cargado y sin gastar" },
              { rotulo: "Estudiantes", valor: String(ESTUDIANTES.length), nota: `${ESTUDIANTES.filter((x) => x.cursos.length).length} con curso` },
              { rotulo: "Kits por despachar", valor: String(ESTUDIANTES.filter((x) => x.kit === "Por despachar").length), nota: "Pagados, sin enviar" },
            ].map((k) => (
              <li key={k.rotulo} className="rounded-2xl border border-white/10 bg-noche-800 p-4">
                <p className="text-xs font-bold text-white/60">{k.rotulo}</p>
                <p className="mt-1 text-2xl font-black sm:text-3xl">{k.valor}</p>
                <p className="mt-1 text-xs text-white/55">{k.nota}</p>
              </li>
            ))}
          </ul>
          <h2 className="mt-8 text-lg font-extrabold">Últimas recargas</h2>
          <ListaPagos pagos={PAGOS.slice(0, 3)} />
        </section>
      )}

      {tab === "Cursos" && !curso && (
        <section className="mt-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold">{CURSOS.length} cursos</h2>
            <button className="fondo-marca rounded-xl px-5 py-2.5 text-sm font-extrabold">+ Crear curso</button>
          </div>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {CURSOS.map((c) => {
              const borrador = borradores.includes(c.slug);
              return (
                <li key={c.slug}>
                  <button onClick={() => setEditando(c.slug)} className="flex w-full items-center gap-4 rounded-2xl border border-white/10 bg-noche-800 p-4 text-left hover:border-cian/50">
                    <Image src={`/cursos/${c.slug}.webp`} alt="" width={96} height={64} className="h-[54px] w-24 shrink-0 rounded-lg object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="font-extrabold leading-snug">{c.titulo}</p>
                      <p className="mt-0.5 text-xs text-white/60">{c.modulos.length} módulos · {leccionesCurso(c)} videos · {pesos(precioCurso(c))}</p>
                    </div>
                    <span className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${borrador ? "border-amber-300/40 bg-amber-300/10 text-amber-300" : "border-emerald-300/40 bg-emerald-300/10 text-emerald-300"}`}>
                      {borrador ? "Borrador" : "Publicado"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {tab === "Cursos" && curso && (
        <section className="mt-6">
          <button onClick={() => setEditando(null)} className="text-sm font-bold text-cian">← Volver a los cursos</button>
          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="shrink-0 text-center">
                <Image src={`/cursos/${curso.slug}.webp`} alt="" width={160} height={90} className="h-[68px] w-[120px] rounded-lg object-cover" />
                <button className="mt-1 text-[11px] font-bold text-cian">Cambiar miniatura</button>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-white/55">{curso.ruta}</p>
                <h2 className="text-2xl font-black leading-tight">{curso.titulo}</h2>
                <p className="text-sm text-white/65">Precio total: {pesos(precioCurso(curso))}</p>
              </div>
            </div>
            <button
              onClick={() => setBorradores((b) => (b.includes(curso.slug) ? b.filter((x) => x !== curso.slug) : [...b, curso.slug]))}
              className={`rounded-xl px-5 py-3 text-sm font-extrabold ${borradores.includes(curso.slug) ? "fondo-marca text-white" : "border border-white/20 bg-white/5 text-white/85"}`}
            >
              {borradores.includes(curso.slug) ? "Publicar curso" : "Pasar a borrador"}
            </button>
          </div>

          <ol className="mt-6 space-y-3">
            {curso.modulos.map((m, i) => (
              <li key={m.titulo} className="rounded-2xl border border-white/10 bg-noche-800 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-white/55">Módulo {i + 1}</p>
                    <p className="font-extrabold">{m.titulo}</p>
                  </div>
                  <label className="flex items-center gap-2 text-sm font-bold text-white/70">
                    Precio
                    <input readOnly value={pesos(m.precio)} className="w-32 rounded-lg border border-white/15 bg-noche-900 px-3 py-2 text-right font-extrabold text-white" />
                  </label>
                </div>
                <ul className="mt-3 space-y-1.5">
                  {Array.from({ length: m.lecciones }, (_, l) => {
                    const id = `${curso.slug}-${i}-${l}`;
                    const listo = l < m.lecciones - 1 || subidos.includes(id);
                    return (
                      <li key={id} className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5 text-sm">
                        <span className="flex-1 font-semibold">Video {l + 1}</span>
                        {i === 0 && l === 0 && <span className="rounded-full bg-cian/15 px-2.5 py-0.5 text-[11px] font-bold text-cian">Vista previa</span>}
                        {listo ? (
                          <span className="text-xs font-bold text-emerald-300">Video cargado ✓</span>
                        ) : (
                          <button onClick={() => setSubidos((s) => [...s, id])} className="rounded-lg border border-cian/50 bg-cian/10 px-3 py-1.5 text-xs font-extrabold text-cian">
                            Subir video
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <button className="mt-3 text-sm font-bold text-white/60">+ Agregar video</button>
              </li>
            ))}
            {curso.kit && (
              <li className="flex items-center gap-3 rounded-2xl border border-white/10 bg-noche-800 p-4">
                <Icono nombre="kit" tam={48} />
                <p className="flex-1 font-extrabold">{curso.kit.nombre}</p>
                <p className="font-black text-cian">{pesos(curso.kit.precio)}</p>
              </li>
            )}
          </ol>
          <button className="mt-4 w-full rounded-2xl border border-dashed border-white/25 py-4 text-sm font-bold text-white/70">+ Agregar módulo</button>
        </section>
      )}

      {tab === "Estudiantes" && (
        <section className="mt-6">
          <ul className="space-y-2">
            {ESTUDIANTES.map((x) => (
              <li key={x.nombre} className="rounded-2xl border border-white/10 bg-noche-800 p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-extrabold">{x.nombre}</p>
                  <p className="font-black text-cian">{pesos(x.saldo)}</p>
                </div>
                <p className="mt-1 text-sm text-white/70">{x.cursos.length ? x.cursos.map(titulo).join(" · ") : "Aún sin cursos"}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-white/55">
                  <span>Ha recargado {pesos(x.recargado)}</span>
                  <span className="flex gap-2">
                    <button className="rounded-lg border border-white/15 px-3 py-1.5 font-bold text-white/80">Ajustar saldo</button>
                    <button className="rounded-lg border border-white/15 px-3 py-1.5 font-bold text-white/80">Abrir curso</button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-white/50">«Ajustar saldo» y «Abrir curso» quedan registrados con el nombre de quien lo hizo y el motivo.</p>
        </section>
      )}

      {tab === "Pagos" && (
        <section className="mt-6">
          <p className="text-sm text-white/65">Cada recarga llega desde InnovaPay con su referencia. El saldo solo sube cuando el estado es «Aprobado».</p>
          <ListaPagos pagos={PAGOS} />
        </section>
      )}

      {tab === "Kits" && (
        <section className="mt-6">
          <ul className="space-y-2">
            {ESTUDIANTES.filter((x) => x.kit).map((x) => (
              <li key={x.nombre} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-noche-800 p-4">
                <Icono nombre="kit" tam={48} />
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">{x.nombre}</p>
                  <p className="text-sm text-white/65">Kit de práctica de orellanas</p>
                </div>
                <span className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${x.kit === "Enviado" ? "border-emerald-300/40 bg-emerald-300/10 text-emerald-300" : "border-amber-300/40 bg-amber-300/10 text-amber-300"}`}>
                  {x.kit}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function ListaPagos({ pagos }: { pagos: Pago[] }) {
  return (
    <ul className="mt-3 space-y-2">
      {pagos.map((p) => (
        <li key={p.ref} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-noche-800 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{p.estudiante}</p>
            <p className="text-xs text-white/55">{p.banco} · {p.ref} · {p.fecha}</p>
          </div>
          <p className="shrink-0 font-black">{pesos(p.valor)}</p>
          <span className={`w-24 shrink-0 rounded-full border px-2 py-1 text-center text-[11px] font-bold ${COLOR_ESTADO[p.estado]}`}>{p.estado}</span>
        </li>
      ))}
    </ul>
  );
}

"use client";

// Catálogo de la academia, en fácil: la persona entra, ve todos los cursos (bloqueados), elige el suyo y sabe de una
// si con la carga inicial le alcanza o cuánto más debe recargar.
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CURSOS, INGRESO_MINIMO, RUTAS, duracion, leccionesCurso, pesos, precioCurso } from "@/lib/academia";
import { leerBorradores, publicados } from "@/lib/academia-demo";
import { api, REAL, type Catalogo } from "@/lib/nodus";

type Tarjeta = {
  id: string;
  titulo: string;
  resumen: string;
  grupo: string;
  portada: string | null;
  precio: number;
  minutos: number;
  videos: number;
  kit: string | null;
  modulos: { titulo: string; videos: number; minutos: number; precio: number | null }[];
  /** Curso de ejemplo que todavía no está montado: se ve en el catálogo, pero no se puede comprar. */
  proximo?: boolean;
};

// Mientras se montan los cursos propios, el catálogo real muestra los de ejemplo como «Próximamente». Se dejan de
// mostrar solos: el que tenga el mismo título que uno publicado, y todos cuando ya haya este número de cursos reales.
const EJEMPLOS_HASTA = 6;
const conEjemplos = (reales: Tarjeta[]): Tarjeta[] => {
  if (reales.length >= EJEMPLOS_HASTA) return reales;
  const titulos = new Set(reales.map((r) => r.titulo.trim().toLowerCase()));
  const ejemplos = deDemo([]).filter((e) => !titulos.has(e.titulo.trim().toLowerCase())).map((e) => ({ ...e, id: `ejemplo-${e.id}`, proximo: true }));
  return [...reales, ...ejemplos];
};

const deDemo = (borradores: string[]): Tarjeta[] =>
  publicados(borradores).map((c) => ({
    id: c.slug,
    titulo: c.titulo,
    resumen: c.resumen,
    grupo: c.ruta,
    portada: `/cursos/${c.slug}.webp`,
    precio: precioCurso(c),
    minutos: c.modulos.reduce((s, m) => s + m.minutos, 0),
    videos: leccionesCurso(c),
    kit: c.kit ? `${c.kit.nombre} (${pesos(c.kit.precio)})` : null,
    modulos: c.modulos.map((m) => ({ titulo: m.titulo, videos: m.lecciones, minutos: m.minutos, precio: m.precio })),
  }));

const deReal = (c: Catalogo): Tarjeta[] =>
  c.courses.map((x) => ({ id: x.id, titulo: x.title, resumen: x.summary, grupo: x.category, portada: x.photo, precio: x.price, minutos: x.minutes, videos: x.lessons, kit: null, modulos: x.modules.map((m) => ({ titulo: m.name || "Lecciones", videos: m.lessons, minutos: m.minutes, precio: m.price })) }));

function Icono({ nombre, tam = 48 }: { nombre: string; tam?: number }) {
  return <Image src={`/iconos/${nombre}.webp`} alt="" width={tam} height={tam} className="shrink-0 rounded-[22%]" style={{ width: tam, height: tam }} />;
}

/** Miniatura bloqueada: se ve de qué es el curso, con el candado encima. */
function Portada({ t, grande = false }: { t: Tarjeta; grande?: boolean }) {
  return (
    <div className="relative aspect-video overflow-hidden rounded-xl bg-noche-700">
      {t.portada ? <Image src={t.portada} alt="" fill unoptimized={t.portada.startsWith("http")} sizes={grande ? "(min-width: 768px) 720px, 100vw" : "(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"} className="object-cover brightness-[.6]" /> : null}
      <span className="absolute inset-0 grid place-items-center">
        <span className="rounded-[22%] shadow-xl shadow-black/60 ring-2 ring-white/25">
          <Icono nombre="candado" tam={grande ? 72 : 52} />
        </span>
      </span>
      {t.proximo && <span className="absolute left-1.5 top-1.5 rounded-full bg-magenta px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-noche-950">Próximamente</span>}
      {t.minutos > 0 && <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-bold text-white">{duracion(t.minutos)}</span>}
    </div>
  );
}

/** ¿Alcanza con la carga inicial? La respuesta corta que la persona necesita. */
function Alcanza({ precio, entrada, largo = false }: { precio: number; entrada: number; largo?: boolean }) {
  if (precio <= 0) return <span className="font-bold text-emerald-300">Gratis</span>;
  if (precio <= entrada)
    return (
      <span className="font-bold text-emerald-300">
        ✓ Te alcanza con la carga inicial{largo && precio < entrada ? ` y te quedan ${pesos(entrada - precio)} para otro curso` : ""}
      </span>
    );
  return (
    <span className="font-bold text-amber-300">
      Carga inicial + {pesos(precio - entrada)}
      {largo ? ` (recargas ${pesos(precio)} en total)` : ""}
    </span>
  );
}

export default function Cursos() {
  const [cursos, setCursos] = useState<Tarjeta[] | null>(REAL ? null : deDemo(["coaching"]));
  const [entrada, setEntrada] = useState(INGRESO_MINIMO);
  const [grupo, setGrupo] = useState<string>("Todos");
  const [abierto, setAbierto] = useState<string | null>(null);
  const [falla, setFalla] = useState<string | null>(null);

  useEffect(() => {
    if (!REAL) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- los borradores de la demostración viven en el navegador
      setCursos(deDemo(leerBorradores()));
      return;
    }
    api<Catalogo>("academia/catalogo", { publico: true })
      .then((c) => {
        setCursos(conEjemplos(deReal(c)));
        setEntrada(c.wallet.entry);
      })
      .catch((e) => setFalla(e instanceof Error ? e.message : "No pudimos cargar los cursos."));
  }, []);

  const curso = cursos?.find((c) => c.id === abierto) ?? null;
  const grupos = REAL ? [...new Set((cursos ?? []).map((c) => c.grupo).filter(Boolean))] : RUTAS.filter((r) => cursos?.some((c) => c.grupo === r));
  const visibles = (cursos ?? []).filter((c) => grupo === "Todos" || c.grupo === grupo);

  if (curso)
    return (
      <main className="mx-auto max-w-3xl px-4 pb-24 pt-6">
        <button onClick={() => setAbierto(null)} className="text-sm font-bold text-white/70 hover:text-white">
          ← Todos los cursos
        </button>
        <div className="mt-3">
          <Portada t={curso} grande />
        </div>
        <h1 className="mt-4 text-2xl font-black leading-tight sm:text-3xl">{curso.titulo}</h1>
        <p className="mt-1 text-white/70">{curso.resumen}</p>
        <p className="mt-2 text-sm font-bold text-white/80">
          {curso.modulos.length} {curso.modulos.length === 1 ? "módulo" : "módulos"} · {curso.videos} videos{curso.minutos ? ` · ${duracion(curso.minutos)}` : ""}
        </p>

        <section className="mt-5 rounded-2xl border border-white/15 bg-noche-800 p-5" data-testid="cuenta">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-bold text-white/70">Este curso</p>
            <p className="text-3xl font-black">{curso.precio > 0 ? pesos(curso.precio) : "Gratis"}</p>
          </div>
          {curso.precio > 0 && (
            <div className="mt-1 flex items-baseline justify-between gap-3 text-sm text-white/70">
              <p>Carga inicial de tu wallet</p>
              <p className="font-extrabold text-white">{pesos(entrada)}</p>
            </div>
          )}
          {curso.proximo ? (
            <>
              <p className="mt-3 border-t border-white/10 pt-3 text-base font-bold text-magenta">Próximamente: este curso todavía se está grabando.</p>
              <Link href="/#lista" className="fondo-marca mt-4 block rounded-xl px-6 py-3.5 text-center text-lg font-extrabold">
                Avísame cuando salga
              </Link>
              <p className="mt-2 text-center text-xs text-white/55">El precio puede cambiar cuando se publique.</p>
            </>
          ) : (
            <>
              <p className="mt-3 border-t border-white/10 pt-3 text-base">
                <Alcanza precio={curso.precio} entrada={entrada} largo />
              </p>
              {curso.kit && <p className="mt-2 text-sm text-white/65">Incluye {curso.kit}.</p>}
              <Link href={`/academia/estudiante?curso=${curso.id}`} className="fondo-marca mt-4 block rounded-xl px-6 py-3.5 text-center text-lg font-extrabold">
                Entrar y desbloquear
              </Link>
              <p className="mt-2 text-center text-xs text-white/55">Recargas por PSE. Lo que te sobre queda en tu wallet para otro curso.</p>
            </>
          )}
        </section>

        <h2 className="mt-7 text-lg font-extrabold">Lo que vas a ver</h2>
        <ol className="mt-3 space-y-2">
          {curso.modulos.map((m, i) => (
            <li key={m.titulo + i} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-noche-800 p-4">
              <Icono nombre="candado" tam={36} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white/60">
                  Módulo {i + 1} · {m.videos} {m.videos === 1 ? "video" : "videos"}
                  {m.minutos ? ` · ${duracion(m.minutos)}` : ""}
                </p>
                <p className="font-extrabold leading-snug">{m.titulo}</p>
              </div>
              {m.precio ? <p className="shrink-0 text-sm font-black text-white/85">{pesos(m.precio)}</p> : null}
            </li>
          ))}
        </ol>
        {curso.modulos.some((m) => m.precio) && <p className="mt-3 text-sm text-white/60">También puedes desbloquear solo el módulo que quieras. El primer video de cada curso es gratis.</p>}
      </main>
    );

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 pt-8">
      <h1 className="text-3xl font-black leading-tight sm:text-5xl">
        Elige tu curso. <span className="texto-marca">Recarga. Aprende.</span>
      </h1>
      <ol className="mt-5 grid gap-2 sm:grid-cols-3">
        {[
          { icono: "wallet", texto: `Carga tu wallet desde ${pesos(entrada)} por PSE` },
          { icono: "candado", texto: "Desbloquea el curso que quieras con tu saldo" },
          { icono: "certificado", texto: "Míralo a tu ritmo, cuando quieras" },
        ].map((p, i) => (
          <li key={p.icono} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-noche-800 p-3">
            <Icono nombre={p.icono} tam={44} />
            <p className="text-sm font-bold leading-snug">
              <span className="text-white/55">{i + 1}. </span>
              {p.texto}
            </p>
          </li>
        ))}
      </ol>

      {falla && (
        <p role="alert" className="mt-5 rounded-xl border border-rose-300/40 bg-rose-300/10 px-4 py-3 text-sm font-semibold text-rose-200">
          {falla}
        </p>
      )}

      {grupos.length > 1 && (
        <div className="mt-6 flex gap-1.5 overflow-x-auto pb-1">
          {["Todos", ...grupos].map((g) => (
            <button key={g} onClick={() => setGrupo(g)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold ${grupo === g ? "bg-white text-noche-900" : "border border-white/15 bg-white/5 text-white/80"}`}>
              {g}
            </button>
          ))}
        </div>
      )}

      {!cursos ? (
        !falla && <p className="mt-8 text-white/70">Cargando los cursos…</p>
      ) : visibles.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-white/25 p-8 text-center text-white/75">
          <p>Pronto vas a ver aquí los cursos publicados.</p>
          <a href="/academia/estudiante" className="mt-4 inline-block rounded-xl bg-white px-5 py-3 font-bold text-noche-900 hover:bg-white/90">
            Ingresar o crear mi usuario
          </a>
        </div>
      ) : (
        <ul className="mt-6 grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {visibles.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => {
                  setAbierto(c.id);
                  window.scrollTo({ top: 0 });
                }}
                className="group flex h-full w-full flex-col text-left"
              >
                <Portada t={c} />
                <p className="pt-3 text-base font-extrabold leading-snug group-hover:text-cian">{c.titulo}</p>
                <p className="mt-1 text-sm text-white/60">{c.resumen}</p>
                <p className="mt-2 text-xs font-bold text-white/75">
                  {c.modulos.length} {c.modulos.length === 1 ? "módulo" : "módulos"} · {c.videos} videos
                </p>
                <p className="mt-auto pt-3 text-xl font-black">{c.precio > 0 ? pesos(c.precio) : "Gratis"}</p>
                <p className="text-sm">{c.proximo ? <span className="font-bold text-magenta">Próximamente</span> : <Alcanza precio={c.precio} entrada={entrada} />}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!REAL && cursos && <p className="mt-10 text-xs text-white/45">{CURSOS.length - cursos.length > 0 ? `${CURSOS.length - cursos.length} curso(s) en borrador no se muestran. ` : ""}Los cursos se montan y se publican desde el súper admin.</p>}
    </main>
  );
}

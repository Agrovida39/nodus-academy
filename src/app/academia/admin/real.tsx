"use client";

// Súper admin con datos reales: números sacados de la base de datos de Nodus, el editor para montar y publicar
// cursos (módulos, videos y precios) y los últimos cobros por PSE. El servidor vuelve a comprobar en cada llamada
// que quien pide es el súper admin; esta pantalla no decide nada.
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { pesos, RUTAS } from "@/lib/academia";
import { api, ErrorApi } from "@/lib/nodus";
import { LlavesClaude } from "./claude";
import { Conexiones } from "./conexiones";
import { NodusIA } from "./estudio";
import { CampoVideo } from "./video";

type Cobro = { ref: string; email: string; valor: number; estado: string; creadoMs: number };
type Resumen = {
  wallets: number;
  saldoEnWallets: number;
  recargas: { n: number; total: number; enProceso: number };
  ventas: { n: number; total: number; paraAliados: number };
  cursosPublicados: number;
  matriculas: number;
  ultimosCobros: Cobro[];
};
type Leccion = { id: string; modulo: string; titulo: string; minutos: number; gratis: boolean };
type CursoAdmin = { id: string; titulo: string; resumen: string; grupo: string; portada: string | null; precio: number; estado: "publicado" | "borrador"; aliado: { nombre: string; parte: number } | null; modulos: { nombre: string; precio: number | null }[]; lecciones: Leccion[]; videos: Record<string, string>; falta: string[] };

type VideoForm = { id: string; titulo: string; minutos: string; gratis: boolean; video: string };
type ModuloForm = { clave: string; nombre: string; precio: string; videos: VideoForm[] };
type Form = { id: string | null; titulo: string; resumen: string; grupo: string; precio: string; portada: string; aliado: string; parte: string; modulos: ModuloForm[] };

const TABS = ["Resumen", "Nodus IA", "Cursos", "Pagos", "Conexiones", "Claude"] as const;
type Tab = (typeof TABS)[number];
const ESTADO_COBRO: Record<string, { texto: string; color: string }> = {
  pagado: { texto: "Aprobado", color: "border-emerald-300/50 text-emerald-200" },
  pendiente: { texto: "En proceso", color: "border-amber-300/50 text-amber-200" },
  creando: { texto: "En proceso", color: "border-amber-300/50 text-amber-200" },
  fallido: { texto: "Rechazado", color: "border-rose-300/50 text-rose-200" },
  vencido: { texto: "Vencido", color: "border-white/30 text-white/60" },
  revision: { texto: "Revisar", color: "border-rose-300/50 text-rose-200" },
};
const campo = "w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-base text-white outline-none placeholder:text-white/35 focus:border-cian";
const nuevoId = () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const fecha = (ms: number) => new Date(ms).toLocaleString("es-CO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const mensaje = (e: unknown) => (e instanceof Error ? e.message : "Algo salió mal. Intenta de nuevo.");

function Icono({ nombre, tam = 48 }: { nombre: string; tam?: number }) {
  return <Image src={`/iconos/${nombre}.webp`} alt="" width={tam} height={tam} className="shrink-0 rounded-[22%]" style={{ width: tam, height: tam }} />;
}

const vacio = (): Form => ({ id: null, titulo: "", resumen: "", grupo: RUTAS[0], precio: "", portada: "", aliado: "", parte: "", modulos: [{ clave: nuevoId(), nombre: "Módulo 1", precio: "", videos: [] }] });

function aForm(c: CursoAdmin): Form {
  return {
    id: c.id,
    titulo: c.titulo,
    resumen: c.resumen,
    grupo: c.grupo,
    precio: String(c.precio),
    portada: c.portada ?? "",
    aliado: c.aliado?.nombre ?? "",
    parte: c.aliado ? String(c.aliado.parte) : "",
    modulos: c.modulos.map((m) => ({
      clave: nuevoId(),
      nombre: m.nombre,
      precio: m.precio ? String(m.precio) : "",
      videos: c.lecciones.filter((l) => l.modulo === m.nombre).map((l) => ({ id: l.id, titulo: l.titulo, minutos: l.minutos ? String(l.minutos) : "", gratis: l.gratis, video: c.videos[l.id] ?? "" })),
    })),
  };
}

const plata = (t: string) => Number(t.replace(/\D/g, "")) || 0;

function aCuerpo(f: Form) {
  return {
    titulo: f.titulo,
    resumen: f.resumen,
    grupo: f.grupo,
    precio: plata(f.precio),
    portada: f.portada.trim() || null,
    aliado: f.aliado.trim() ? { nombre: f.aliado.trim(), parte: Number(f.parte) || 0 } : null,
    modulos: f.modulos.map((m) => ({ nombre: m.nombre.trim(), precio: null })),
    lecciones: f.modulos.flatMap((m) => m.videos.map((v) => ({ id: v.id, modulo: m.nombre.trim(), titulo: v.titulo, minutos: Number(v.minutos) || 0, gratis: v.gratis, video: v.video.trim() }))),
  };
}

export default function PanelAdminReal({ admin, cerrar }: { admin: string; cerrar: () => void }) {
  const [tab, setTab] = useState<Tab>("Resumen");
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [cursos, setCursos] = useState<CursoAdmin[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [falla, setFalla] = useState<{ texto: string; sinPermiso?: boolean; detalle?: string } | null>(null);

  // El resumen y los cursos se cargan por separado: si uno falla, el otro igual se puede usar.
  const cargar = useCallback(async () => {
    const [r, c] = await Promise.allSettled([api<Resumen>("admin/resumen"), api<{ cursos: CursoAdmin[] }>("admin/cursos")]);
    if (r.status === "fulfilled") setResumen(r.value);
    if (c.status === "fulfilled") setCursos(c.value.cursos);
    const e = r.status === "rejected" ? r.reason : c.status === "rejected" ? c.reason : null;
    if (!e) return setFalla(null);
    if (e instanceof ErrorApi && e.estado === 401) return cerrar();
    const detalle = e instanceof ErrorApi && typeof e.datos.detalle === "string" ? `${r.status === "rejected" ? "Resumen" : "Cursos"}: ${e.datos.detalle}` : undefined;
    setFalla({ texto: mensaje(e), sinPermiso: e instanceof ErrorApi && e.estado === 403, detalle });
  }, [cerrar]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- los datos llegan del servidor
    cargar();
  }, [cargar]);

  const borradores = (cursos ?? []).filter((c) => c.estado === "borrador").length;
  const paraNodus = resumen ? resumen.ventas.total - resumen.ventas.paraAliados : 0;

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black sm:text-3xl">Panel súper admin</h1>
          <p className="mt-1 text-sm text-white/65">Aquí se montan y publican los cursos y se ve toda la academia.</p>
        </div>
        <p className="text-xs text-white/60">
          {admin.toLowerCase()} ·{" "}
          <button onClick={cerrar} className="font-semibold underline underline-offset-4 hover:text-white">
            Salir
          </button>
        </p>
      </div>

      {falla && (
        <p role="alert" className="mt-5 rounded-2xl border border-rose-300/40 bg-rose-300/10 px-4 py-3 text-sm font-semibold text-rose-100">
          {falla.texto}{" "}
          {!falla.sinPermiso && (
            <button onClick={cargar} className="underline underline-offset-4">
              Reintentar
            </button>
          )}
          {falla.detalle && <span className="mt-2 block break-words font-mono text-xs font-normal text-rose-100/80">Detalle técnico: {falla.detalle}</span>}
        </p>
      )}

      {!falla?.sinPermiso && (
        <div className="mt-5 flex gap-1.5 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                setForm(null);
              }}
              className={`whitespace-nowrap rounded-full px-5 py-2.5 text-sm font-bold ${tab === t ? "bg-white text-noche-900" : "border border-white/15 bg-white/5 text-white/80"}`}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      {!falla && !resumen && !cursos && <p className="mt-8 text-white/60">Cargando…</p>}

      {tab === "Resumen" && resumen && (
        <section className="mt-6">
          <Preguntas resumen={resumen} cursos={cursos ?? []} />
          <ul className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { rotulo: "Estudiantes con wallet", valor: String(resumen.wallets), nota: `${resumen.matriculas} cursos desbloqueados`, ir: "Pagos" as Tab },
              { rotulo: "Recargas por PSE", valor: pesos(resumen.recargas.total), nota: `${resumen.recargas.n} aprobadas · ${resumen.recargas.enProceso} en proceso`, ir: "Pagos" as Tab },
              { rotulo: "Ventas de cursos", valor: pesos(resumen.ventas.total), nota: `${resumen.ventas.n} compras con saldo`, ir: "Cursos" as Tab },
              { rotulo: "Saldo en wallets", valor: pesos(resumen.saldoEnWallets), nota: "Cargado y sin gastar", ir: "Pagos" as Tab },
              { rotulo: "Para aliados", valor: pesos(resumen.ventas.paraAliados), nota: `A Nodus le quedan ${pesos(paraNodus)}`, ir: "Cursos" as Tab },
              { rotulo: "Cursos publicados", valor: String(resumen.cursosPublicados), nota: `${borradores} en borrador`, ir: "Cursos" as Tab },
            ].map((k) => (
              <li key={k.rotulo}>
                <button onClick={() => setTab(k.ir)} className="h-full w-full rounded-2xl border border-white/10 bg-noche-800 p-4 text-left hover:border-white/30">
                  <p className="text-xs font-bold text-white/60">{k.rotulo}</p>
                  <p className="mt-1 text-2xl font-black sm:text-3xl">{k.valor}</p>
                  <p className="mt-1 text-xs text-white/55">{k.nota}</p>
                </button>
              </li>
            ))}
          </ul>
          <h2 className="mt-8 text-lg font-extrabold">Últimas recargas</h2>
          <ListaCobros cobros={resumen.ultimosCobros.slice(0, 5)} />
        </section>
      )}

      {tab === "Pagos" && resumen && (
        <section className="mt-6">
          <h2 className="text-lg font-extrabold">Recargas por PSE</h2>
          <p className="mt-1 text-sm text-white/60">El saldo entra a la wallet solo cuando InnovaPay confirma el pago del banco.</p>
          <ListaCobros cobros={resumen.ultimosCobros} />
        </section>
      )}

      {tab === "Cursos" && cursos && !form && (
        <section className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold">
              {cursos.length} {cursos.length === 1 ? "curso" : "cursos"} <span className="text-sm font-semibold text-white/55">· {cursos.length - borradores} publicados</span>
            </h2>
            <button onClick={() => setForm(vacio())} className="fondo-marca rounded-xl px-5 py-2.5 font-extrabold">
              + Nuevo curso
            </button>
          </div>
          {!cursos.length && <p className="mt-6 rounded-2xl border border-white/10 bg-noche-800 p-5 text-white/70">Todavía no hay cursos. Crea el primero: ponle módulos, pega el enlace de cada video y publícalo.</p>}
          <ul className="mt-4 space-y-2">
            {cursos.map((c) => (
              <li key={c.id}>
                <button onClick={() => setForm(aForm(c))} className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-noche-800 px-4 py-3 text-left hover:border-white/30">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{c.titulo}</p>
                    <p className="text-xs text-white/55">
                      {c.modulos.length} módulos · {c.lecciones.length} videos · {pesos(c.precio)}
                      {c.aliado ? ` · ${c.aliado.nombre} ${c.aliado.parte} %` : ""}
                    </p>
                    {c.estado === "borrador" && c.falta.length > 0 && <p className="mt-1 text-xs font-semibold text-amber-200">{c.falta[0]}</p>}
                  </div>
                  <span className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${c.estado === "publicado" ? "border-emerald-300/50 text-emerald-200" : "border-white/25 text-white/60"}`}>{c.estado === "publicado" ? "Publicado" : "Borrador"}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "Claude" && <LlavesClaude />}
      {tab === "Nodus IA" && <NodusIA />}
      {tab === "Conexiones" && <Conexiones />}

      {tab === "Cursos" && form && (
        <Editor
          inicial={form}
          estado={cursos?.find((c) => c.id === form.id)?.estado ?? "borrador"}
          volver={async () => {
            setForm(null);
            await cargar();
          }}
          guardado={async (id) => {
            await cargar();
            setForm((f) => (f ? { ...f, id } : f));
          }}
        />
      )}
    </main>
  );
}

function ListaCobros({ cobros }: { cobros: Cobro[] }) {
  if (!cobros.length) return <p className="mt-3 rounded-2xl border border-white/10 bg-noche-800 p-4 text-sm text-white/60">Todavía no hay recargas.</p>;
  return (
    <ul className="mt-3 space-y-2">
      {cobros.map((p) => {
        const e = ESTADO_COBRO[p.estado] ?? ESTADO_COBRO.pendiente;
        return (
          <li key={p.ref} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-noche-800 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{p.email}</p>
              <p className="text-xs text-white/55">{fecha(p.creadoMs)}</p>
            </div>
            <p className="shrink-0 font-black">{pesos(p.valor)}</p>
            <span className={`w-24 shrink-0 rounded-full border px-2 py-1 text-center text-[11px] font-bold ${e.color}`}>{e.texto}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Nodus IA con los datos reales: respuestas calculadas sobre los números de la base (todavía sin un modelo de IA). */
function Preguntas({ resumen, cursos }: { resumen: Resumen; cursos: CursoAdmin[] }) {
  const [respuesta, setRespuesta] = useState<{ pregunta: string; lineas: string[] } | null>(null);
  const borradores = cursos.filter((c) => c.estado === "borrador");
  const preguntas: [string, () => string[]][] = [
    ["¿Cómo vamos?", () => [`Recargas aprobadas: ${pesos(resumen.recargas.total)} en ${resumen.recargas.n} pagos por PSE (${resumen.recargas.enProceso} en proceso).`, `Ventas de cursos: ${pesos(resumen.ventas.total)} en ${resumen.ventas.n} compras.`, `Saldo sin gastar en wallets: ${pesos(resumen.saldoEnWallets)}.`]],
    ["¿Cuánto es de los aliados?", () => [`De las ventas, a los aliados les corresponden ${pesos(resumen.ventas.paraAliados)} y a Nodus ${pesos(resumen.ventas.total - resumen.ventas.paraAliados)}.`, ...cursos.filter((c) => c.aliado).map((c) => `${c.titulo}: ${c.aliado!.nombre} se lleva el ${c.aliado!.parte} %.`)]],
    ["¿Qué cursos faltan por publicar?", () => (borradores.length ? borradores.map((c) => `${c.titulo}: ${c.falta[0] ?? "está listo, solo falta publicarlo."}`) : ["Todos los cursos están publicados."])],
  ];
  return (
    <section className="rounded-3xl border border-white/10 bg-noche-800 p-5">
      <div className="flex items-center gap-3">
        <Icono nombre="ia" tam={52} />
        <div>
          <p className="text-xs font-black uppercase tracking-[.2em] text-cian">Nodus IA</p>
          <h2 className="text-xl font-black sm:text-2xl">¿En qué puedo ayudarte?</h2>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {preguntas.map(([p, r]) => (
          <button key={p} onClick={() => setRespuesta({ pregunta: p, lineas: r() })} className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-bold hover:bg-white/10">
            {p}
          </button>
        ))}
      </div>
      {respuesta && (
        <div data-testid="respuesta-ia" className="mt-4 rounded-2xl border border-cian/40 bg-cian/10 p-4">
          <p className="text-xs font-bold text-white/60">{respuesta.pregunta}</p>
          {respuesta.lineas.map((l) => (
            <p key={l} className="mt-1 text-sm font-semibold">
              {l}
            </p>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs text-white/45">Responde con los números reales de la academia.</p>
    </section>
  );
}

function Editor({ inicial, estado, volver, guardado }: { inicial: Form; estado: "publicado" | "borrador"; volver: () => void; guardado: (id: string) => Promise<void> }) {
  const [f, setF] = useState<Form>(inicial);
  const [cambios, setCambios] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; lista?: string[]; malo?: boolean } | null>(null);
  const [publicado, setPublicado] = useState(estado === "publicado");

  // Los cambios se aplican sobre el formulario más reciente: una subida que termina tarde no borra lo editado mientras tanto.
  const poner = (cambio: Partial<Form> | ((x: Form) => Partial<Form>)) => {
    setF((x) => ({ ...x, ...(typeof cambio === "function" ? cambio(x) : cambio) }));
    setCambios(true);
  };
  const ponerModulo = (clave: string, cambio: Partial<ModuloForm>) => poner((x) => ({ modulos: x.modulos.map((m) => (m.clave === clave ? { ...m, ...cambio } : m)) }));
  const ponerVideo = (clave: string, id: string, cambio: Partial<VideoForm>) =>
    poner((x) => ({ modulos: x.modulos.map((m) => (m.clave === clave ? { ...m, videos: m.videos.map((v) => (v.id === id ? { ...v, ...cambio } : v)) } : m)) }));

  // ¿Se pueden subir videos a Bunny? Si no, el editor solo pide enlaces.
  const [bunny, setBunny] = useState(false);
  useEffect(() => {
    api<{ conectado: boolean }>("admin/videos")
      .then((r) => setBunny(r.conectado))
      .catch(() => setBunny(false));
  }, []);

  async function guardar() {
    setOcupado(true);
    setAviso(null);
    try {
      const r = await api<{ id: string; falta: string[] }>("admin/cursos", { cuerpo: { accion: "guardar", id: f.id, curso: aCuerpo(f) } });
      setF((x) => ({ ...x, id: r.id }));
      setCambios(false);
      await guardado(r.id);
      setAviso(r.falta.length ? { texto: "Guardado como borrador. Para publicarlo falta:", lista: r.falta } : { texto: publicado ? "Guardado. Los cambios ya se ven en el catálogo." : "Guardado. Ya se puede publicar." });
      return r;
    } catch (e) {
      const falta = e instanceof ErrorApi && Array.isArray(e.datos.falta) ? (e.datos.falta as string[]) : undefined;
      setAviso({ texto: mensaje(e), lista: falta, malo: true });
      return null;
    } finally {
      setOcupado(false);
    }
  }

  async function cambiarEstado(nuevo: "publicado" | "borrador") {
    const r = cambios || !f.id ? await guardar() : { id: f.id, falta: [] };
    if (!r) return;
    setOcupado(true);
    try {
      await api("admin/cursos", { cuerpo: { accion: "estado", id: r.id, estado: nuevo } });
      setPublicado(nuevo === "publicado");
      await guardado(r.id);
      setAviso({ texto: nuevo === "publicado" ? "Publicado: ya aparece en el catálogo." : "Pasó a borrador: ya no aparece en el catálogo." });
    } catch (e) {
      const falta = e instanceof ErrorApi && Array.isArray(e.datos.falta) ? (e.datos.falta as string[]) : undefined;
      setAviso({ texto: mensaje(e), lista: falta, malo: true });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="mt-6">
      <button onClick={volver} className="text-sm font-bold text-white/70 hover:text-white">
        ← Volver a los cursos
      </button>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-black">{f.id ? "Editar curso" : "Nuevo curso"}</h2>
        <span className={`rounded-full border px-3 py-1 text-xs font-bold ${publicado ? "border-emerald-300/50 text-emerald-200" : "border-white/25 text-white/60"}`}>{publicado ? "Publicado" : "Borrador"}</span>
      </div>

      <div className="mt-4 grid gap-3 rounded-2xl border border-white/10 bg-noche-800 p-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-bold sm:col-span-2">
          Título
          <input className={campo} value={f.titulo} onChange={(e) => poner({ titulo: e.target.value })} placeholder="Crea contenido con IA" />
        </label>
        <label className="grid gap-1 text-sm font-bold sm:col-span-2">
          De qué se trata
          <textarea className={campo} rows={2} value={f.resumen} onChange={(e) => poner({ resumen: e.target.value })} placeholder="Una frase que diga qué aprende la persona" />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Grupo
          <select className={campo} value={f.grupo} onChange={(e) => poner({ grupo: e.target.value })}>
            {[...new Set([...RUTAS, f.grupo].filter(Boolean))].map((r) => (
              <option key={r} value={r} className="bg-noche-900">
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Precio del curso
          <input className={campo} inputMode="numeric" value={f.precio} onChange={(e) => poner({ precio: e.target.value })} placeholder="150000" />
          <span className="text-xs font-semibold text-white/50">{plata(f.precio) ? pesos(plata(f.precio)) : "En pesos. 0 = gratis."}</span>
        </label>
        <label className="grid gap-1 text-sm font-bold sm:col-span-2">
          Foto de portada (enlace https, opcional)
          <input className={campo} value={f.portada} onChange={(e) => poner({ portada: e.target.value })} placeholder="https://…/portada.jpg" />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Aliado (opcional)
          <input className={campo} value={f.aliado} onChange={(e) => poner({ aliado: e.target.value })} placeholder="Nombre de quien enseña" />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Parte del aliado (%)
          <input className={campo} inputMode="numeric" value={f.parte} onChange={(e) => poner({ parte: e.target.value })} placeholder="70" disabled={!f.aliado.trim()} />
        </label>
      </div>

      <h3 className="mt-6 text-lg font-extrabold">Módulos y videos</h3>
      <p className="mt-1 text-sm text-white/60">
        {bunny ? "Sube cada video a Bunny (protegido: solo se ve dentro de Nodus) o pega un enlace de YouTube o Vimeo." : "Pega el enlace de YouTube (oculto) o Vimeo de cada video. Para subir videos protegidos, conecta Bunny."} El curso se vende completo: los módulos solo ordenan los videos.
      </p>
      <div className="mt-3 space-y-3">
        {f.modulos.map((m, i) => (
          <div key={m.clave} className="rounded-2xl border border-white/10 bg-noche-800 p-4">
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <label className="grid gap-1 text-xs font-bold text-white/70">
                Módulo {i + 1}
                <input className={campo} value={m.nombre} onChange={(e) => ponerModulo(m.clave, { nombre: e.target.value })} />
              </label>
              <button
                onClick={() => poner({ modulos: f.modulos.filter((x) => x.clave !== m.clave) })}
                disabled={f.modulos.length === 1}
                className="self-end rounded-xl border border-white/15 px-3 py-2.5 text-sm font-bold text-white/70 disabled:opacity-30"
              >
                Quitar
              </button>
            </div>
            <ul className="mt-3 space-y-2">
              {m.videos.map((v, j) => (
                <li key={v.id} className="grid gap-2 rounded-xl border border-white/10 bg-white/5 p-3 sm:grid-cols-[1fr_1.4fr_90px_auto_auto] sm:items-end">
                  <label className="grid gap-1 text-xs font-bold text-white/70">
                    Video {j + 1}
                    <input className={campo} value={v.titulo} onChange={(e) => ponerVideo(m.clave, v.id, { titulo: e.target.value })} placeholder="Título del video" />
                  </label>
                  <CampoVideo
                    id={v.id}
                    valor={v.video}
                    titulo={v.titulo}
                    conectado={bunny}
                    cambiar={(video) => ponerVideo(m.clave, v.id, { video })}
                    duracion={(min) => {
                      if (!Number(v.minutos)) ponerVideo(m.clave, v.id, { minutos: String(min) });
                    }}
                  />
                  <label className="grid gap-1 text-xs font-bold text-white/70">
                    Minutos
                    <input className={campo} inputMode="numeric" value={v.minutos} onChange={(e) => ponerVideo(m.clave, v.id, { minutos: e.target.value })} />
                  </label>
                  <label className="flex items-center gap-2 pb-2.5 text-xs font-bold text-white/80">
                    <input type="checkbox" checked={v.gratis} onChange={(e) => ponerVideo(m.clave, v.id, { gratis: e.target.checked })} className="h-5 w-5" />
                    Gratis
                  </label>
                  <button onClick={() => ponerModulo(m.clave, { videos: m.videos.filter((x) => x.id !== v.id) })} className="rounded-xl border border-white/15 px-3 py-2.5 text-sm font-bold text-white/70">
                    Quitar video
                  </button>
                </li>
              ))}
            </ul>
            <button onClick={() => ponerModulo(m.clave, { videos: [...m.videos, { id: nuevoId(), titulo: "", minutos: "", gratis: false, video: "" }] })} className="mt-3 rounded-xl border border-cian/50 px-4 py-2 text-sm font-bold text-cian">
              + Agregar video
            </button>
          </div>
        ))}
      </div>
      <button onClick={() => poner({ modulos: [...f.modulos, { clave: nuevoId(), nombre: `Módulo ${f.modulos.length + 1}`, precio: "", videos: [] }] })} className="mt-3 rounded-xl border border-white/20 px-4 py-2.5 text-sm font-bold">
        + Agregar módulo
      </button>

      {aviso && (
        <div role={aviso.malo ? "alert" : "status"} className={`mt-5 rounded-2xl border px-4 py-3 text-sm font-semibold ${aviso.malo ? "border-rose-300/40 bg-rose-300/10 text-rose-100" : aviso.lista ? "border-amber-300/40 bg-amber-300/10 text-amber-100" : "border-emerald-300/40 bg-emerald-300/10 text-emerald-100"}`}>
          {aviso.texto}
          {aviso.lista && (
            <ul className="mt-1 list-disc pl-5">
              {aviso.lista.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="sticky bottom-0 mt-5 flex flex-wrap gap-2 border-t border-white/10 bg-noche-900/95 py-3 backdrop-blur">
        <button onClick={guardar} disabled={ocupado} className="fondo-marca rounded-xl px-6 py-3 font-extrabold disabled:opacity-50">
          {ocupado ? "Guardando…" : "Guardar"}
        </button>
        {publicado ? (
          <button onClick={() => cambiarEstado("borrador")} disabled={ocupado} className="rounded-xl border border-white/20 px-5 py-3 font-bold disabled:opacity-50">
            Pasar a borrador
          </button>
        ) : (
          <button onClick={() => cambiarEstado("publicado")} disabled={ocupado} className="rounded-xl bg-white px-5 py-3 font-extrabold text-noche-900 disabled:opacity-50">
            {cambios || !f.id ? "Guardar y publicar" : "Publicar"}
          </button>
        )}
      </div>
    </section>
  );
}

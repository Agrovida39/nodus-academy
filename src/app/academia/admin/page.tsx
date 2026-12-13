"use client";

// Súper admin de la academia (demostración con datos de ejemplo): se entra con el usuario del dueño, y desde aquí se
// montan y publican los cursos y se ve todo: usuarios, estudiantes, pagos, soporte, aliados y kits. El panel
// «Nodus IA» responde preguntas sobre esos mismos datos.
import Image from "next/image";
import { useEffect, useState } from "react";
import { BotonGoogle, CrearClave, Separador } from "../google";
import { CURSOS, leccionesCurso, pesos, precioCurso } from "@/lib/academia";
import { esSuperAdmin, guardarBorradores, leerBorradores } from "@/lib/academia-demo";
import { ingresar, leerSesion, REAL, salir } from "@/lib/nodus";
import PanelAdminReal from "./real";

/** Sin la academia real todo es de ejemplo: el panel se puede ver sin ingresar. Con datos reales, nunca. */
const DEMO = !REAL;

type Pago = { ref: string; estudiante: string; valor: number; banco: string; estado: "Aprobado" | "En proceso" | "Rechazado"; fecha: string };
type Estudiante = { nombre: string; saldo: number; cursos: string[]; recargado: number; kit?: "Por despachar" | "Enviado" };
type Ticket = { id: string; estudiante: string; asunto: string; estado: "Sin responder" | "Respondido" | "Cerrado"; hace: string };
type Aliado = { id: string; nombre: string; cursos: string[]; parte: number; pagado: number };

// Datos de ejemplo para mostrar cómo se ve el panel. Lo recargado = lo gastado en cursos + el saldo que queda.
const USUARIOS_REGISTRADOS = 18;
const ESTUDIANTES: Estudiante[] = [
  { nombre: "Estudiante 01", saldo: 50000, cursos: ["contenido-ia"], recargado: 200000 },
  { nombre: "Estudiante 02", saldo: 0, cursos: ["orellanas"], recargado: 1300000, kit: "Por despachar" },
  { nombre: "Estudiante 03", saldo: 120000, cursos: ["agentes-web", "contenido-ia"], recargado: 620000 },
  { nombre: "Estudiante 04", saldo: 200000, cursos: [], recargado: 200000 },
  { nombre: "Estudiante 05", saldo: 30000, cursos: ["flipping", "inteligencia-financiera"], recargado: 700000 },
  { nombre: "Estudiante 06", saldo: 400000, cursos: ["orellanas"], recargado: 1700000, kit: "Enviado" },
];

const PAGOS: Pago[] = [
  { ref: "IP-000128", estudiante: "Estudiante 03", valor: 300000, banco: "Bancolombia", estado: "Aprobado", fecha: "Hoy, 10:42" },
  { ref: "IP-000127", estudiante: "Estudiante 05", valor: 500000, banco: "Davivienda", estado: "Aprobado", fecha: "Hoy, 09:15" },
  { ref: "IP-000126", estudiante: "Estudiante 04", valor: 200000, banco: "Nequi", estado: "En proceso", fecha: "Hoy, 08:57" },
  { ref: "IP-000125", estudiante: "Estudiante 02", valor: 500000, banco: "BBVA", estado: "Aprobado", fecha: "Ayer, 18:20" },
  { ref: "IP-000124", estudiante: "Estudiante 01", valor: 100000, banco: "Banco de Bogotá", estado: "Rechazado", fecha: "Ayer, 16:03" },
  { ref: "IP-000123", estudiante: "Estudiante 06", valor: 300000, banco: "Bancolombia", estado: "Aprobado", fecha: "Ayer, 11:48" },
];

const TICKETS: Ticket[] = [
  { id: "S-0042", estudiante: "Estudiante 02", asunto: "No me ha llegado el kit de orellanas", estado: "Sin responder", hace: "hace 2 horas" },
  { id: "S-0041", estudiante: "Estudiante 04", asunto: "Recargué por Nequi y el saldo no aparece", estado: "Sin responder", hace: "hace 3 horas" },
  { id: "S-0040", estudiante: "Estudiante 01", asunto: "¿Puedo usar mi saldo en otro curso?", estado: "Respondido", hace: "ayer" },
  { id: "S-0039", estudiante: "Estudiante 05", asunto: "No carga el video 3 del módulo 2", estado: "Cerrado", hace: "hace 3 días" },
];

// Cursos en alianza: el aliado pone el conocimiento y recibe la parte acordada de lo que venda su curso.
const ALIADOS: Aliado[] = [
  { id: "a1", nombre: "Aliado 01 · Experto en hongos", cursos: ["orellanas", "huerta-en-casa"], parte: 70, pagado: 600000 },
  { id: "a2", nombre: "Aliado 02 · Coach financiero", cursos: ["coaching", "inteligencia-financiera"], parte: 60, pagado: 0 },
];

const COLOR_ESTADO: Record<Pago["estado"], string> = {
  Aprobado: "text-emerald-300 border-emerald-300/40 bg-emerald-300/10",
  "En proceso": "text-amber-300 border-amber-300/40 bg-amber-300/10",
  Rechazado: "text-rose-300 border-rose-300/40 bg-rose-300/10",
};

const TABS = ["Resumen", "Cursos", "Estudiantes", "Pagos", "Aliados", "Soporte", "Kits"] as const;
type Tab = (typeof TABS)[number];

function Icono({ nombre, tam = 56 }: { nombre: string; tam?: number }) {
  return <Image src={`/iconos/${nombre}.webp`} alt="" width={tam} height={tam} className="shrink-0 rounded-2xl" style={{ width: tam, height: tam }} />;
}

const titulo = (slug: string) => CURSOS.find((c) => c.slug === slug)?.titulo ?? slug;

const vendidos = (slug: string) => ESTUDIANTES.filter((x) => x.cursos.includes(slug)).length;
const ingresos = (slug: string) => vendidos(slug) * precioCurso(CURSOS.find((c) => c.slug === slug)!);
const ventasAliado = (a: Aliado) => a.cursos.reduce((s, slug) => s + ingresos(slug), 0);

/** Compuerta: solo entra el usuario del súper admin. */
export default function SuperAdmin() {
  const [admin, setAdmin] = useState<string | null | undefined>(undefined);
  // Vista sin ingreso: solo mientras la academia está en demostración (todo lo que muestra son datos de ejemplo).
  const [vista, setVista] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la dirección solo existe en el navegador
    if (DEMO && new URLSearchParams(window.location.search).get("vista") === "demo") setVista(true);
    const s = leerSesion();
    if (!s) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- la sesión guardada solo existe en el navegador
      setAdmin(null);
      return;
    }
    esSuperAdmin(s.email).then((ok) => setAdmin(ok ? s.email : null));
  }, []);
  if (admin === undefined) return <main className="mx-auto max-w-6xl px-4 py-10 text-white/70">Cargando…</main>;
  if (!admin && vista)
    return (
      <PanelAdmin
        admin="Vista de demostración"
        cerrar={() => {
          window.history.replaceState(null, "", window.location.pathname);
          setVista(false);
        }}
      />
    );
  if (!admin) return <Acceso entrar={setAdmin} />;
  const cerrar = () => {
    salir();
    setAdmin(null);
  };
  if (REAL) return <PanelAdminReal admin={admin} cerrar={cerrar} />;
  return (
    <PanelAdmin
      admin={admin}
      cerrar={() => {
        salir();
        setAdmin(null);
      }}
    />
  );
}

function Acceso({ entrar }: { entrar: (email: string) => void }) {
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const campo = "w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-base text-white outline-none placeholder:text-white/40 focus:border-cian";
  // Solo pasa el dueño: a cualquier otro usuario se le cierra la sesión que acaba de abrir.
  const revisar = async (correo: string) => {
    if (await esSuperAdmin(correo)) return entrar(correo);
    salir();
    setError("Este usuario no tiene permiso de súper admin.");
  };
  return (
    <main className="mx-auto max-w-md px-4 pb-24 pt-10">
      <section className="rounded-3xl border border-white/10 bg-noche-800 p-6">
        <div className="flex items-center gap-3">
          <Icono nombre="candado" tam={56} />
          <div>
            <h1 className="text-2xl font-black">Súper admin</h1>
            <p className="text-sm text-white/70">Solo para el dueño de la academia</p>
          </div>
        </div>
        <div className="mt-5">
          <BotonGoogle entrar={(s) => revisar(s.email)} fallo={setError} bloqueado={ocupado} />
          <Separador />
        </div>
        <form
          className="grid gap-3"
          onSubmit={async (ev) => {
            ev.preventDefault();
            setOcupado(true);
            setError(null);
            try {
              await revisar((await ingresar(email, clave)).email);
            } catch (e) {
              setError(e instanceof Error ? e.message : "No pudimos ingresar.");
            } finally {
              setOcupado(false);
            }
          }}
        >
          <label className="grid gap-1 text-sm font-bold">
            Correo
            <input className={campo} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="grid gap-1 text-sm font-bold">
            Contraseña
            <input className={campo} type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
          </label>
          {error && (
            <p role="alert" className="rounded-xl border border-rose-300/40 bg-rose-300/10 px-4 py-3 text-sm font-semibold text-rose-200">
              {error}
            </p>
          )}
          <button disabled={ocupado} className="fondo-marca rounded-xl px-5 py-3 font-extrabold disabled:opacity-50">
            {ocupado ? "Entrando…" : "Entrar"}
          </button>
        </form>
        <CrearClave email={email} fallo={setError} />
        <p className="mt-4 text-xs text-white/55">Lo más rápido es entrar con Google. Si después quieres entrar con contraseña, créala con «Olvidé mi contraseña».</p>
      </section>
      {DEMO && (
        <a href="/academia/admin?vista=demo" className="mt-4 block rounded-2xl border border-white/15 bg-white/5 px-5 py-4 text-center text-sm font-extrabold text-white hover:bg-white/10">
          Ver el panel sin entrar
          <span className="mt-0.5 block text-xs font-semibold text-white/60">Demostración con datos de ejemplo</span>
        </a>
      )}
    </main>
  );
}

function PanelAdmin({ admin, cerrar }: { admin: string; cerrar: () => void }) {
  const [tab, setTab] = useState<Tab>("Resumen");
  const [editando, setEditando] = useState<string | null>(null);
  const [borradores, setBorradores] = useState<string[]>(() => leerBorradores());
  const [subidos, setSubidos] = useState<string[]>([]);
  const [partes, setPartes] = useState<Record<string, number>>(() => Object.fromEntries(ALIADOS.map((a) => [a.id, a.parte])));
  const [liquidados, setLiquidados] = useState<string[]>([]);
  const [respondidos, setRespondidos] = useState<string[]>([]);

  const publicar = (slug: string) =>
    setBorradores((b) => {
      const next = b.includes(slug) ? b.filter((x) => x !== slug) : [...b, slug];
      guardarBorradores(next);
      return next;
    });
  const aprobadas = PAGOS.filter((p) => p.estado === "Aprobado");
  const totalRecargas = aprobadas.reduce((s, p) => s + p.valor, 0);
  const saldoEnWallets = ESTUDIANTES.reduce((s, x) => s + x.saldo, 0);
  const ventas = CURSOS.reduce((s, c) => s + ingresos(c.slug), 0);
  const curso = CURSOS.find((c) => c.slug === editando) ?? null;
  const tickets = TICKETS.map((t) => (respondidos.includes(t.id) ? { ...t, estado: "Respondido" as const } : t));
  const sinResponder = tickets.filter((t) => t.estado === "Sin responder");
  const cuentas = ALIADOS.map((a) => {
    const vende = ventasAliado(a);
    const leToca = Math.round((vende * partes[a.id]) / 100);
    const pagado = liquidados.includes(a.id) ? leToca : a.pagado;
    return { ...a, parte: partes[a.id], vende, leToca, pagado, porPagar: Math.max(0, leToca - pagado) };
  });
  const porPagarAliados = cuentas.reduce((s, a) => s + a.porPagar, 0);
  const paraNodus = ventas - cuentas.reduce((s, a) => s + a.leToca, 0);
  const aliadoDe = (slug: string) => cuentas.find((a) => a.cursos.includes(slug)) ?? null;
  const masVendidos = CURSOS.map((c) => ({ c, n: vendidos(c.slug), total: ingresos(c.slug) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.total - a.total);
  const datos: DatosIA = { totalRecargas, aprobadas: aprobadas.length, enProceso: PAGOS.filter((p) => p.estado === "En proceso").length, saldoEnWallets, ventas, sinResponder, cuentas, paraNodus, masVendidos, kits: ESTUDIANTES.filter((x) => x.kit === "Por despachar").length, conSaldo: ESTUDIANTES.filter((x) => x.saldo > 0) };

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black sm:text-3xl">Panel súper admin</h1>
          <p className="mt-1 text-sm text-white/65">Aquí se montan y publican los cursos y se ve toda la academia.</p>
        </div>
        <p className="text-xs text-white/60">
          {admin.includes("@") ? admin.toLowerCase() : admin} ·{" "}
          <button onClick={cerrar} className="font-semibold underline underline-offset-4 hover:text-white">
            Salir
          </button>
        </p>
      </div>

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
          <NodusIA datos={datos} />
          <ul className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { rotulo: "Usuarios registrados", valor: String(USUARIOS_REGISTRADOS), nota: `${ESTUDIANTES.length} ya cargaron su wallet`, ir: "Estudiantes" as Tab },
              { rotulo: "Estudiantes con curso", valor: String(ESTUDIANTES.filter((x) => x.cursos.length).length), nota: `${ESTUDIANTES.filter((x) => !x.cursos.length).length} con saldo y sin curso`, ir: "Estudiantes" as Tab },
              { rotulo: "Recargas por PSE", valor: pesos(totalRecargas), nota: `${aprobadas.length} aprobadas · últimos 2 días`, ir: "Pagos" as Tab },
              { rotulo: "Ventas de cursos", valor: pesos(ventas), nota: `${pesos(paraNodus)} son de Nodus`, ir: "Aliados" as Tab },
              { rotulo: "Saldo en wallets", valor: pesos(saldoEnWallets), nota: "Cargado y sin gastar", ir: "Estudiantes" as Tab },
              { rotulo: "Por pagar a aliados", valor: pesos(porPagarAliados), nota: `${cuentas.filter((a) => a.porPagar > 0).length} aliados por liquidar`, ir: "Aliados" as Tab },
              { rotulo: "Soporte sin responder", valor: String(sinResponder.length), nota: `${tickets.length} casos en total`, ir: "Soporte" as Tab },
              { rotulo: "Kits por despachar", valor: String(datos.kits), nota: "Pagados, sin enviar", ir: "Kits" as Tab },
            ].map((k) => (
              <li key={k.rotulo}>
                <button onClick={() => setTab(k.ir)} className="h-full w-full rounded-2xl border border-white/10 bg-noche-800 p-4 text-left hover:border-cian/50">
                  <p className="text-xs font-bold text-white/60">{k.rotulo}</p>
                  <p className="mt-1 text-2xl font-black sm:text-3xl">{k.valor}</p>
                  <p className="mt-1 text-xs text-white/55">{k.nota}</p>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold">Cursos más vendidos</h2>
              <ol className="mt-3 space-y-2">
                {masVendidos.slice(0, 4).map((x, i) => (
                  <li key={x.c.slug} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-noche-800 px-4 py-3">
                    <span className="w-5 text-sm font-black text-white/50">{i + 1}</span>
                    <p className="min-w-0 flex-1 truncate text-sm font-bold">{x.c.titulo}</p>
                    <p className="shrink-0 text-xs text-white/60">{x.n} {x.n === 1 ? "venta" : "ventas"}</p>
                    <p className="shrink-0 font-black">{pesos(x.total)}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold">Últimas recargas</h2>
              <ListaPagos pagos={PAGOS.slice(0, 3)} />
            </div>
          </div>
        </section>
      )}

      {tab === "Cursos" && !curso && (
        <section className="mt-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold">
              {CURSOS.length} cursos <span className="text-sm font-semibold text-white/55">· {CURSOS.length - borradores.length} publicados</span>
            </h2>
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
                      <p className="mt-0.5 text-xs font-semibold text-white/50">{aliadoDe(c.slug) ? `En alianza · ${aliadoDe(c.slug)!.parte} % para el aliado` : "Curso propio de Nodus"}</p>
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
              onClick={() => publicar(curso.slug)}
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

      {tab === "Aliados" && (
        <section className="mt-6">
          <p className="text-sm text-white/65">Cursos en alianza: el aliado pone el conocimiento, Nodus la plataforma y la venta. Cada venta se reparte con el porcentaje que negociaron.</p>
          <ul className="mt-4 space-y-3">
            {cuentas.map((a) => (
              <li key={a.id} className="rounded-2xl border border-white/10 bg-noche-800 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-extrabold">{a.nombre}</p>
                    <p className="text-xs text-white/60">{a.cursos.map(titulo).join(" · ")}</p>
                  </div>
                  <label className="flex items-center gap-2 text-sm font-bold text-white/70">
                    Parte del aliado
                    <input
                      inputMode="numeric"
                      aria-label={`Porcentaje de ${a.nombre}`}
                      value={a.parte}
                      onChange={(e) => setPartes((p) => ({ ...p, [a.id]: Math.min(100, Number(e.target.value.replace(/\D/g, "")) || 0) }))}
                      className="w-16 rounded-lg border border-white/15 bg-noche-900 px-2 py-2 text-right font-extrabold text-white"
                    />
                    %
                  </label>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-white/55">Vendió</dt>
                    <dd className="font-black">{pesos(a.vende)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-white/55">Le corresponde</dt>
                    <dd className="font-black">{pesos(a.leToca)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-white/55">Queda para Nodus ({100 - a.parte} %)</dt>
                    <dd className="font-black">{pesos(a.vende - a.leToca)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-white/55">Por pagarle</dt>
                    <dd className={`font-black ${a.porPagar > 0 ? "text-amber-300" : "text-emerald-300"}`}>{a.porPagar > 0 ? pesos(a.porPagar) : "Al día ✓"}</dd>
                  </div>
                </dl>
                {a.porPagar > 0 && (
                  <button onClick={() => setLiquidados((l) => [...l, a.id])} className="mt-3 rounded-xl border border-cian/50 bg-cian/10 px-4 py-2 text-sm font-extrabold text-cian">
                    Marcar pagado {pesos(a.porPagar)}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-white/75">
            <b className="text-white">Hoy:</b> aliados invitados, uno por uno, para cuidar la calidad. <b className="text-white">Más adelante:</b> se puede abrir para que cualquier persona monte su curso y Nodus se quede con un porcentaje fijo (por ejemplo, 30 %).
          </p>
        </section>
      )}

      {tab === "Soporte" && (
        <section className="mt-6">
          <p className="text-sm text-white/65">Lo que escriben los estudiantes cuando algo no les funciona.</p>
          <ul className="mt-3 space-y-2">
            {tickets.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-noche-800 px-4 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="text-sm font-bold">{t.asunto}</p>
                  <p className="text-xs text-white/55">
                    {t.estudiante} · {t.id} · {t.hace}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold ${t.estado === "Sin responder" ? "border-rose-300/40 bg-rose-300/10 text-rose-300" : t.estado === "Respondido" ? "border-emerald-300/40 bg-emerald-300/10 text-emerald-300" : "border-white/20 bg-white/5 text-white/60"}`}>{t.estado}</span>
                {t.estado === "Sin responder" && (
                  <button onClick={() => setRespondidos((r) => [...r, t.id])} className="shrink-0 rounded-lg border border-cian/50 bg-cian/10 px-3 py-1.5 text-xs font-extrabold text-cian">
                    Responder
                  </button>
                )}
              </li>
            ))}
          </ul>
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

type DatosIA = {
  totalRecargas: number;
  aprobadas: number;
  enProceso: number;
  saldoEnWallets: number;
  ventas: number;
  sinResponder: Ticket[];
  cuentas: (Aliado & { vende: number; leToca: number; porPagar: number })[];
  paraNodus: number;
  masVendidos: { c: (typeof CURSOS)[number]; n: number; total: number }[];
  kits: number;
  conSaldo: Estudiante[];
};

const PREGUNTAS = ["¿Cómo vamos hoy?", "¿Cuánto han recargado por PSE?", "¿Qué cursos se venden más?", "¿Cuánto le debo a cada aliado?", "¿Hay soporte sin responder?", "¿Quién tiene saldo sin usar?"];

/** Respuestas de la demostración: salen de los mismos datos de ejemplo del panel (todavía no es una IA conectada). */
function responder(pregunta: string, d: DatosIA): string[] {
  const q = pregunta.toLowerCase();
  if (/aliad|debo|repart|comisi/.test(q)) return [...d.cuentas.map((a) => `${a.nombre}: vendió ${pesos(a.vende)}, le corresponde ${pesos(a.leToca)} (${a.parte} %) y ${a.porPagar > 0 ? `le debes ${pesos(a.porPagar)}` : "está al día"}.`), `A Nodus le quedan ${pesos(d.paraNodus)} de las ventas.`];
  if (/soporte|ticket|caso|ayuda|queja/.test(q)) return d.sinResponder.length ? [`Hay ${d.sinResponder.length} casos sin responder:`, ...d.sinResponder.map((t) => `${t.estudiante}: «${t.asunto}» (${t.hace}).`)] : ["No hay casos de soporte sin responder."];
  if (/vend|curso|mejor/.test(q)) return d.masVendidos.slice(0, 4).map((x, i) => `${i + 1}. ${x.c.titulo}: ${x.n} ${x.n === 1 ? "venta" : "ventas"}, ${pesos(x.total)}.`);
  if (/saldo|sin usar|wallet/.test(q)) return [`Hay ${pesos(d.saldoEnWallets)} cargados y sin gastar en ${d.conSaldo.length} wallets:`, ...d.conSaldo.map((x) => `${x.nombre}: ${pesos(x.saldo)}${x.cursos.length ? "" : " (aún sin curso: vale la pena escribirle)"}.`)];
  if (/recarg|pse|pago|plata|dinero/.test(q)) return [`Recargas aprobadas: ${pesos(d.totalRecargas)} en ${d.aprobadas} pagos por PSE.`, `${d.enProceso} recarga está en proceso en el banco.`, `Ventas de cursos: ${pesos(d.ventas)}.`];
  if (/hoy|vamos|resumen|general/.test(q)) return [`Recargas aprobadas: ${pesos(d.totalRecargas)} (${d.aprobadas} pagos).`, `Ventas de cursos: ${pesos(d.ventas)}; a Nodus le quedan ${pesos(d.paraNodus)}.`, `Pendientes: ${d.sinResponder.length} casos de soporte sin responder y ${d.kits} kit por despachar.`];
  return ["En esta demostración respondo las preguntas de los botones.", "Cuando se conecte a la plataforma real, Nodus IA leerá los datos en vivo y contestará cualquier pregunta."];
}

/** Panel IA del súper admin: se le pregunta por la operación y responde con los datos de la plataforma. */
function NodusIA({ datos }: { datos: DatosIA }) {
  const [texto, setTexto] = useState("");
  const [charla, setCharla] = useState<{ pregunta: string; lineas: string[] } | null>(null);
  const preguntar = (p: string) => {
    if (!p.trim()) return;
    setCharla({ pregunta: p.trim(), lineas: responder(p, datos) });
    setTexto("");
  };
  return (
    <div className="rounded-3xl border border-white/15 bg-noche-800 p-5">
      <div className="flex items-center gap-3">
        <Icono nombre="ia" tam={52} />
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[.18em] text-cian">Nodus IA</p>
          <h2 className="text-xl font-black sm:text-2xl">¿En qué puedo ayudarte?</h2>
        </div>
      </div>
      <p className="mt-2 text-sm text-white/65">Pregunta por la academia: recargas, ventas, estudiantes, aliados y soporte.</p>
      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          preguntar(texto);
        }}
      >
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe tu pregunta… por ejemplo: ¿cómo vamos hoy?" aria-label="Pregunta para Nodus IA" className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-base text-white outline-none placeholder:text-white/40 focus:border-cian" />
        <button className="fondo-marca rounded-xl px-5 py-3 font-extrabold">Preguntar</button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {PREGUNTAS.map((p) => (
          <button key={p} onClick={() => preguntar(p)} className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-bold text-white/85 hover:bg-white/10">
            {p}
          </button>
        ))}
      </div>
      {charla && (
        <div role="status" className="mt-4 rounded-2xl border border-cian/40 bg-cian/10 p-4" data-testid="respuesta-ia">
          <p className="text-xs font-bold text-white/60">{charla.pregunta}</p>
          <ul className="mt-1 space-y-1 text-sm font-semibold text-white">
            {charla.lineas.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-[11px] text-white/45">Demostración: responde con los datos de ejemplo de este panel.</p>
    </div>
  );
}

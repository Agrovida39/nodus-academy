"use client";

// Panel real del estudiante: ingresa con su usuario de Nodus (Google o correo), recarga su wallet con PSE (InnovaPay)
// y con ese saldo desbloquea cursos completos o módulos. El saldo, los pagos y los videos los entrega la API de Nodus:
// aquí no se decide ningún precio ni se guarda dinero.
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { BotonGoogle, CrearClave, Separador } from "../google";
import { PracticaClase, RepasoDeHoy } from "./practica";
import { duracion, pesos } from "@/lib/academia";
import { api, ErrorApi, ingresar, leerSesion, registrar, salir, soyAdmin, type Aula, type Catalogo, type CobroCreado, type CursoReal, type EstadoPago, type Leccion, type MiCurso, type WalletReal } from "@/lib/nodus";

type Aviso = { texto: string; malo?: boolean };
type Pago = { ref: string; amount: number; checkoutUrl: string | null; payUrl?: string | null; estado: EstadoPago["status"]; verificando?: boolean; recibo?: number | null; problema?: boolean };

const mensaje = (e: unknown) => (e instanceof Error ? e.message : "Algo salió mal. Intenta de nuevo.");
const boton = "rounded-xl px-5 py-3 font-extrabold disabled:cursor-not-allowed disabled:opacity-50";

function Icono({ nombre, tam = 64 }: { nombre: string; tam?: number }) {
  return <Image src={`/iconos/${nombre}.webp`} alt="" width={tam} height={tam} className="shrink-0" style={{ width: tam, height: tam }} />;
}

function Portada({ curso, className = "" }: { curso: Pick<CursoReal, "photo" | "title" | "minutes">; className?: string }) {
  return (
    <div className={`relative aspect-video overflow-hidden rounded-xl bg-noche-700 ${className}`}>
      {curso.photo ? <Image src={curso.photo} alt="" fill unoptimized sizes="(min-width: 1024px) 360px, 100vw" className="object-cover" /> : <span className="absolute inset-0 grid place-items-center p-4 text-center text-sm font-extrabold text-white/70">{curso.title}</span>}
      {curso.minutes > 0 && <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-bold text-white">{duracion(curso.minutes)}</span>}
    </div>
  );
}

export default function PanelReal() {
  const [sesion, setSesion] = useState<string | null | undefined>(undefined);
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [wallet, setWallet] = useState<WalletReal | null>(null);
  const [mios, setMios] = useState<MiCurso[]>([]);
  const [vista, setVista] = useState<"inicio" | "cursos" | "wallet">("inicio");
  const [cursoId, setCursoId] = useState<string | null>(null);
  const [recarga, setRecarga] = useState<{ falta: number } | null>(null);
  const [pago, setPago] = useState<Pago | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [falla, setFalla] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const fallo = useCallback((e: unknown) => {
    if (e instanceof ErrorApi && e.estado === 401) {
      setSesion(null);
      setWallet(null);
      return;
    }
    setFalla(mensaje(e));
  }, []);

  const cargarCuenta = useCallback(async () => {
    const [w, m] = await Promise.all([api<WalletReal>("academia/wallet"), api<{ courses: MiCurso[] }>("academia/mis-cursos")]);
    setWallet(w);
    setMios(m.courses);
    setFalla(null);
    // Recarga con el cobro todavía abierto (por ejemplo, cerró la pestaña del banco): se sigue consultando.
    if (w.pending) setPago((p) => p ?? { ref: w.pending!.ref, amount: w.pending!.amount, checkoutUrl: null, estado: "pendiente" });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la sesión guardada solo existe en el navegador
    setSesion(leerSesion()?.email ?? null);
    const elegido = new URLSearchParams(window.location.search).get("curso");
    if (elegido) setCursoId(elegido);
    api<Catalogo>("academia/catalogo", { publico: true })
      .then(setCatalogo)
      .catch((e) => setFalla(mensaje(e)));
  }, []);

  useEffect(() => {
    if (!sesion) return;
    cargarCuenta().catch(fallo);
    // Un correo autorizado como súper admin entra por aquí mismo y pasa directo a su panel.
    soyAdmin()
      .then((admin) => {
        if (admin) window.location.replace("/academia/admin");
      })
      .catch(() => {});
  }, [sesion, cargarCuenta, fallo]);

  // Mientras el cobro esté abierto se consulta su estado: el saldo entra solo cuando el banco confirma.
  const refPago = pago?.estado === "pendiente" ? pago.ref : null;
  useEffect(() => {
    if (!refPago) return;
    let vivo = true;
    const consultar = async () => {
      const e = await api<EstadoPago>(`academia/pagos/${refPago}`).catch(() => null);
      if (!vivo || !e) return;
      setPago((p) => (p && p.ref === e.ref ? { ...p, estado: e.status, checkoutUrl: e.checkoutUrl ?? p.checkoutUrl, payUrl: e.payUrl ?? p.payUrl, verificando: e.verifying, recibo: e.receiptNo, problema: e.conflict || e.review } : p));
      if (e.status === "pagado") {
        await cargarCuenta().catch(() => undefined);
        if (vivo) setVersion((v) => v + 1);
      }
    };
    consultar();
    const t = setInterval(consultar, 5000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [refPago, cargarCuenta]);

  const cursos = catalogo?.courses ?? [];
  const abierto = cursos.find((c) => c.id === cursoId) ?? null;
  const misCursos = mios.map((m) => ({ m, c: cursos.find((c) => c.id === m.courseId) })).filter((x): x is { m: MiCurso; c: CursoReal } => Boolean(x.c));
  const abrir = (id: string | null) => {
    setAviso(null);
    setCursoId(id);
    window.scrollTo({ top: 0 });
  };

  if (sesion === undefined) return <main className="mx-auto max-w-5xl px-4 py-10 text-white/70">Cargando…</main>;

  return (
    <main className="mx-auto max-w-5xl px-4 pb-20 pt-6">
      {falla && (
        <p role="alert" className="mb-4 rounded-xl border border-rose-300/40 bg-rose-300/10 px-4 py-3 text-sm font-semibold text-rose-200">
          {falla}
        </p>
      )}

      {!sesion ? (
        <Ingreso
          academia={catalogo?.company.name ?? "Nodus Academy"}
          entrar={(email) => {
            setFalla(null);
            setSesion(email);
          }}
        />
      ) : (
        <>
          <section className="fondo-marca flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <Icono nombre="wallet" tam={64} />
              <div>
                <p className="text-sm font-bold text-white/85">Saldo de tu wallet</p>
                <p className="text-4xl font-black" data-testid="saldo">
                  {wallet ? pesos(wallet.balance) : "…"}
                </p>
              </div>
            </div>
            <button disabled={!wallet?.canTopup} onClick={() => setRecarga({ falta: 0 })} className={`${boton} bg-white text-noche-900 hover:bg-white/90`}>
              Recargar con PSE
            </button>
          </section>
          <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-white/60">
            <span>
              Ingresaste como <b className="text-white/85">{sesion}</b>
            </span>
            <button
              onClick={() => {
                salir();
                setSesion(null);
                setWallet(null);
                setMios([]);
                setPago(null);
                setCursoId(null);
              }}
              className="font-semibold underline underline-offset-4 hover:text-white"
            >
              Salir
            </button>
          </p>

          {wallet && !wallet.canTopup && wallet.block && <p className="mt-3 rounded-xl border border-amber-300/40 bg-amber-300/10 px-4 py-3 text-sm font-semibold text-amber-100">{wallet.block}</p>}
          {wallet?.canTopup && wallet.firstLoad && wallet.balance === 0 && !pago && (
            <p className="mt-3 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-white/85">
              Para empezar, carga tu wallet desde <b>{pesos(wallet.entry)}</b>. Ese saldo es tuyo: lo usas en los cursos o módulos que quieras.
            </p>
          )}

          {pago && <TarjetaPago pago={pago} cerrar={() => setPago(null)} />}

          {aviso && (
            <p role="status" className={`mt-3 rounded-xl border px-4 py-3 text-sm font-semibold ${aviso.malo ? "border-rose-300/40 bg-rose-300/10 text-rose-200" : "border-emerald-300/40 bg-emerald-300/10 text-emerald-200"}`}>
              {aviso.texto}
            </p>
          )}

          {abierto ? (
            <AulaCurso
              key={`${abierto.id}-${version}`}
              curso={abierto}
              volver={() => abrir(null)}
              falloSesion={fallo}
              faltaSaldo={(falta) => setRecarga({ falta })}
              comprado={(texto) => {
                setAviso({ texto });
                cargarCuenta().catch(fallo);
              }}
            />
          ) : (
            <>
              <div className="mt-5 flex gap-1.5 overflow-x-auto">
                {(["inicio", "cursos", "wallet"] as const).map((v) => (
                  <button key={v} onClick={() => setVista(v)} className={`whitespace-nowrap rounded-full px-5 py-2.5 text-sm font-bold ${vista === v ? "bg-white text-noche-900" : "border border-white/15 bg-white/5 text-white/80"}`}>
                    {v === "inicio" ? "Mis cursos" : v === "cursos" ? "Todos los cursos" : "Movimientos"}
                  </button>
                ))}
              </div>

              {vista === "inicio" && misCursos.length > 0 && <RepasoDeHoy falloSesion={fallo} />}
              {vista === "inicio" && (
                <section className="mt-6">
                  {misCursos.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/25 p-8 text-center">
                      <p className="text-lg font-extrabold">Todavía no tienes cursos</p>
                      <p className="mt-1 text-sm text-white/70">{wallet && wallet.balance > 0 ? `Tienes ${pesos(wallet.balance)} para empezar.` : "Recarga tu wallet y desbloquea el primero."}</p>
                      <button onClick={() => setVista("cursos")} className="fondo-marca mt-4 rounded-xl px-6 py-3 font-bold">
                        Ver los cursos
                      </button>
                    </div>
                  ) : (
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {misCursos.map(({ m, c }) => (
                        <li key={c.id}>
                          <button onClick={() => abrir(c.id)} className="flex w-full items-start gap-3 text-left">
                            <Portada curso={c} className="w-2/5 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="font-extrabold leading-snug">{c.title}</p>
                              <p className="mt-1 text-xs text-white/65">{m.partial ? "Algunos módulos desbloqueados" : "Curso completo"} · {m.progress}% visto</p>
                              <div className="mt-2 h-2 rounded-full bg-white/10">
                                <div className="fondo-marca h-2 rounded-full" style={{ width: `${m.progress}%` }} />
                              </div>
                              <p className="mt-2 text-sm font-extrabold text-cian">Continuar →</p>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {vista === "cursos" && (
                <section className="mt-6">
                  {!catalogo ? (
                    <p className="text-white/70">Cargando los cursos…</p>
                  ) : cursos.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-white/25 p-8 text-center text-white/75">Pronto vas a ver aquí los cursos publicados.</p>
                  ) : (
                    <ul className="grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                      {cursos.map((c) => {
                        const mio = mios.find((m) => m.courseId === c.id);
                        return (
                          <li key={c.id}>
                            <button onClick={() => abrir(c.id)} className="group flex h-full w-full flex-col text-left">
                              <Portada curso={c} className="transition group-hover:brightness-110" />
                              <p className="pt-3 text-base font-extrabold leading-snug">{c.title}</p>
                              <p className="mt-1.5 text-sm text-white/60">{c.summary}</p>
                              <p className="mt-2 text-xs font-bold text-white/80">
                                {c.modules.length} {c.modules.length === 1 ? "módulo" : "módulos"} · {c.lessons} videos{c.minutes ? ` · ${duracion(c.minutes)}` : ""}
                              </p>
                              <p className="mt-auto pt-3 text-lg font-black">{mio && !mio.partial ? <span className="text-emerald-300">Desbloqueado ✓</span> : c.price > 0 ? pesos(c.price) : "Gratis"}</p>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              )}

              {vista === "wallet" && (
                <section className="mt-6">
                  {!wallet?.movements.length ? (
                    <p className="rounded-2xl border border-dashed border-white/25 p-8 text-center text-white/75">Aquí vas a ver tus recargas y tus compras.</p>
                  ) : (
                    <ul className="space-y-2">
                      {wallet.movements.map((m) => (
                        <li key={m.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-noche-800 px-4 py-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold">{m.kind === "recarga" ? "Recarga por PSE" : m.concept}</p>
                            <p className="text-xs text-white/55">
                              {new Date(m.atMs).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" })} · saldo {pesos(m.balance)}
                            </p>
                          </div>
                          <p className={`shrink-0 font-black ${m.amount > 0 ? "text-emerald-300" : "text-white"}`}>
                            {m.amount > 0 ? "+ " : "− "}
                            {pesos(Math.abs(m.amount))}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </>
          )}
        </>
      )}

      {recarga && wallet && (
        <Recarga
          wallet={wallet}
          falta={recarga.falta}
          cerrar={() => setRecarga(null)}
          creado={(c) => {
            setRecarga(null);
            setAviso(null);
            setPago({ ref: c.ref, amount: c.amount, checkoutUrl: c.checkoutUrl, payUrl: c.payUrl, estado: "pendiente" });
            window.scrollTo({ top: 0 });
          }}
          falloSesion={fallo}
        />
      )}
    </main>
  );
}

function Ingreso({ academia, entrar }: { academia: string; entrar: (email: string) => void }) {
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const campo = "w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-base text-white outline-none placeholder:text-white/40 focus:border-cian";
  return (
    <section className="mx-auto max-w-md rounded-3xl border border-white/10 bg-noche-800 p-6">
      <div className="flex items-center gap-3">
        <Icono nombre="wallet" tam={56} />
        <div>
          <h1 className="text-2xl font-black">Entra a tu academia</h1>
          <p className="text-sm text-white/70">{academia} · tu wallet y tus cursos</p>
        </div>
      </div>
      <div className="mt-5">
        <BotonGoogle entrar={(s) => entrar(s.email)} fallo={setError} bloqueado={ocupado} />
        <Separador />
      </div>
      <form
        className="grid gap-3"
        onSubmit={async (ev) => {
          ev.preventDefault();
          setOcupado(true);
          setError(null);
          try {
            entrar((await (nuevo ? registrar(email, clave) : ingresar(email, clave))).email);
          } catch (e) {
            setError(mensaje(e));
          } finally {
            setOcupado(false);
          }
        }}
      >
        <label className="grid gap-1 text-sm font-bold">
          Correo
          <input className={campo} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tucorreo@ejemplo.com" />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Contraseña
          <input className={campo} type="password" autoComplete={nuevo ? "new-password" : "current-password"} minLength={nuevo ? 6 : undefined} required value={clave} onChange={(e) => setClave(e.target.value)} />
          {nuevo && <span className="text-xs font-semibold text-white/55">Mínimo 6 caracteres.</span>}
        </label>
        {error && (
          <p role="alert" className="rounded-xl border border-rose-300/40 bg-rose-300/10 px-4 py-3 text-sm font-semibold text-rose-200">
            {error}
          </p>
        )}
        <button disabled={ocupado} className={`${boton} fondo-marca`}>
          {ocupado ? (nuevo ? "Creando tu usuario…" : "Entrando…") : nuevo ? "Crear mi usuario" : "Entrar"}
        </button>
      </form>
      {!nuevo && (
        <div>
          <CrearClave email={email} fallo={setError} />
        </div>
      )}
      <p className="mt-4 text-sm text-white/70">
        {nuevo ? "¿Ya tienes usuario? " : "¿Primera vez? "}
        <button type="button" onClick={() => (setNuevo(!nuevo), setError(null))} className="font-bold text-cian underline underline-offset-4">
          {nuevo ? "Entra aquí" : "Crea tu usuario con tu correo"}
        </button>
        {nuevo ? "" : " o entra directo con Google."} Los pagos se hacen por PSE con InnovaPay.
      </p>
    </section>
  );
}

function Recarga({ wallet, falta, cerrar, creado, falloSesion }: { wallet: WalletReal; falta: number; cerrar: () => void; creado: (c: CobroCreado) => void; falloSesion: (e: unknown) => void }) {
  const minimo = wallet.firstLoad ? wallet.entry : wallet.minTopup;
  const sugerido = Math.max(minimo, Math.ceil(falta / 1000) * 1000);
  const montos = [...new Set([...(falta > 0 ? [sugerido] : []), ...wallet.amounts.filter((a) => a >= minimo)])].sort((a, b) => a - b);
  const [valor, setValor] = useState(String(falta > 0 ? sugerido : (montos.find((a) => a >= minimo) ?? minimo)));
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const n = Number(valor.replace(/\D/g, "")) || 0;
  const problema = n < minimo ? `${wallet.firstLoad ? "La primera carga" : "La recarga mínima"} es de ${pesos(minimo)}.` : n % 1000 !== 0 ? "La recarga va en miles de pesos." : null;

  async function pagar() {
    setOcupado(true);
    setError(null);
    try {
      creado(await api<CobroCreado>("academia/wallet", { cuerpo: { action: "recargar", amount: n } }));
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 401) falloSesion(e);
      setError(mensaje(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Recargar la wallet">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/10 bg-noche-800 p-6 sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-2xl font-black">Recargar con PSE</h2>
          <button onClick={cerrar} aria-label="Cerrar" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-xl font-bold">
            ×
          </button>
        </div>
        {falta > 0 && (
          <p className="mt-2 rounded-xl border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-sm font-semibold text-amber-100">
            Te faltan {pesos(falta)} para desbloquearlo.
          </p>
        )}
        <p className="mt-3 text-sm font-bold text-white/80">¿Cuánto quieres cargar?</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {montos.map((a) => (
            <button key={a} onClick={() => setValor(String(a))} className={`rounded-xl border px-3 py-3 text-base font-extrabold ${n === a ? "border-white bg-white text-noche-900" : "border-white/15 bg-white/5 text-white"}`}>
              {pesos(a)}
            </button>
          ))}
        </div>
        <label className="mt-3 grid gap-1 text-sm font-bold text-white/80">
          Otro valor
          <input id="valor-recarga" inputMode="numeric" value={n ? n.toLocaleString("es-CO") : ""} onChange={(e) => setValor(e.target.value.replace(/\D/g, "").slice(0, 8))} className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-lg font-extrabold text-white outline-none focus:border-cian" />
        </label>
        {(problema || error) && (
          <p role="alert" className="mt-3 rounded-xl border border-rose-300/40 bg-rose-300/10 px-3 py-2 text-sm font-semibold text-rose-200">
            {error ?? problema}
          </p>
        )}
        <button disabled={ocupado || Boolean(problema)} onClick={pagar} className={`${boton} fondo-marca mt-4 w-full text-lg`}>
          {ocupado ? "Preparando tu pago…" : `Pagar ${pesos(n)} con PSE`}
        </button>
        <p className="mt-3 text-xs text-white/55">El pago lo procesa InnovaPay. En el siguiente paso eliges tu banco; el saldo entra a tu wallet cuando el banco confirma.</p>
      </div>
    </div>
  );
}

function TarjetaPago({ pago, cerrar }: { pago: Pago; cerrar: () => void }) {
  const pagado = pago.estado === "pagado";
  const caido = pago.estado === "fallido" || pago.estado === "vencido";
  return (
    <section role="status" className={`mt-3 rounded-2xl border p-4 ${pagado ? "border-emerald-300/40 bg-emerald-300/10" : caido ? "border-rose-300/40 bg-rose-300/10" : "border-cian/50 bg-cian/10"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-black">
            {pagado ? `Recarga de ${pesos(pago.amount)} recibida ✓` : pago.estado === "fallido" ? "El banco rechazó el pago" : pago.estado === "vencido" ? "El pago venció sin completarse" : `Recarga de ${pesos(pago.amount)} lista para pagar`}
          </p>
          <p className="mt-1 text-sm text-white/80">
            {pagado
              ? pago.problema
                ? "Recibimos tu dinero, pero no se cargó solo a tu wallet. Te vamos a contactar para aplicarlo."
                : "El saldo ya está en tu wallet."
              : caido
                ? "No se cargó nada a tu wallet. Puedes intentarlo de nuevo."
                : pago.verificando
                  ? "Tu banco ya reportó el pago y lo estamos verificando. Puede tardar unos minutos."
                  : "Paga en la página segura de PSE. Esta pantalla se actualiza sola cuando tu banco confirme."}
          </p>
        </div>
        {(pagado || caido) && (
          <button onClick={cerrar} aria-label="Cerrar aviso" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-xl font-bold">
            ×
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {pago.estado === "pendiente" && pago.checkoutUrl && (
          <a href={pago.checkoutUrl} target="_blank" rel="noreferrer" className={`${boton} bg-white text-noche-900`}>
            Ir a pagar con PSE
          </a>
        )}
        {pago.estado === "pendiente" && <span className="text-sm font-semibold text-white/75">Esperando la confirmación del banco…</span>}
        {pagado && pago.payUrl && (
          <a href={pago.payUrl} target="_blank" rel="noreferrer" className="text-sm font-bold text-cian underline underline-offset-4">
            Ver mi recibo{pago.recibo ? ` n.º ${pago.recibo}` : ""}
          </a>
        )}
      </div>
    </section>
  );
}

function AulaCurso({ curso, volver, falloSesion, faltaSaldo, comprado }: { curso: CursoReal; volver: () => void; falloSesion: (e: unknown) => void; faltaSaldo: (falta: number) => void; comprado: (texto: string) => void }) {
  const [aula, setAula] = useState<Aula | null>(null);
  const [leccion, setLeccion] = useState<Leccion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const reproductor = useRef<HTMLDivElement>(null);

  const cargar = useCallback(async () => setAula(await api<Aula>(`academia/cursos/${curso.id}`)), [curso.id]);
  useEffect(() => {
    cargar().catch((e) => {
      falloSesion(e);
      setError(mensaje(e));
    });
  }, [cargar, falloSesion]);

  async function hacer(cuerpo: Record<string, unknown>, listo: string | null) {
    setOcupado(true);
    setError(null);
    try {
      await api(`academia/cursos/${curso.id}`, { cuerpo });
      await cargar();
      if (listo) comprado(listo);
    } catch (e) {
      if (e instanceof ErrorApi && e.datos.code === "saldo") faltaSaldo(Number(e.datos.missing) || 0);
      else {
        falloSesion(e);
        setError(mensaje(e));
      }
    } finally {
      setOcupado(false);
    }
  }

  async function ver(id: string) {
    setError(null);
    try {
      setLeccion(await api<Leccion>(`academia/cursos/${curso.id}?leccion=${encodeURIComponent(id)}`));
      reproductor.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      falloSesion(e);
      setError(mensaje(e));
    }
  }

  const actual = aula?.lessons.find((l) => l.id === leccion?.id) ?? null;
  return (
    <section className="mt-5">
      <button onClick={volver} className="text-sm font-bold text-white/70 hover:text-white">
        ← Volver a los cursos
      </button>

      <div ref={reproductor} id="reproductor" className="mt-3 scroll-mt-4">
        {leccion ? (
          <>
            <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
              {leccion.embed ? (
                <iframe src={leccion.embed} title={leccion.title} allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="absolute inset-0 h-full w-full" />
              ) : (
                <p className="absolute inset-0 grid place-items-center p-6 text-center text-white/75">Este video todavía no está cargado.</p>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 font-extrabold">
                <span className="block text-xs font-bold text-white/60">{leccion.module}</span>
                {leccion.title}
              </p>
              {actual && !actual.locked && aula && (aula.enrolled || !actual.preview || aula.modules.some((m) => m.owned && m.name === actual.module)) && (
                <button disabled={ocupado} onClick={() => hacer({ action: "avance", lessonId: actual.id, done: !actual.done }, null)} className={`${boton} border border-white/20 bg-white/5 py-2 text-sm`}>
                  {actual.done ? "Vista ✓" : "Marcar como vista"}
                </button>
              )}
            </div>
            {actual && !actual.locked && <PracticaClase key={leccion.id} cursoId={curso.id} leccionId={leccion.id} falloSesion={falloSesion} />}
            {leccion.resources.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                {leccion.resources.map((r) => (
                  <li key={r.url}>
                    <a href={r.url} target="_blank" rel="noreferrer" className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 font-semibold text-cian">
                      {r.name} ↗
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <Portada curso={curso} />
        )}
      </div>

      <h1 className="mt-4 text-2xl font-black leading-tight sm:text-3xl">{curso.title}</h1>
      <p className="mt-1 text-white/70">{curso.summary}</p>

      {error && (
        <p role="alert" className="mt-3 rounded-xl border border-rose-300/40 bg-rose-300/10 px-4 py-3 text-sm font-semibold text-rose-200">
          {error}
        </p>
      )}

      {!aula ? (
        !error && <p className="mt-4 text-white/70">Cargando el curso…</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-noche-800 p-4">
            {aula.enrolled ? (
              <p className="font-extrabold text-emerald-300">Curso completo desbloqueado ✓ · {aula.progress}% visto</p>
            ) : aula.course.price > 0 ? (
              <>
                <p className="text-sm text-white/80">
                  Curso completo: <b className="text-xl font-black text-white">{pesos(aula.fullPrice)}</b>
                </p>
                <button disabled={ocupado} onClick={() => hacer({ action: "pagar-saldo" }, `Listo: desbloqueaste el curso completo «${curso.title}».`)} className={`${boton} fondo-marca`}>
                  Desbloquear el curso
                </button>
              </>
            ) : (
              <>
                <p className="font-extrabold">Este curso es gratis</p>
                <button disabled={ocupado} onClick={() => hacer({ action: "inscribir" }, `Listo: ya tienes «${curso.title}».`)} className={`${boton} fondo-marca`}>
                  Inscribirme
                </button>
              </>
            )}
          </div>

          <ol className="mt-4 space-y-3">
            {aula.modules.map((m, i) => {
              const abiertoModulo = aula.enrolled || m.owned;
              return (
                <li key={m.name} className="rounded-2xl border border-white/10 bg-noche-800 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <div className="flex min-w-0 items-center gap-3">
                      {!abiertoModulo && <Icono nombre="candado" tam={36} />}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white/60">
                          Módulo {i + 1} · {m.lessons} {m.lessons === 1 ? "video" : "videos"}
                          {m.minutes ? ` · ${duracion(m.minutes)}` : ""}
                        </p>
                        <p className="font-extrabold leading-snug">{m.name || "Lecciones"}</p>
                      </div>
                    </div>
                    {abiertoModulo ? (
                      <span className="text-sm font-extrabold text-emerald-300">Desbloqueado ✓</span>
                    ) : (
                      <span className="text-xs font-semibold text-white/55">Con el curso</span>
                    )}
                  </div>
                  <ul className="mt-3 divide-y divide-white/5">
                    {aula.lessons
                      .filter((l) => l.module === m.name)
                      .map((l) => (
                        <li key={l.id}>
                          <button disabled={l.locked} onClick={() => ver(l.id)} className={`flex w-full items-center gap-3 py-2.5 text-left text-sm disabled:cursor-not-allowed ${l.locked ? "text-white/45" : "text-white hover:text-cian"} ${leccion?.id === l.id ? "font-extrabold text-cian" : ""}`}>
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-black">{l.done ? "✓" : l.locked ? "🔒" : "▶"}</span>
                            <span className="min-w-0 flex-1">{l.title}</span>
                            {l.preview && !abiertoModulo && <span className="rounded-full bg-emerald-300/15 px-2 py-0.5 text-[11px] font-bold text-emerald-200">Gratis</span>}
                            {l.minutes ? <span className="shrink-0 text-xs text-white/55">{l.minutes} min</span> : null}
                          </button>
                        </li>
                      ))}
                  </ul>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}

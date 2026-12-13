"use client";

// Ingreso del súper admin (Google o correo y contraseña). Lo usan el panel y la página «Conectar» del conector de Claude.
import Image from "next/image";
import { useState } from "react";
import { BotonGoogle, CrearClave, Separador } from "../google";
import { esSuperAdmin } from "@/lib/academia-demo";
import { ingresar, REAL, salir, soyAdmin } from "@/lib/nodus";

function Icono({ nombre, tam = 56 }: { nombre: string; tam?: number }) {
  return <Image src={`/iconos/${nombre}.webp`} alt="" width={tam} height={tam} className="shrink-0 rounded-2xl" style={{ width: tam, height: tam }} />;
}

export function Acceso({ entrar, demo = false, titulo = "Súper admin", subtitulo = "Solo para el dueño de la academia" }: { entrar: (email: string) => void; demo?: boolean; titulo?: string; subtitulo?: string }) {
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const campo = "w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-base text-white outline-none placeholder:text-white/40 focus:border-cian";
  // Solo pasa el dueño: a cualquier otro usuario se le cierra la sesión que acaba de abrir.
  const revisar = async (correo: string) => {
    if (await (REAL ? soyAdmin() : esSuperAdmin(correo))) return entrar(correo);
    salir();
    setError("Este usuario no tiene permiso de súper admin.");
  };
  return (
    <main className="mx-auto max-w-md px-4 pb-24 pt-10">
      <section className="rounded-3xl border border-white/10 bg-noche-800 p-6">
        <div className="flex items-center gap-3">
          <Icono nombre="candado" tam={56} />
          <div>
            <h1 className="text-2xl font-black">{titulo}</h1>
            <p className="text-sm text-white/70">{subtitulo}</p>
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
      {demo && (
        <a href="/academia/admin?vista=demo" className="mt-4 block rounded-2xl border border-white/15 bg-white/5 px-5 py-4 text-center text-sm font-extrabold text-white hover:bg-white/10">
          Ver el panel sin entrar
          <span className="mt-0.5 block text-xs font-semibold text-white/60">Demostración con datos de ejemplo</span>
        </a>
      )}
    </main>
  );
}

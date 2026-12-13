"use client";

// Página «Conectar» del conector de Claude (OAuth): la app de Claude la abre al oprimir «Conectar». El súper admin
// entra con su cuenta y oprime «Permitir»; Nodus devuelve a Claude un código de un solo uso. El servidor vuelve a
// comprobar que quien permite es el súper admin y que la dirección de regreso es la de la app de Claude.
import Image from "next/image";
import { useEffect, useState } from "react";
import { esSuperAdmin } from "@/lib/academia-demo";
import { api, ErrorApi, leerSesion, salir } from "@/lib/nodus";
import { Acceso } from "../admin/acceso";

type Cliente = { nombre: string; regresaA: string };
const CAMPOS = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state", "scope", "resource"] as const;

export default function Conectar() {
  const [params, setParams] = useState<Record<string, string> | null>(null);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [admin, setAdmin] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const p = Object.fromEntries(CAMPOS.map((k) => [k, q.get(k) ?? ""]));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la dirección solo existe en el navegador
    setParams(p);
    api<Cliente>(`oauth/cliente?client_id=${encodeURIComponent(p.client_id)}&redirect_uri=${encodeURIComponent(p.redirect_uri)}`, { publico: true })
      .then(setCliente)
      .catch((e) => setError(e instanceof ErrorApi ? e.message : "Esta conexión no es válida."));
    const s = leerSesion();
    if (!s) return setAdmin(null);
    esSuperAdmin(s.email).then((ok) => setAdmin(ok ? s.email : null));
  }, []);

  async function permitir() {
    if (!params) return;
    setOcupado(true);
    setError(null);
    try {
      const r = await api<{ redirect: string }>("oauth/autorizar", { cuerpo: params });
      window.location.href = r.redirect;
    } catch (e) {
      setOcupado(false);
      if (e instanceof ErrorApi && e.estado === 401) return setAdmin(null);
      setError(e instanceof Error ? e.message : "No se pudo conectar.");
    }
  }

  function cancelar() {
    if (!params?.redirect_uri || !cliente) return window.history.back();
    const u = new URL(params.redirect_uri);
    u.searchParams.set("error", "access_denied");
    if (params.state) u.searchParams.set("state", params.state);
    window.location.href = u.toString();
  }

  if (admin === undefined || !params) return <main className="mx-auto max-w-md px-4 py-10 text-white/70">Cargando…</main>;
  if (!admin) return <Acceso entrar={setAdmin} titulo="Conectar con Claude" subtitulo="Entra con tu cuenta de súper admin de Nodus" />;

  return (
    <main className="mx-auto max-w-md px-4 pb-24 pt-10">
      <section className="rounded-3xl border border-white/10 bg-noche-800 p-6">
        <div className="flex items-center gap-3">
          <Image src="/iconos/ia.webp" alt="" width={56} height={56} className="rounded-2xl" />
          <div>
            <h1 className="text-2xl font-black">Conectar con Claude</h1>
            <p className="text-sm text-white/70">{admin.toLowerCase()}</p>
          </div>
        </div>
        {cliente && (
          <>
            <p className="mt-5 text-[15px] text-white/90">
              <strong className="text-white">{cliente.nombre}</strong> quiere conectarse a Nodus Academy como súper admin.
            </p>
            <ul className="mt-3 space-y-1.5 text-sm text-white/75">
              <li>• Ver el estado de la academia, los cursos, los videos y los pagos.</li>
              <li>• Crear y editar cursos en borrador, proyectos, pensum y guiones.</li>
              <li>• Publicar o mandar clases a la fábrica solo después de preguntarte.</li>
            </ul>
            <p className="mt-3 text-xs text-white/55">Vuelve a {cliente.regresaA}. Puedes quitar el acceso cuando quieras en el panel → pestaña Claude.</p>
          </>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-rose-300/40 bg-rose-300/10 px-4 py-3 text-sm font-semibold text-rose-200">
            {error}
          </p>
        )}
        <div className="mt-5 flex gap-2">
          <button onClick={permitir} disabled={ocupado || !cliente} className="fondo-marca flex-1 rounded-xl px-5 py-3 font-extrabold disabled:opacity-50">
            {ocupado ? "Conectando…" : "Permitir"}
          </button>
          <button onClick={cancelar} disabled={ocupado} className="rounded-xl border border-white/20 px-5 py-3 font-bold text-white/80">
            Cancelar
          </button>
        </div>
        <button
          onClick={() => {
            salir();
            setAdmin(null);
          }}
          className="mt-4 text-xs text-white/55 underline underline-offset-4"
        >
          Entrar con otra cuenta
        </button>
      </section>
    </main>
  );
}

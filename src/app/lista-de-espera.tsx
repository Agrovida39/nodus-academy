"use client";

import { useState } from "react";

type Estado = "inicial" | "enviando" | "listo" | "error";

const campo =
  "w-full rounded-xl border border-white/15 bg-white/[.06] px-4 py-3 text-white placeholder:text-white/45 outline-none focus:border-cian";

export function ListaDeEspera() {
  const [estado, setEstado] = useState<Estado>("inicial");

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEstado("enviando");
    const datos = new FormData(e.currentTarget);
    const cuerpo = new URLSearchParams();
    datos.forEach((valor, clave) => cuerpo.append(clave, String(valor)));
    try {
      const r = await fetch("/__forms.html", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: cuerpo.toString(),
      });
      setEstado(r.ok ? "listo" : "error");
    } catch {
      setEstado("error");
    }
  }

  if (estado === "listo")
    return (
      <p role="status" className="rounded-2xl border border-cian/40 bg-cian/10 p-6 text-lg font-semibold">
        Quedaste en la lista. Te escribimos apenas abramos inscripciones.
      </p>
    );

  return (
    <form onSubmit={enviar} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="form-name" value="lista-de-espera" />
      <input name="apodo" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <input name="nombre" required placeholder="Tu nombre" aria-label="Tu nombre" autoComplete="name" className={campo} />
      <input name="empresa" placeholder="Tu empresa" aria-label="Tu empresa" autoComplete="organization" className={campo} />
      <input
        name="email"
        type="email"
        required
        placeholder="tu@empresa.com"
        aria-label="Correo"
        autoComplete="email"
        className={`${campo} sm:col-span-2`}
      />
      <button
        type="submit"
        disabled={estado === "enviando"}
        className="fondo-marca rounded-xl px-6 py-3.5 font-bold text-white transition hover:brightness-110 disabled:opacity-60 sm:col-span-2"
      >
        {estado === "enviando" ? "Enviando…" : "Avísenme cuando abran"}
      </button>
      {estado === "error" && (
        <p role="alert" className="text-sm text-magenta sm:col-span-2">
          No pudimos guardar tus datos. Inténtalo de nuevo en un momento.
        </p>
      )}
    </form>
  );
}

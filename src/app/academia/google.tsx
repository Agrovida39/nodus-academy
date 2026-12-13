"use client";

// Botón «Entrar con Google» de la academia: abre la ventana de Google del proyecto de usuarios de Nodus.

import { useEffect, useState } from "react";
import { enviarEnlaceClave, ingresarConGoogle, prepararGoogle, type Sesion } from "@/lib/innova";

export function BotonGoogle({ entrar, fallo, bloqueado = false }: { entrar: (s: Sesion) => void | Promise<void>; fallo: (mensaje: string | null) => void; bloqueado?: boolean }) {
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    prepararGoogle().catch(() => {});
  }, []);
  return (
    <button
      type="button"
      disabled={ocupado || bloqueado}
      onClick={async () => {
        setOcupado(true);
        fallo(null);
        try {
          await entrar(await ingresarConGoogle());
        } catch (e) {
          fallo(e instanceof Error ? e.message : "No pudimos entrar con Google.");
        } finally {
          setOcupado(false);
        }
      }}
      className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-5 py-3 font-extrabold text-neutral-900 transition hover:bg-white/90 disabled:opacity-50"
    >
      <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
      {ocupado ? "Abriendo Google…" : "Entrar con Google"}
    </button>
  );
}

export function Separador() {
  return (
    <p className="my-4 flex items-center gap-3 text-xs font-bold text-white/45">
      <span className="h-px flex-1 bg-white/15" />o con tu correo
      <span className="h-px flex-1 bg-white/15" />
    </p>
  );
}

/** «No tengo contraseña»: manda al correo escrito el enlace para crearla. Sirve a quien siempre ha entrado con Google. */
export function CrearClave({ email, fallo }: { email: string; fallo: (mensaje: string | null) => void }) {
  const [estado, setEstado] = useState<"" | "enviando" | "enviado">("");
  const [destino, setDestino] = useState("");
  if (estado === "enviado")
    return (
      <p role="status" className="mt-4 rounded-xl border border-emerald-300/40 bg-emerald-300/10 px-4 py-3 text-sm font-semibold text-emerald-100">
        Si {destino} tiene usuario, le llegó un correo con el enlace para crear la contraseña. Ábrelo, créala y vuelve aquí a entrar. Revisa también la carpeta de spam.
      </p>
    );
  return (
    <button
      type="button"
      disabled={estado === "enviando"}
      onClick={async () => {
        const correo = email.trim();
        if (!/^\S+@\S+\.\S+$/.test(correo)) return fallo("Escribe tu correo arriba y vuelve a tocar «No tengo contraseña».");
        setEstado("enviando");
        fallo(null);
        try {
          await enviarEnlaceClave(correo);
          setDestino(correo);
          setEstado("enviado");
        } catch (e) {
          setEstado("");
          fallo(e instanceof Error ? e.message : "No pudimos enviar el correo.");
        }
      }}
      className="mt-4 text-sm font-bold text-cian underline underline-offset-4 disabled:opacity-50"
    >
      {estado === "enviando" ? "Enviando el correo…" : "No tengo contraseña o la olvidé"}
    </button>
  );
}

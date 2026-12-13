"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { adminGuardado, leerSesion } from "@/lib/nodus";

export function NavAcademia() {
  const ruta = usePathname();
  // Un solo ingreso para todos: quien no ha entrado ve «Ingresar»; un estudiante, «Mi panel»; y solo a un correo
  // autorizado (lo reconoce el servidor al entrar) le aparece «Súper admin».
  const [sesion, setSesion] = useState<"no" | "si" | "admin">("no");
  useEffect(() => {
    const ver = () => setSesion(!leerSesion() ? "no" : adminGuardado() ? "admin" : "si");
    ver();
    window.addEventListener("nodus-sesion", ver);
    window.addEventListener("storage", ver);
    return () => {
      window.removeEventListener("nodus-sesion", ver);
      window.removeEventListener("storage", ver);
    };
  }, [ruta]);
  const TABS = [
    { href: "/academia", texto: "Cursos" },
    sesion === "admin" ? { href: "/academia/admin", texto: "Súper admin" } : { href: "/academia/estudiante", texto: sesion === "si" ? "Mi panel" : "Ingresar" },
  ];
  return (
    <nav aria-label="Secciones de la academia" className="flex gap-1.5 overflow-x-auto pb-1">
      {TABS.map((t) => {
        const activa = ruta === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={activa ? "page" : undefined}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition ${
              activa ? "fondo-marca text-white" : "border border-white/15 bg-white/5 text-white/80 hover:bg-white/10"
            }`}
          >
            {t.texto}
          </Link>
        );
      })}
    </nav>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { leerSesion } from "@/lib/nodus";

export function NavAcademia() {
  const ruta = usePathname();
  // Quien todavía no ha entrado ve «Ingresar»; con la sesión abierta, «Mi panel».
  const [conSesion, setConSesion] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la sesión vive en el navegador
    setConSesion(Boolean(leerSesion()));
  }, [ruta]);
  const TABS = [
    { href: "/academia", texto: "Cursos" },
    { href: "/academia/estudiante", texto: conSesion ? "Mi panel" : "Ingresar" },
    { href: "/academia/admin", texto: "Súper admin" },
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

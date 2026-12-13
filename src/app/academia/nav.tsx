"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/academia", texto: "Propuesta" },
  { href: "/academia/estudiante", texto: "Estudiante" },
  { href: "/academia/admin", texto: "Súper admin" },
];

export function NavAcademia() {
  const ruta = usePathname();
  return (
    <nav aria-label="Secciones de la propuesta" className="flex gap-1.5 overflow-x-auto pb-1">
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

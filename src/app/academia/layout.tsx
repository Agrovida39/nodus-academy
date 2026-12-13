import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { NavAcademia } from "./nav";

export const metadata: Metadata = {
  title: "Propuesta de la academia · Nodus Academy IA",
  description: "Propuesta de funcionamiento de la academia: cursos, wallet recargable, pagos por PSE y paneles.",
  robots: { index: false, follow: false },
};

export default function AcademiaLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-noche-900">
      <p className="bg-magenta/90 px-4 py-1.5 text-center text-xs font-bold text-noche-950">
        {process.env.NEXT_PUBLIC_INNOVA_CUENTA ? "En Estudiante los pagos son reales (PSE por InnovaPay) · Propuesta y Súper admin muestran datos de ejemplo" : "Prototipo de la propuesta · precios y datos de ejemplo · ningún pago es real"}
      </p>
      <header className="z-30 border-b sm:sticky sm:top-0 border-white/10 bg-noche-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/" className="w-fit rounded-lg bg-white px-3 py-1.5">
            <Image src="/brand/nodus-academy-ia.webp" alt="Nodus Academy IA" width={900} height={300} className="h-7 w-auto" />
          </Link>
          <NavAcademia />
        </div>
      </header>
      {children}
    </div>
  );
}

import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat", display: "swap" });

const descripcion =
  "Cursos para implementar inteligencia artificial en tu empresa, enseñados por el equipo que ya la puso a trabajar en sus propias plataformas.";

export const metadata: Metadata = {
  metadataBase: new URL("https://nodus-academy.netlify.app"),
  title: "Nodus Academy IA · Implementa IA en tu empresa",
  description: descripcion,
  openGraph: {
    title: "Nodus Academy IA",
    description: descripcion,
    images: [{ url: "/brand/og.jpg", width: 1200, height: 630 }],
    locale: "es_CO",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={montserrat.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}

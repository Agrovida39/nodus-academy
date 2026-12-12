import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nodus Academy IA",
  description: "Cursos prácticos de IA para empresas",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body className="bg-ink-900 text-fg">
        {children}
      </body>
    </html>
  );
}

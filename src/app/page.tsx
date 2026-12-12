"use client";

import Link from "next/link";
import { useState } from "react";

const SUCCESS_CASES = [
  {
    name: "Agrovida",
    website: "agrovidacol.com",
    domain: "agrovidacol.com",
    description: "Plataforma de distribución agrícola que integró IA en su cadena de suministro",
    stats: [
      { label: "Mejora de eficiencia", value: "45%" },
      { label: "Reducción de costos", value: "32%" },
    ],
  },
  {
    name: "Innovaloft",
    website: "innovaloft.com",
    domain: "innovaloft.com",
    description: "Plataforma de inversión inmobiliaria que implementó IA en análisis de proyectos",
    stats: [
      { label: "Tiempo de análisis", value: "-60%" },
      { label: "ROI mejorado", value: "+28%" },
    ],
  },
  {
    name: "Agrovida Token",
    website: "agrovidatoken.com",
    domain: "agrovidatoken.com",
    description: "Tokenización agrícola con IA para predicción de cosechas",
    stats: [
      { label: "Precisión predictiva", value: "91%" },
      { label: "Riesgo reducido", value: "38%" },
    ],
  },
  {
    name: "Soy Fungi",
    website: "soyfungi.com",
    domain: "soyfungi.com",
    description: "Plataforma de cultivo de hongos que automatizó procesos con IA",
    stats: [
      { label: "Automatización", value: "78%" },
      { label: "Rendimiento", value: "+52%" },
    ],
  },
  {
    name: "iAgro",
    website: "iagro.bio",
    domain: "iagro.bio",
    description: "Plataforma de análisis agrícola con IA para optimizar cultivos",
    stats: [
      { label: "Productividad", value: "+41%" },
      { label: "Consumo de agua", value: "-35%" },
    ],
  },
];

export default function Home() {
  const [selectedCase, setSelectedCase] = useState(SUCCESS_CASES[0]);

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-ink-950 via-ink-900 to-ink-800 px-4 py-20 md:py-32">
        <div className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 rounded-full bg-brand-500/5 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-0 h-96 w-96 rounded-full bg-brand-400/5 blur-3xl" />

        <div className="relative mx-auto max-w-4xl">
          <div className="mb-6 inline-block rounded-full border border-brand-500/50 bg-brand-500/10 px-4 py-2">
            <span className="text-sm font-semibold uppercase tracking-wider text-brand-300">Nodus Academy IA</span>
          </div>

          <h1 className="mb-6 font-display text-5xl font-black leading-tight md:text-6xl">
            Implementa IA en tu empresa
            <span className="bg-gradient-to-r from-brand-300 to-brand-500 bg-clip-text text-transparent"> con confianza</span>
          </h1>

          <p className="mb-8 text-xl text-fg/80 md:text-2xl">
            Cursos prácticos diseñados por empresas que ya ganaron con IA. De aerodinámicos, seguros y medibles.
          </p>

          <div className="flex flex-col gap-4 sm:flex-row">
            <a href="#courses" className="inline-block rounded-xl bg-brand-500 px-8 py-3 font-semibold text-ink-900 hover:bg-brand-400">
              Explorar Cursos
            </a>
            <a href="#newsletter" className="inline-block rounded-xl border border-brand-500 px-8 py-3 font-semibold text-brand-300 hover:bg-brand-500/10">
              Recibir Actualizaciones
            </a>
          </div>
        </div>
      </section>

      {/* Success Cases */}
      <section className="px-4 py-20">
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 text-center">
            <h2 className="mb-4 text-4xl font-black">Casos de Éxito</h2>
            <p className="text-lg text-fg/70">Empresas reales que transformaron su negocio con IA</p>
          </div>

          <div className="grid gap-8 md:grid-cols-2">
            <div className="space-y-3">
              {SUCCESS_CASES.map((case_, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedCase(case_)}
                  className={`w-full rounded-2xl border px-6 py-4 text-left transition-all ${
                    selectedCase.domain === case_.domain
                      ? "border-brand-500/50 bg-brand-500/10"
                      : "border-white/10 bg-white/5 hover:border-brand-500/30"
                  }`}
                >
                  <p className="font-bold text-fg">{case_.name}</p>
                  <p className="text-sm text-fg/60">{case_.website}</p>
                </button>
              ))}
            </div>

            <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-white/10 to-white/5 p-8">
              <h3 className="mb-2 text-3xl font-bold">{selectedCase.name}</h3>
              <p className="text-brand-300">{selectedCase.website}</p>
              <p className="mb-6 mt-6 text-lg text-fg/85">{selectedCase.description}</p>

              <div className="space-y-4">
                {selectedCase.stats.map((stat, idx) => (
                  <div key={idx} className="flex items-baseline justify-between rounded-xl bg-white/5 p-4">
                    <span className="text-sm font-medium text-fg/70">{stat.label}</span>
                    <span className="text-2xl font-bold text-brand-300">{stat.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Footer */}
      <section id="courses" className="border-t border-white/10 px-4 py-16">
        <div className="mx-auto max-w-4xl text-center">
          <h2 className="mb-6 text-3xl font-black">¿Listo para transformar tu empresa?</h2>
          <p className="mb-8 text-lg text-fg/70">
            Únete a líderes empresariales que ya están implementando IA estratégicamente.
          </p>

          <div className="flex flex-col gap-4 sm:flex-row sm:justify-center">
            <a href="/cursos" className="inline-block rounded-xl bg-brand-500 px-8 py-3 font-semibold text-ink-900 hover:bg-brand-400">
              Ver Todos los Cursos
            </a>
            <a href="mailto:info@nodus.academy" className="inline-block rounded-xl border border-brand-500 px-8 py-3 font-semibold text-brand-300 hover:bg-brand-500/10">
              Contactar Ventas
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

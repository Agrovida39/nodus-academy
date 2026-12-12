"use client";

import { useState } from "react";

const SUCCESS_CASES = [
  {
    name: "Agrovida",
    logo: "🌾",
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
    logo: "🏢",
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
    logo: "🪙",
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
    logo: "🍄",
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
    logo: "🌱",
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
      <section className="relative overflow-hidden bg-gradient-to-br from-ink-950 via-ink-900 to-ink-800 px-4 py-16 md:py-24">
        <div className="pointer-events-none absolute -right-40 top-0 h-96 w-96 rounded-full bg-brand-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-40 -bottom-40 h-96 w-96 rounded-full bg-brand-400/10 blur-3xl" />

        <div className="relative mx-auto max-w-6xl">
          {/* Logo Section */}
          <div className="mb-8 flex justify-center">
            <div className="text-6xl md:text-7xl font-black">
              <span className="bg-gradient-to-r from-brand-300 via-brand-500 to-purple-500 bg-clip-text text-transparent">NODUS</span>
            </div>
          </div>

          <div className="text-center mb-12">
            <p className="text-brand-300 text-lg font-semibold mb-2">En bloque somos más fuertes</p>
            <h1 className="font-display text-5xl md:text-7xl font-black leading-tight mb-6">
              Implementa IA en tu empresa
            </h1>
            <p className="text-xl text-fg/80 max-w-2xl mx-auto mb-8">
              Cursos prácticos diseñados por <span className="text-brand-300 font-semibold">empresas reales</span> que ya ganaron con IA. Resultados medibles. Implementación segura.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <a href="#cases" className="inline-block rounded-xl bg-gradient-to-r from-brand-400 to-brand-500 px-8 py-4 font-semibold text-ink-900 hover:shadow-lg hover:shadow-brand-500/50 transition-all">
                Ver Casos de Éxito
              </a>
              <a href="#courses" className="inline-block rounded-xl border-2 border-brand-500 px-8 py-4 font-semibold text-brand-300 hover:bg-brand-500/10 transition-all">
                Explorar Cursos
              </a>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-3 gap-4 max-w-2xl mx-auto text-center pt-8">
            <div>
              <p className="text-3xl font-bold text-brand-300">5+</p>
              <p className="text-sm text-fg/60">Empresas en éxito</p>
            </div>
            <div>
              <p className="text-3xl font-bold text-brand-300">+40%</p>
              <p className="text-sm text-fg/60">Mejora promedio</p>
            </div>
            <div>
              <p className="text-3xl font-bold text-brand-300">12+</p>
              <p className="text-sm text-fg/60">Cursos diseñados</p>
            </div>
          </div>
        </div>
      </section>

      {/* Success Cases Section */}
      <section id="cases" className="px-4 py-20 bg-gradient-to-b from-ink-800 to-ink-900">
        <div className="mx-auto max-w-6xl">
          <div className="mb-16 text-center">
            <h2 className="mb-4 font-display text-5xl font-black">Casos de Éxito</h2>
            <p className="text-xl text-fg/70">Empresas que transformaron su negocio con IA</p>
          </div>

          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-5 mb-12">
            {SUCCESS_CASES.map((case_, idx) => (
              <button
                key={idx}
                onClick={() => setSelectedCase(case_)}
                className={`group rounded-2xl border-2 p-6 text-center transition-all ${
                  selectedCase.domain === case_.domain
                    ? "border-brand-500 bg-brand-500/20 shadow-lg shadow-brand-500/30"
                    : "border-white/10 bg-white/5 hover:border-brand-500/50 hover:bg-brand-500/10"
                }`}
              >
                <div className="text-5xl mb-3">{case_.logo}</div>
                <p className="font-bold text-fg">{case_.name}</p>
                <p className="text-xs text-fg/60 mt-1">{case_.website}</p>
              </button>
            ))}
          </div>

          {/* Selected Case Details */}
          <div className="rounded-3xl border-2 border-brand-500/30 bg-gradient-to-br from-brand-500/10 to-brand-500/5 p-8 md:p-12">
            <div className="flex items-center gap-6 mb-6">
              <div className="text-7xl">{selectedCase.logo}</div>
              <div>
                <h3 className="text-4xl font-bold text-fg">{selectedCase.name}</h3>
                <p className="text-brand-300 text-lg">{selectedCase.website}</p>
              </div>
            </div>

            <p className="text-lg text-fg/85 mb-8">{selectedCase.description}</p>

            <div className="grid grid-cols-2 gap-6 mb-8">
              {selectedCase.stats.map((stat, idx) => (
                <div key={idx} className="rounded-2xl bg-gradient-to-br from-white/10 to-white/5 p-6">
                  <p className="text-sm text-fg/60 mb-2">{stat.label}</p>
                  <p className="text-4xl font-black text-brand-300">{stat.value}</p>
                </div>
              ))}
            </div>

            <a
              href={`https://${selectedCase.domain}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-brand-300 font-semibold hover:text-brand-200 transition-colors"
            >
              Visitar sitio → {selectedCase.website}
            </a>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section id="courses" className="border-t border-white/10 bg-gradient-to-b from-ink-900 to-ink-950 px-4 py-20">
        <div className="mx-auto max-w-4xl text-center">
          <h2 className="mb-6 font-display text-5xl font-black">¿Listo para transformar tu empresa?</h2>
          <p className="mb-8 text-xl text-fg/70">
            Únete a líderes empresariales que ya están implementando IA estratégicamente.
          </p>

          <div className="flex flex-col gap-4 sm:flex-row sm:justify-center">
            <a href="https://nodus-academy.netlify.app/cursos" className="inline-block rounded-xl bg-gradient-to-r from-brand-400 to-brand-500 px-8 py-4 font-semibold text-ink-900 hover:shadow-lg hover:shadow-brand-500/50 transition-all">
              Ver Todos los Cursos
            </a>
            <a href="mailto:info@nodus.academy" className="inline-block rounded-xl border-2 border-brand-500 px-8 py-4 font-semibold text-brand-300 hover:bg-brand-500/10 transition-all">
              Contactar Ventas
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-ink-950 px-4 py-12">
        <div className="mx-auto max-w-6xl text-center">
          <p className="text-fg/60">© 2024 Nodus Academy. Todos los derechos reservados.</p>
          <p className="text-fg/40 text-sm mt-4">En bloque somos más fuertes</p>
        </div>
      </footer>
    </div>
  );
}

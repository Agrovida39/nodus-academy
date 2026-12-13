import Image from "next/image";
import { ListaDeEspera } from "./lista-de-espera";
import { VideosCortos } from "./videos-cortos";

type Caso = {
  nombre: string;
  dominio?: string;
  queEs: string;
  logo: { src: string; ancho: number; alto: number };
};

const CASOS: Caso[] = [
  {
    nombre: "Agrovida",
    dominio: "agrovidacol.com",
    queEs: "Del campo a tu mesa: productos del agro con inventario, pedidos y ventas en una sola operación.",
    logo: { src: "/logos/agrovida.webp", ancho: 640, alto: 169 },
  },
  {
    nombre: "INNOVA",
    dominio: "innovaloft.com",
    queEs: "Plataforma para gestionar y vender proyectos inmobiliarios de manera inteligente.",
    logo: { src: "/logos/innovaloft.webp", ancho: 320, alto: 320 },
  },
  {
    nombre: "IAgro",
    dominio: "iagro.bio",
    queEs: "Inteligencia que conecta el campo.",
    logo: { src: "/logos/iagro.webp", ancho: 640, alto: 253 },
  },
  {
    nombre: "TokenAgrovida",
    dominio: "agrovidatoken.com",
    queEs: "Tokenización aplicada al agro.",
    logo: { src: "/logos/tokenagrovida.webp", ancho: 640, alto: 160 },
  },
  {
    nombre: "Soy Fungi",
    dominio: "soyfungi.com",
    queEs: "Mercado de productores verificados de hongos.",
    logo: { src: "/logos/soyfungi.webp", ancho: 480, alto: 315 },
  },
  {
    nombre: "InnovaPay",
    queEs: "Los pagos en línea de la plataforma INNOVA.",
    logo: { src: "/logos/innovapay.webp", ancho: 640, alto: 303 },
  },
  {
    nombre: "FungiPay",
    dominio: "fungipay.co",
    queEs: "Los pagos del ecosistema Soy Fungi.",
    logo: { src: "/logos/fungipay.webp", ancho: 640, alto: 508 },
  },
];

const PILARES = [
  {
    n: "01",
    titulo: "IA puesta a trabajar",
    texto:
      "Cómo llevar la inteligencia artificial a ventas, atención, operación y finanzas de tu empresa, paso a paso y con tus propios procesos.",
  },
  {
    n: "02",
    titulo: "Lo que importa saber hoy",
    texto:
      "Los conocimientos que pesan en una era de cambio: qué herramientas valen la pena, cuáles son moda y cómo decidir sin perder tiempo ni dinero.",
  },
  {
    n: "03",
    titulo: "De la idea a la implementación",
    texto:
      "No es teoría. Cada curso termina con algo funcionando en tu negocio, enseñado por quienes ya lo montaron en plataformas reales.",
  },
];

function Logo({ caso }: { caso: Caso }) {
  return (
    <div className="flex h-36 items-center justify-center rounded-2xl bg-white p-5">
      <Image
        src={caso.logo.src}
        alt={`Logo de ${caso.nombre}`}
        width={caso.logo.ancho}
        height={caso.logo.alto}
        sizes="280px"
        className="max-h-full w-auto object-contain"
      />
    </div>
  );
}

export default function Home() {
  return (
    <>
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <a href="#inicio" className="rounded-xl bg-white px-4 py-2 shadow-lg shadow-black/30">
            <Image src="/brand/nodus-academy-ia.webp" alt="Nodus Academy IA" width={900} height={300} priority className="h-9 w-auto sm:h-11" />
          </a>
          <nav className="flex items-center gap-3 text-sm font-semibold text-white/85 md:gap-8">
            <a href="#academia" className="hidden hover:text-white md:inline">La academia</a>
            <a href="#casos" className="hidden hover:text-white md:inline">Casos de éxito</a>
            <a href="/academia" className="hidden hover:text-white md:inline">Cursos</a>
            <a href="/academia/estudiante" className="fondo-marca rounded-full px-5 py-2.5 text-white hover:brightness-110">Ingresar</a>
          </nav>
        </div>
      </header>

      <main id="inicio">
        <section className="relative isolate overflow-hidden">
          <Image src="/brand/hero-bloques.webp" alt="" fill priority sizes="100vw" className="-z-20 object-cover" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-noche-900/80 via-noche-900/75 to-noche-900" />
          <div className="mx-auto max-w-6xl px-5 pb-24 pt-40 md:pb-32 md:pt-52">
            <p className="inline-flex items-center gap-2 rounded-full border border-cian/40 bg-noche-900/60 px-4 py-1.5 text-xs font-bold uppercase tracking-[.2em] text-cian">
              <span className="h-2 w-2 rounded-full bg-cian" /> Laboratorio y academia
            </p>
            <h1 className="mt-6 max-w-4xl text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl md:text-7xl">
              Aprende a implementar <span className="texto-marca">inteligencia artificial</span> en tu empresa
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-white/85 md:text-xl">
              Cursos prácticos para empresas, enseñados por el equipo que ya puso la IA a trabajar en sus propias
              plataformas. Sin humo: lo que funciona, cómo se monta y cuánto cuesta.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              {process.env.NEXT_PUBLIC_ACADEMIA_REAL === "1" ? (
                <a href="/academia" className="fondo-marca rounded-xl px-7 py-4 text-center font-bold text-white shadow-lg shadow-azul/40 hover:brightness-110">
                  Ver los cursos
                </a>
              ) : (
                <a href="#lista" className="fondo-marca rounded-xl px-7 py-4 text-center font-bold text-white shadow-lg shadow-azul/40 hover:brightness-110">
                  Quiero entrar a la lista de espera
                </a>
              )}
              <a href="#casos" className="rounded-xl border border-white/30 bg-white/5 px-7 py-4 text-center font-bold text-white backdrop-blur hover:bg-white/10">
                Ver casos de éxito
              </a>
            </div>
          </div>
        </section>

        <section aria-label="Videos cortos de IA en acción" className="border-y border-white/10 bg-noche-950">
          <div className="mx-auto max-w-6xl px-5 pb-16 pt-10">
            <p className="text-center text-xs font-bold uppercase tracking-[.22em] text-white/60">
              Lo que enseñamos ya funciona
            </p>
            <h2 className="mx-auto mb-8 mt-2 max-w-xl text-center text-2xl font-black tracking-tight md:text-3xl">
              Agro, propiedad raíz, series y comerciales: <span className="texto-marca">todo hecho con IA</span>
            </h2>
            <VideosCortos />
          </div>
        </section>

        <section id="academia" className="rejilla scroll-mt-10">
          <div className="mx-auto max-w-6xl px-5 py-20 md:py-28">
            <p className="text-sm font-bold uppercase tracking-[.2em] text-cian">La academia</p>
            <h2 className="mt-3 max-w-3xl text-3xl font-black tracking-tight md:text-5xl">
              La tecnología avanza a pasos gigantes. Tu empresa también puede.
            </h2>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {PILARES.map((p) => (
                <article key={p.n} className="rounded-3xl border border-white/10 bg-noche-800/80 p-7 backdrop-blur">
                  <p className="texto-marca text-4xl font-black">{p.n}</p>
                  <h3 className="mt-4 text-xl font-extrabold">{p.titulo}</h3>
                  <p className="mt-3 leading-relaxed text-white/75">{p.texto}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="casos" className="scroll-mt-10 bg-noche-950">
          <div className="mx-auto max-w-6xl px-5 py-20 md:py-28">
            <p className="text-sm font-bold uppercase tracking-[.2em] text-magenta">Casos de éxito</p>
            <h2 className="mt-3 max-w-3xl text-3xl font-black tracking-tight md:text-5xl">
              No enseñamos desde la teoría. Enseñamos desde lo que construimos.
            </h2>
            <p className="mt-4 max-w-2xl text-lg text-white/75">
              Siete proyectos en operación donde la inteligencia artificial ya hace parte del trabajo diario.
            </p>
            <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {CASOS.map((c) => (
                <li key={c.nombre} className="flex flex-col rounded-3xl border border-white/10 bg-noche-800 p-5">
                  <Logo caso={c} />
                  <h3 className="mt-5 text-xl font-extrabold">{c.nombre}</h3>
                  <p className="mt-2 flex-1 text-white/75">{c.queEs}</p>
                  {c.dominio && (
                    <a
                      href={`https://${c.dominio}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-5 inline-flex items-center gap-2 font-bold text-cian hover:underline"
                    >
                      {c.dominio} <span aria-hidden="true">↗</span>
                    </a>
                  )}
                </li>
              ))}
              <li className="fondo-marca flex flex-col justify-between rounded-3xl p-7">
                <h3 className="text-2xl font-black leading-tight">¿Tu empresa es el próximo caso?</h3>
                <a href="#lista" className="mt-6 inline-block rounded-xl bg-white px-5 py-3 text-center font-bold text-noche-900 hover:bg-white/90">
                  Entrar a la lista de espera
                </a>
              </li>
            </ul>
          </div>
        </section>

        <section id="lista" className="scroll-mt-10">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 md:grid-cols-2 md:py-28">
            <Image
              src="/brand/en-bloque.webp"
              alt="En bloque somos más fuertes. Nodus Academy IA"
              width={1254}
              height={1254}
              sizes="(min-width: 768px) 560px, 100vw"
              className="w-full rounded-3xl border border-white/10 shadow-2xl shadow-violeta/30"
            />
            <div>
              <p className="text-sm font-bold uppercase tracking-[.2em] text-cian">Lista de espera</p>
              <h2 className="mt-3 text-3xl font-black tracking-tight md:text-5xl">
                En bloque <span className="texto-marca">somos más fuertes</span>
              </h2>
              <p className="mb-8 mt-4 text-lg text-white/80">
                Estamos montando los primeros cursos. Déjanos tus datos y te avisamos antes que a nadie cuando abran las
                inscripciones.
              </p>
              <ListaDeEspera />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 bg-noche-950">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-white/60 sm:flex-row">
          <p>© {new Date().getFullYear()} Nodus Academy IA</p>
          <p>En bloque somos más fuertes</p>
        </div>
      </footer>
    </>
  );
}

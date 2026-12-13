"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const INNOVA = "https://innovaloft.com/redes";

type Video = { id: string; titulo: string; tema: string; src?: string };

// Sin `src`, el video se sirve desde /videos/<id>.mp4 de este mismo sitio.
const VIDEOS: Video[] = [
  { id: "comercial-02-cerveza", titulo: "Comercial de cerveza", tema: "Bebidas" },
  { id: "agro-01-vende-desde-el-celular", titulo: "El agro vende desde el celular", tema: "Agro" },
  { id: "restaurante-01-pizzeria", titulo: "Pizza al horno de leña", tema: "Restaurante" },
  { id: "innova-01-planos-a-realidad", titulo: "Planos que cobran vida", tema: "Propiedad raíz", src: `${INNOVA}/innova-01-planos-a-realidad.mp4` },
  { id: "serie-02-accion", titulo: "Tráiler de una serie de acción", tema: "Serie" },
  { id: "comercial-01-arandanos", titulo: "Comercial de producto", tema: "Comercial" },
  { id: "raiz-01-casa-en-la-roca", titulo: "De lote a casa", tema: "Propiedad raíz" },
  { id: "agro-02-campo-en-familia", titulo: "El campo conectado", tema: "Agro" },
  { id: "serie-01-amanecer", titulo: "Una serie hecha con IA", tema: "Serie" },
  { id: "fungi-01-bosque-de-hongos", titulo: "El bosque de los hongos", tema: "Hongos" },
  { id: "innova-07-habitat-ia", titulo: "Un asistente que responde día y noche", tema: "Asistente IA", src: `${INNOVA}/innova-07-habitat-ia.mp4` },
  { id: "raiz-03-obra-en-el-cafetal", titulo: "Una obra en el cafetal", tema: "Propiedad raíz" },
];

const GIRO = ["-rotate-2", "rotate-1", "-rotate-1", "rotate-2"];

export function VideosCortos() {
  const [abierto, setAbierto] = useState<Video | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);

  const cerrar = () => {
    dialogo.current?.close();
    setAbierto(null);
  };

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <>
      <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6 lg:gap-y-8">
        {VIDEOS.map((v, i) => (
          <li key={v.id} className={i % 2 ? "translate-y-3 sm:translate-y-5" : ""}>
            <button
              type="button"
              onClick={() => setAbierto(v)}
              aria-label={`Ver video: ${v.titulo}`}
              className={`group relative block aspect-[9/16] w-full overflow-hidden rounded-xl border border-white/15 shadow-lg shadow-black/50 transition duration-300 hover:z-10 hover:rotate-0 hover:scale-110 hover:border-cian focus-visible:rotate-0 focus-visible:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cian sm:rounded-2xl ${GIRO[i % GIRO.length]}`}
            >
              <Image src={`/videos/${v.id}.webp`} alt="" fill sizes="(min-width: 1024px) 190px, 33vw" className="object-cover" />
              <span className="absolute inset-0 bg-gradient-to-t from-noche-950/90 via-transparent to-transparent" />
              <span className="absolute left-1.5 top-1.5 whitespace-nowrap rounded-full bg-noche-950/75 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide sm:px-2 text-cian backdrop-blur sm:text-[10px]">
                {v.tema}
              </span>
              <span className="fondo-marca absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-lg shadow-black/40 sm:h-11 sm:w-11">
                <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4 fill-white sm:h-5 sm:w-5" aria-hidden="true">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
              <span className="absolute inset-x-0 bottom-0 hidden p-2 text-left text-[11px] font-bold leading-tight text-white sm:block">
                {v.titulo}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogo}
        onClose={() => setAbierto(null)}
        onClick={(e) => e.target === dialogo.current && cerrar()}
        className="m-auto w-[min(92vw,400px)] overflow-visible rounded-3xl bg-transparent p-0 backdrop:bg-noche-950/85 backdrop:backdrop-blur-sm"
      >
        {abierto && (
          <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-noche-900">
            <button
              type="button"
              onClick={cerrar}
              aria-label="Cerrar video"
              className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-noche-950/80 text-2xl leading-none text-white shadow-lg backdrop-blur"
            >
              ×
            </button>
            <video
              key={abierto.id}
              src={abierto.src ?? `/videos/${abierto.id}.mp4`}
              poster={`/videos/${abierto.id}.webp`}
              controls
              autoPlay
              playsInline
              className="aspect-[9/16] max-h-[62vh] w-full bg-black supports-[height:1dvh]:max-h-[66dvh]"
            />
            <div className="flex items-center justify-between gap-3 p-4">
              <p className="font-bold text-white">
                <span className="block text-[11px] uppercase tracking-wide text-cian">{abierto.tema}</span>
                {abierto.titulo}
              </p>
              <button
                type="button"
                onClick={cerrar}
                className="rounded-lg border border-white/20 px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/10"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

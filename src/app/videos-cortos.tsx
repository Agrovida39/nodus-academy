"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const ORIGEN = "https://innovaloft.com/redes";

const VIDEOS = [
  { id: "innova-01-planos-a-realidad", titulo: "Planos que cobran vida" },
  { id: "innova-02-espacios-ia", titulo: "Espacios amoblados con IA" },
  { id: "innova-07-habitat-ia", titulo: "Un asistente que responde día y noche" },
  { id: "innova-08-estudio-prefactibilidad", titulo: "Estudio de lote en minutos" },
  { id: "innova-13-campanas", titulo: "Campañas armadas por IA" },
  { id: "innova-03-recorrido-360", titulo: "Recorridos 360°" },
  { id: "innova-15-resumen-dia", titulo: "El resumen del día" },
  { id: "innova-16-informes", titulo: "Informes en segundos" },
];

const GIRO = ["-rotate-2", "rotate-1", "-rotate-1", "rotate-2"];

export function VideosCortos() {
  const [abierto, setAbierto] = useState<(typeof VIDEOS)[number] | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <>
      <ul className="grid grid-cols-4 gap-2.5 sm:gap-4 lg:grid-cols-8">
        {VIDEOS.map((v, i) => (
          <li key={v.id} className={i % 2 ? "translate-y-3 sm:translate-y-5" : ""}>
            <button
              type="button"
              onClick={() => setAbierto(v)}
              aria-label={`Ver video: ${v.titulo}`}
              className={`group relative block aspect-[9/16] w-full overflow-hidden rounded-xl border border-white/15 shadow-lg shadow-black/50 transition duration-300 hover:z-10 hover:rotate-0 hover:scale-110 hover:border-cian focus-visible:rotate-0 focus-visible:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cian sm:rounded-2xl ${GIRO[i % GIRO.length]}`}
            >
              <Image src={`/videos/${v.id}.webp`} alt="" fill sizes="(min-width: 1024px) 140px, 25vw" className="object-cover" />
              <span className="absolute inset-0 bg-gradient-to-t from-noche-950/90 via-transparent to-transparent" />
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
        onClick={(e) => e.target === dialogo.current && setAbierto(null)}
        className="w-[min(92vw,400px)] overflow-visible rounded-3xl bg-transparent p-0 backdrop:bg-noche-950/85 backdrop:backdrop-blur-sm"
      >
        {abierto && (
          <div className="overflow-hidden rounded-3xl border border-white/15 bg-noche-900">
            <video
              key={abierto.id}
              src={`${ORIGEN}/${abierto.id}.mp4`}
              poster={`/videos/${abierto.id}.webp`}
              controls
              autoPlay
              playsInline
              className="aspect-[9/16] max-h-[78vh] w-full bg-black"
            />
            <div className="flex items-center justify-between gap-3 p-4">
              <p className="font-bold text-white">{abierto.titulo}</p>
              <button
                type="button"
                onClick={() => setAbierto(null)}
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

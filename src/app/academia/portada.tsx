import Image from "next/image";
import { type Curso, duracionCurso, leccionesCurso } from "@/lib/academia";

/** Miniatura del curso en formato de video (16:9), con la duración en la esquina. */
export function Miniatura({ curso, className = "", sizes = "(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw", prioridad = false, children }: { curso: Curso; className?: string; sizes?: string; prioridad?: boolean; children?: React.ReactNode }) {
  return (
    <div className={`relative aspect-video overflow-hidden rounded-xl bg-black ${className}`}>
      <Image src={`/cursos/${curso.slug}.webp`} alt="" fill sizes={sizes} priority={prioridad} className="object-cover" />
      {children ?? (
        <>
          <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-bold text-white">{duracionCurso(curso)}</span>
          {curso.kit && <span className="absolute left-1.5 top-1.5 rounded bg-white px-1.5 py-0.5 text-[11px] font-extrabold text-black">Incluye kit</span>}
        </>
      )}
    </div>
  );
}

/** Tarjeta de catálogo tipo canal de videos: miniatura y, debajo, todos los datos del curso. */
export function TarjetaCurso({ curso, pie, sizes }: { curso: Curso; pie: React.ReactNode; sizes?: string }) {
  return (
    <div className="flex h-full flex-col text-left">
      <Miniatura curso={curso} sizes={sizes} className="transition group-hover:brightness-110" />
      <div className="flex flex-1 flex-col pt-3">
        <p className="text-base font-extrabold leading-snug text-white">{curso.titulo}</p>
        <p className="mt-0.5 text-sm font-semibold text-white/80">{curso.subtitulo}</p>
        <p className="mt-1.5 text-sm text-white/60">{curso.resumen}</p>
        <p className="mt-2 text-xs font-bold text-white/80">
          {curso.modulos.length} módulos · {leccionesCurso(curso)} videos · {duracionCurso(curso)}
        </p>
        <ul className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs text-white/60">
          {curso.modulos.map((m, i) => (
            <li key={m.titulo}>
              Módulo {i + 1}: <b className="font-bold text-white/85">{m.lecciones} videos</b>
            </li>
          ))}
        </ul>
        <div className="mt-auto pt-3 text-lg font-black text-white">{pie}</div>
      </div>
    </div>
  );
}

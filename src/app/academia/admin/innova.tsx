"use client";

// Botones de cada clase del Estudio para ponerla o quitarla de la Academia de INNOVA (solo proyectos de INNOVA).
import { useState } from "react";

const MODULOS: [string, string][] = [["bienvenida", "Bienvenida a INNOVA"], ["comprador", "Soy comprador"], ["constructor", "Soy constructor"], ["proveedor", "Soy proveedor"], ["agente", "Agente inmobiliario"], ["trabaja", "Trabaja con nosotros"], ["arquitecto", "Arquitecto"], ["campanas", "Meta y campañas"], ["ventas", "Ventas (CRM)"], ["pagina", "Mi página web"], ["whatsapp", "WhatsApp y Agentes IA"], ["cartera", "Cartera y gastos"]];
const boton = "rounded-full border border-white/20 px-3 py-1 text-xs font-bold text-white disabled:opacity-50";
const campo = "w-full rounded-lg border border-white/15 bg-noche-900 px-2 py-1.5 text-xs text-white";

export function EnInnova({ clase, publicada, enviar }: { clase: { id: string; titulo: string; video: string | null }; publicada: string | null; enviar: (cuerpo: Record<string, unknown>) => Promise<{ aviso?: string }> }) {
  const [abierto, setAbierto] = useState(false);
  const [modulo, setModulo] = useState(publicada ?? "");
  const [video, setVideo] = useState("");
  const [vertical, setVertical] = useState<"" | "si" | "no">("");
  const [ocupado, setOcupado] = useState(false);
  const [nota, setNota] = useState<string | null>(null);

  async function hacer(cuerpo: Record<string, unknown>, listo: string) {
    setOcupado(true);
    setNota(null);
    try {
      const r = await enviar({ clase: clase.id, ...cuerpo });
      setNota(r.aviso ? `${listo} ${r.aviso}` : listo);
      setAbierto(false);
    } catch (e) {
      setNota(e instanceof Error ? e.message : "Algo salió mal.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="mt-1 space-y-2">
      {publicada && <p className="text-xs font-bold text-emerald-200">✓ En INNOVA · {MODULOS.find(([id]) => id === publicada)?.[1] ?? publicada}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={boton} onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>
          {publicada ? "Cambiar en INNOVA" : "Publicar en INNOVA"}
        </button>
        {publicada && (
          <button type="button" className={boton} disabled={ocupado} onClick={() => confirm(`¿Quitar «${clase.titulo}» de la Academia de INNOVA?`) && hacer({ accion: "quitar" }, "Quitada de INNOVA.")}>
            Quitar
          </button>
        )}
      </div>
      {abierto && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (confirm(`¿Publicar «${clase.titulo}» en la Academia de INNOVA? La verán todos los usuarios.`)) hacer({ accion: "publicar", modulo, video, ...(vertical ? { vertical: vertical === "si" } : {}) }, "Publicada: sale en INNOVA en un minuto o dos.");
          }}
        >
          <select required aria-label="Módulo de INNOVA" className={campo} value={modulo} onChange={(e) => setModulo(e.target.value)}>
            <option value="">Módulo de INNOVA…</option>
            {MODULOS.map(([id, n]) => (
              <option key={id} value={id}>
                {n}
              </option>
            ))}
          </select>
          <input aria-label="Video de Bunny" className={campo} required={!clase.video && !publicada} value={video} onChange={(e) => setVideo(e.target.value)} placeholder={clase.video || publicada ? "Otro video de Bunny (opcional)" : "Enlace del video en Bunny"} />
          <select aria-label="Forma del video" className={campo} value={vertical} onChange={(e) => setVertical(e.target.value as "" | "si" | "no")}>
            <option value="">{publicada ? "Forma: como está" : "Forma: horizontal"}</option>
            <option value="no">Horizontal (computador)</option>
            <option value="si">Vertical (celular)</option>
          </select>
          <button className={boton} disabled={ocupado}>
            {ocupado ? "Publicando…" : "Publicar"}
          </button>
        </form>
      )}
      {nota && <p role="status" className="text-xs text-white/80">{nota}</p>}
    </div>
  );
}

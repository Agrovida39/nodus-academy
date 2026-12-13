import { base } from "@/server/base.ts";
import { leerMedio } from "@/server/medios.ts";

export const runtime = "nodejs";

type Ruta = { params: Promise<{ id: string }> };

// Las imágenes de las clases (ilustraciones con IA y fotos reales). El enlace es largo y al azar; la fábrica las baja
// para armar el video. No cambian nunca: se guardan en caché un año.
export async function GET(_req: Request, { params }: Ruta) {
  const { id } = await params;
  const m = await leerMedio(base(), id);
  if (!m) return new Response("No existe", { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(new Uint8Array(m.datos), {
    headers: { "content-type": m.tipo, "cache-control": "public, max-age=31536000, immutable", "x-origen": m.origen, "x-content-type-options": "nosniff" },
  });
}

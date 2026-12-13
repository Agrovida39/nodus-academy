import { base } from "@/server/base.ts";
import { claseParaFabrica, estadoVoz, exigirFabrica, pedirVoz, resultadoFabrica, subidaFabrica, vozElevenLabs, vozLucid } from "@/server/fabrica.ts";
import { cuerpo, responder } from "@/server/http.ts";
import { ErrorAcademia } from "@/server/reglas.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Lo que pide la fábrica de video (GitHub Actions). Solo entra el flujo de la fábrica: ver exigirFabrica.
export const POST = (req: Request) =>
  responder(async () => {
    const { corrida } = await exigirFabrica(req);
    const b = await cuerpo(req);
    switch (b.accion) {
      case "clase":
        return claseParaFabrica(base(), b.proyecto, b.clase);
      case "voz":
        return pedirVoz(b.texto, b.voz);
      case "voz_lucid":
        return vozLucid(b.texto, b.voz);
      case "voz_elevenlabs":
        return vozElevenLabs(b.texto, b.voz, b.antes, b.despues);
      case "estado_voz":
        return estadoVoz(b.tarea);
      case "subida":
        return subidaFabrica(b.titulo);
      case "resultado":
        return resultadoFabrica(base(), { ...b, corrida });
      default:
        throw new ErrorAcademia("Acción desconocida.");
    }
  });

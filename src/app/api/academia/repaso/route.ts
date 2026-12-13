import { base } from "@/server/base.ts";
import { responder } from "@/server/http.ts";
import { repasoDeHoy } from "@/server/practica.ts";
import { exigirUsuario } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Las preguntas de repaso que le tocan hoy al estudiante (de todos sus cursos).
export const GET = (req: Request) => responder(async () => repasoDeHoy(base(), await exigirUsuario(req)));

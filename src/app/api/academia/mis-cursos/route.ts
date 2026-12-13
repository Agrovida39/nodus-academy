import { misCursos } from "@/server/academia.ts";
import { base } from "@/server/base.ts";
import { responder } from "@/server/http.ts";
import { exigirUsuario } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req: Request) => responder(async () => misCursos(base(), await exigirUsuario(req)));

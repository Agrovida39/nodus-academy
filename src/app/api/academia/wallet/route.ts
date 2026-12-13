import { crearRecarga, estadoWallet } from "@/server/academia.ts";
import { base } from "@/server/base.ts";
import { cuerpo, responder, SITIO } from "@/server/http.ts";
import { innovapay } from "@/server/innovapay.ts";
import { ErrorAcademia } from "@/server/reglas.ts";
import { exigirUsuario } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req: Request) => responder(async () => estadoWallet(base(), await exigirUsuario(req), innovapay));

export const POST = (req: Request) =>
  responder(async () => {
    const u = await exigirUsuario(req);
    const b = await cuerpo(req);
    if (b.action !== "recargar") throw new ErrorAcademia("Acción inválida.");
    return crearRecarga(base(), u, Number(b.amount), innovapay, SITIO);
  });

import { resumenAdmin } from "@/server/academia.ts";
import { base } from "@/server/base.ts";
import { responder } from "@/server/http.ts";
import { exigirAdmin } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req: Request) =>
  responder(async () => {
    await exigirAdmin(req);
    return resumenAdmin(base());
  }, {}, { detalle: true });

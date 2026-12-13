import { revisarCobro } from "@/server/academia.ts";
import { base } from "@/server/base.ts";
import { responder } from "@/server/http.ts";
import { innovapay } from "@/server/innovapay.ts";
import { exigirUsuario } from "@/server/sesion.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Estado de una recarga del propio estudiante. Si InnovaPay ya la confirmó, el saldo entra en esta misma consulta.
export const GET = (req: Request, { params }: { params: Promise<{ ref: string }> }) =>
  responder(async () => {
    const u = await exigirUsuario(req);
    return revisarCobro(base(), (await params).ref, innovapay, { uid: u.uid });
  });

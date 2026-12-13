import { revisarCobro } from "@/server/academia.ts";
import { base } from "@/server/base.ts";
import { firmaValida, innovapay } from "@/server/innovapay.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Aviso de InnovaPay cuando un cobro queda pagado. El aviso solo despierta la revisión: el saldo entra porque
// Nodus le vuelve a preguntar a InnovaPay por ese cobro, nunca por lo que diga el cuerpo del aviso.
export async function POST(req: Request) {
  const crudo = await req.text();
  if (!firmaValida(crudo, req.headers.get("x-innovapay-signature"))) return Response.json({ error: "Firma inválida." }, { status: 401 });
  let referencia = "";
  try {
    referencia = String((JSON.parse(crudo) as { reference?: unknown }).reference ?? "");
  } catch {
    return Response.json({ error: "Cuerpo inválido." }, { status: 400 });
  }
  try {
    const e = await revisarCobro(base(), referencia, innovapay, { aviso: true });
    return Response.json({ ok: true, status: e.status });
  } catch {
    // Un aviso de un cobro que no es de Nodus no es un error que deba reintentarse.
    return Response.json({ ok: true, status: "desconocido" });
  }
}

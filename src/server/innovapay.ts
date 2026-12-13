// Cobros por PSE con InnovaPay, usado como pasarela externa: Nodus pide el cobro, la persona paga en la página de
// InnovaPay y Nodus consulta el resultado. La llave del comercio vive en el hosting (INNOVAPAY_KEY), nunca en el código.
import { createHmac, timingSafeEqual } from "node:crypto";
import { ErrorAcademia } from "./reglas.ts";

export type EstadoCobro = "pending" | "paid" | "failed" | "expired";
export type Cobro = { ref: string; payUrl: string; status: EstadoCobro; amount: number; reference: string; expiresAtMs: number; paidAtMs?: number };
export type Pasarela = {
  lista: () => boolean;
  crear: (c: { amount: number; reference: string; description: string; payer: { name: string; email: string }; returnUrl?: string }) => Promise<Cobro>;
  consultar: (ref: string) => Promise<Cobro | null>;
};

const API = () => (process.env.INNOVAPAY_API || "https://innovaloft.com").replace(/\/$/, "");
const ESTADOS: EstadoCobro[] = ["pending", "paid", "failed", "expired"];

function aCobro(d: Record<string, unknown> | null): Cobro | null {
  if (!d || typeof d.ref !== "string" || typeof d.payUrl !== "string" || !ESTADOS.includes(d.status as EstadoCobro)) return null;
  const amount = Number(d.amount);
  if (!Number.isInteger(amount) || amount <= 0 || typeof d.reference !== "string") return null;
  return { ref: d.ref, payUrl: d.payUrl, status: d.status as EstadoCobro, amount, reference: d.reference, expiresAtMs: Number(d.expiresAtMs) || 0, ...(Number(d.paidAtMs) > 0 ? { paidAtMs: Number(d.paidAtMs) } : {}) };
}

async function llamar(ruta: string, cuerpo?: unknown): Promise<{ estado: number; datos: Record<string, unknown> | null }> {
  const res = await fetch(`${API()}/api/innovapay/cobros${ruta}`, {
    method: cuerpo === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${process.env.INNOVAPAY_KEY}`, ...(cuerpo === undefined ? {} : { "content-type": "application/json" }) },
    ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res) return { estado: 0, datos: null };
  return { estado: res.status, datos: (await res.json().catch(() => null)) as Record<string, unknown> | null };
}

export const innovapay: Pasarela = {
  lista: () => Boolean(process.env.INNOVAPAY_KEY),
  async crear(c) {
    const r = await llamar("", c);
    const cobro = r.estado === 200 ? aCobro(r.datos) : null;
    if (cobro && cobro.amount === c.amount && cobro.reference === c.reference) return cobro;
    if (r.estado === 401 || r.estado === 403) throw new ErrorAcademia("Los pagos por PSE no están activos en este momento. Escríbenos y lo revisamos.", { code: "pagos_inactivos" }, 503);
    throw new ErrorAcademia("No pudimos abrir el pago por PSE. Intenta de nuevo en un momento.", { code: "pasarela" }, 502);
  },
  async consultar(ref) {
    const r = await llamar(`/${encodeURIComponent(ref)}`);
    return r.estado === 200 ? aCobro(r.datos) : null;
  },
};

/** Firma del aviso de InnovaPay: «sha256=<hmac del cuerpo exacto con el secreto del comercio>». */
export function firmaValida(cuerpo: string, firma: string | null, secreto = process.env.INNOVAPAY_WEBHOOK_SECRET || ""): boolean {
  if (!secreto || !firma) return false;
  const esperada = Buffer.from(`sha256=${createHmac("sha256", secreto).update(cuerpo).digest("hex")}`);
  const recibida = Buffer.from(firma.trim());
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}

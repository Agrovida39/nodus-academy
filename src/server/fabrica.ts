// La fábrica de video corre en GitHub Actions (repositorio de Nodus Academy, flujo `fabrica.yml`): toma el guion
// aprobado de una clase, genera la voz, arma la pizarra, sube el video a Bunny y avisa. Aquí solo se manda la orden.
import type { Fabrica } from "./estudio.ts";
import { ErrorAcademia } from "./reglas.ts";

export const REPO_FABRICA = process.env.FABRICA_REPO || "Agrovida39/nodus-academy";
export const FLUJO_FABRICA = process.env.FABRICA_FLUJO || "fabrica.yml";
export const RAMA_FABRICA = process.env.FABRICA_RAMA || "main";

export const fabricaConectada = () => Boolean(process.env.GITHUB_TOKEN_FABRICA);

const gh = (ruta: string, init: RequestInit = {}) =>
  fetch(`https://api.github.com/repos/${REPO_FABRICA}${ruta}`, {
    ...init,
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN_FABRICA}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "nodus-academy", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10_000),
  });

/** ¿El token abre el flujo de la fábrica? */
export async function revisarFabrica(): Promise<{ ok: boolean; detalle: string }> {
  if (!fabricaConectada()) return { ok: false, detalle: "Falta GITHUB_TOKEN_FABRICA en Netlify." };
  const r = await gh(`/actions/workflows/${FLUJO_FABRICA}`).catch(() => null);
  if (!r) return { ok: false, detalle: "GitHub no respondió." };
  if (r.status === 404) return { ok: false, detalle: `El token no ve el flujo ${FLUJO_FABRICA} en ${REPO_FABRICA} (o todavía no existe).` };
  if (!r.ok) return { ok: false, detalle: `GitHub respondió ${r.status}.` };
  const d = (await r.json()) as { state?: string };
  return { ok: d.state === "active", detalle: d.state === "active" ? `Flujo ${FLUJO_FABRICA} activo.` : `El flujo está «${d.state}».` };
}

export const fabricaGitHub = (): Fabrica | undefined =>
  fabricaConectada()
  ? {
      async armar(proyecto, clase) {
        const r = await gh(`/actions/workflows/${FLUJO_FABRICA}/dispatches`, { method: "POST", body: JSON.stringify({ ref: RAMA_FABRICA, inputs: { proyecto, clase } }) });
        if (r.status !== 204) throw new ErrorAcademia(`La fábrica no aceptó la orden (GitHub ${r.status}).`, null, 502);
        return { ok: true, detalle: "La fábrica recibió la orden: el video tarda unos minutos. Su estado se ve en el proyecto." };
      },
    }
  : undefined;

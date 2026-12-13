// Estado compartido de la demostración (se guarda en el navegador): qué cursos están en borrador en el súper admin,
// para que el catálogo solo muestre los publicados. También la verificación del correo del súper admin.
import { CURSOS, type Curso } from "./academia";

const LLAVE = "nodus-admin-demo";
const INICIAL = ["coaching"];

export function leerBorradores(): string[] {
  try {
    const x = JSON.parse(localStorage.getItem(LLAVE) ?? "null") as { borradores?: string[] } | null;
    return Array.isArray(x?.borradores) ? x.borradores : INICIAL;
  } catch {
    return INICIAL;
  }
}
export function guardarBorradores(borradores: string[]) {
  try {
    localStorage.setItem(LLAVE, JSON.stringify({ borradores }));
  } catch {
    /* navegación privada: dura lo que dure la pestaña */
  }
}
export const publicados = (borradores: string[]): Curso[] => CURSOS.filter((c) => !borradores.includes(c.slug));

// El correo del súper admin no se escribe en el código de la página: se compara su huella (SHA-256).
const HUELLA_ADMIN = "eae2e1ab4672cc2fe0abe706a8d71ef80e3c6510b6b9eb8f3523c33a53780f8f";
export async function esSuperAdmin(email: string) {
  const datos = new TextEncoder().encode(email.trim().toLowerCase());
  const huella = [...new Uint8Array(await crypto.subtle.digest("SHA-256", datos))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return huella === HUELLA_ADMIN;
}

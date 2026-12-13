// La misma puerta del conector, con la llave en la dirección: https://nodus-academy.netlify.app/api/mcp/<llave>.
// La usa la app de Claude (Agregar conector personalizado), que no deja enviar la cabecera X-Nodus-Key.
export { POST, GET } from "../route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

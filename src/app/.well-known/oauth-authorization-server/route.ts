import { metadatosServidor } from "@/server/oauth.ts";

// Cómo inicia sesión la app de Claude en el conector de Nodus (OAuth 2.1 con PKCE).
export const dynamic = "force-dynamic";
export const GET = () => Response.json(metadatosServidor(), { headers: { "access-control-allow-origin": "*" } });

import { metadatosServidor } from "@/server/oauth.ts";

export const dynamic = "force-dynamic";
export const GET = () => Response.json(metadatosServidor(), { headers: { "access-control-allow-origin": "*" } });

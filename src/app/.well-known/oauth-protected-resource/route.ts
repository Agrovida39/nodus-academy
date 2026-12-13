import { metadatosRecurso } from "@/server/oauth.ts";

// El conector MCP de Nodus y quién da acceso a él.
export const dynamic = "force-dynamic";
export const GET = () => Response.json(metadatosRecurso(), { headers: { "access-control-allow-origin": "*" } });

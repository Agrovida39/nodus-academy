import { metadatosRecurso } from "@/server/oauth.ts";

export const dynamic = "force-dynamic";
export const GET = () => Response.json(metadatosRecurso(), { headers: { "access-control-allow-origin": "*" } });

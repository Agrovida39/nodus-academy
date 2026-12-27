import { base } from "@/server/base.ts";
import { responder } from "@/server/http.ts";
import { tutorialesInnova } from "@/server/innova.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Público: las clases publicadas en la Academia de INNOVA. La lee el servidor de innovaloft.com.
export const GET = () => responder(() => tutorialesInnova(base()), { "cache-control": "public, max-age=30, s-maxage=30" });

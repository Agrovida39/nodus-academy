import { catalogo } from "@/server/academia.ts";
import { base } from "@/server/base.ts";
import { responder } from "@/server/http.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Catálogo público: los cursos publicados con sus módulos y precios (sin enlaces de video).
export const GET = () => responder(() => catalogo(base()), { "cache-control": "public, max-age=30, s-maxage=60" });

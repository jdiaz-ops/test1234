import { buildMetaCatalogXml } from "@/lib/meta-catalog";
import { getMetaCatalog } from "@/server/services/meta-catalog-service";

/// Catálogo de la tienda para Meta ({tienda}/catalogo-meta.xml): en
/// Commerce Manager se pega esta dirección como «fuente de datos programada»
/// y Meta la lee sola cada día. Ver src/lib/meta-catalog.ts.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await getMetaCatalog(slug, { includeWholesale: new URL(req.url).searchParams.get("mayoristas") === "1" });
  if (!catalog) return new Response("No encontrada", { status: 404 });
  return new Response(buildMetaCatalogXml(catalog), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900" },
  });
}

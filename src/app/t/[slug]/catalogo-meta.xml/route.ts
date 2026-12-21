import { buildMetaCatalogXml } from "@/lib/meta-catalog";
import { getMetaCatalog } from "@/server/services/meta-catalog-service";

/// Catálogo de la tienda para Meta ({tienda}/catalogo-meta.xml): en
/// Commerce Manager se pega esta dirección como «fuente de datos programada»
/// y Meta la lee sola cada día. Lleva también los surtidos mayoristas, marcados
/// con custom_label_3 = «Surtido», solo para el remarketing de mayoristas: los
/// sets del público general los excluyen por esa etiqueta (pedido del
/// 2026-12-21). Con ?mayoristas=0 salen sin ellos. Ver src/lib/meta-catalog.ts.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await getMetaCatalog(slug, { includeWholesale: new URL(req.url).searchParams.get("mayoristas") !== "0" });
  if (!catalog) return new Response("No encontrada", { status: 404 });
  return new Response(buildMetaCatalogXml(catalog), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900" },
  });
}

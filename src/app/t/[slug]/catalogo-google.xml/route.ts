import { buildMetaCatalogXml } from "@/lib/meta-catalog";
import { getMetaCatalog } from "@/server/services/meta-catalog-service";

/// Catálogo de la tienda para Google Merchant Center ({tienda}/catalogo-google.xml): ahí se pega como «fuente de
/// datos programada» y Google lo lee solo cada día (Shopping, fichas gratis e Imágenes). Pinterest lo lee igual
/// (Catálogos → fuente de datos). Solo lo del público general: sin los surtidos mayoristas.
/// Pedido del 2026-12-22 (SEO y Pinterest).
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await getMetaCatalog(slug, { includeWholesale: false });
  if (!catalog) return new Response("No encontrada", { status: 404 });
  return new Response(buildMetaCatalogXml({ ...catalog, target: "google" }), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900" },
  });
}

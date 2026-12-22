import { CustomBlockSection } from "@/components/storefront/storefront-sections";
import type { CustomBlockConfig } from "@/lib/storefront-sections";
import { getSearchSectionBlock } from "@/server/services/storefront-search-block";

/// El buscador de la portada, al final de una página (antes del pie): quien llegó al fondo de una colección sin
/// encontrar lo suyo puede buscarlo o contar qué le falta. Pedido del 2026-12-22.
export async function EndSearchBand({ brandId, basePath, searchPath }: { brandId: string; basePath: string; searchPath?: string }) {
  const block = await getSearchSectionBlock(brandId);
  if (!block) return null;
  return <CustomBlockSection config={block as unknown as CustomBlockConfig} basePath={basePath} searchPath={searchPath} />;
}

import { prisma } from "@/lib/prisma";

/// El buscador «¿No encontraste lo que buscabas?» de la portada de la tienda (la sección con diseño «search»),
/// para repetirlo al final de otras páginas. null si la tienda no lo tiene.
export async function getSearchSectionBlock(brandId: string): Promise<Record<string, unknown> | null> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK", enabled: true }, select: { config: true } });
  const found = sections.find((x) => (x.config as { layout?: string } | null)?.layout === "search");
  return found ? (found.config as Record<string, unknown>) : null;
}

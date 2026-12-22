import { prisma } from "@/lib/prisma";
import { saveRedirects } from "@/server/services/storefront-redirect-service";

/// 2026-12-22: lo que La Palmera Viajera retiró del catálogo: la colección de Navidad (sus postales, series
/// y surtidos) y todo lo que esté en estilo «Grabado antiguo». No se borra de la base de datos (por si hubo
/// ventas y por si se quiere volver): pasan a borrador, sin stock a la venta, y llevan la marca «Retirado»
/// para que los pasos que publican productos no los vuelvan a activar.
export const RETIRED_COLLECTION_PREFIXES = ["FNV"];
export const RETIRED_COLLECTION_NAMES = ["Navidad"];
export const RETIRED_STYLES = ["Grabado antiguo"];

export function isRetiredProduct(externalId: string | null | undefined, attributes: unknown): boolean {
  const attrs = (attributes ?? {}) as Record<string, unknown>;
  if (attrs.Retirado === "1") return true;
  if (RETIRED_STYLES.includes(String(attrs.Estilo ?? ""))) return true;
  if (RETIRED_COLLECTION_NAMES.includes(String(attrs["Colección"] ?? ""))) return true;
  return RETIRED_COLLECTION_PREFIXES.some((p) => (externalId ?? "").startsWith(`lpv-${p}-`));
}

export async function retireFromCatalog(brandId: string): Promise<{ retired: number; menuRemoved: number }> {
  const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-" } }, select: { id: true, externalId: true, attributes: true, status: true, available: true } });
  const toRetire = products.filter((p) => isRetiredProduct(p.externalId, p.attributes));
  for (const p of toRetire) {
    const attributes = { ...((p.attributes as Record<string, unknown> | null) ?? {}), Retirado: "1" };
    await prisma.product.update({ where: { id: p.id }, data: { status: "DRAFT", available: false, attributes } });
  }
  // La colección de Navidad y su lugar en el menú; los enlaces viejos llevan a «Todo lo religioso».
  const collections = await prisma.brandCollection.findMany({ where: { brandId, name: { in: RETIRED_COLLECTION_NAMES } }, select: { id: true, slug: true } });
  const target = (await prisma.brandCollection.findFirst({ where: { brandId, name: "Todo lo religioso" }, select: { slug: true } }))?.slug;
  const slugs = collections.map((c) => c.slug);
  let menuRemoved = 0;
  if (slugs.length > 0) {
    const menu = await prisma.storefrontMenuItem.deleteMany({ where: { brandId, url: { in: slugs.map((s) => `/coleccion/${s}`) } } });
    menuRemoved = menu.count;
    if (target) await saveRedirects(brandId, slugs.flatMap((s) => [{ fromPath: `/collections/${s}`, toPath: `/coleccion/${target}` }, { fromPath: `/coleccion/${s}`, toPath: `/coleccion/${target}` }]));
    await prisma.brandCollection.deleteMany({ where: { id: { in: collections.map((c) => c.id) } } });
  }
  // La portada: sin la tarjeta de Navidad en la fila de colecciones, ni la palabra en las ideas del buscador.
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } });
  for (const sec of sections) {
    const config = sec.config as { items?: { title?: string; link?: string }[] };
    const items = config.items ?? [];
    const kept = items.filter((i) => !/navidad/i.test(`${i.link ?? ""}`) && !((i.title ?? "") === "Navidad"));
    if (kept.length !== items.length) await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: { ...config, items: kept } } });
  }
  return { retired: toRetire.length, menuRemoved };
}

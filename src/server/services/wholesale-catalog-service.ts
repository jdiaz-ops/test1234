import { prisma } from "@/lib/prisma";
import { toCardProduct } from "@/components/storefront/product-card";
import type { SurtidoItem } from "@/components/storefront/arma-tu-pedido";
import { getPublicBrandCollection } from "@/server/services/brand-collection-service";
import { getWholesalePaquetes, type PaqueteDe6 } from "@/server/services/storefront-discovery-service";
import { WHOLESALE_PACK_SIZE } from "@/lib/wholesale-pricing";
import { toWholesaleUrl } from "@/lib/wholesale-menu";
import { PALMERA_VALORES_NOMBRE } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { WHOLESALE_FREE_SHIPPING_FROM } from "@/lib/wholesale-pricing";
import { copFormat } from "@/lib/pack-pricing";
import { normalizeSearch, searchWords } from "@/lib/search-terms";

export type WholesaleCatalog = { paquetes: PaqueteDe6[]; surtidos: SurtidoItem[] };

/// Lo que se vende en la tienda de mayoristas: las postales sueltas en paquetes de 6 y las colecciones enteras
/// (surtidos de 36). Son los mismos productos de la tienda pública, vistos para quien compra por mayor.
export async function getWholesaleCatalog(brandId: string, showSoldOut: boolean): Promise<WholesaleCatalog> {
  const [collection, paquetes] = await Promise.all([
    getPublicBrandCollection(brandId, "mayoristas", { showSoldOut }),
    getWholesalePaquetes(brandId, WHOLESALE_PACK_SIZE, { showSoldOut }),
  ]);
  const surtidoProducts = (collection?.products ?? []).map((p) => p.product).filter((p) => (p.attributes as Record<string, unknown> | null)?.Tipo === "Mayoristas");
  const photos = await prisma.productImage.findMany({ where: { productId: { in: surtidoProducts.map((p) => p.id) } }, orderBy: { position: "asc" }, select: { productId: true, url: true } });
  const byProduct = new Map<string, string[]>();
  for (const ph of photos) byProduct.set(ph.productId, [...(byProduct.get(ph.productId) ?? []), ph.url].slice(0, 8));
  const surtidos: SurtidoItem[] = surtidoProducts.map((p) => ({ ...toCardProduct(p), images: byProduct.get(p.id) ?? [] })).filter((p) => (p.variants?.length ?? 0) > 0);
  return { paquetes, surtidos };
}

/// Los cuadros por tema de la portada («¿Qué postal buscas hoy?») con enlaces de la tienda de mayoristas.
export async function getWholesaleThemeTiles(brandId: string): Promise<{ imageUrl: string | null; title: string; text: string; link: string; cta: string }[]> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } });
  const section = sections.find((x) => ["¿Qué postal buscas hoy?", "Encuentra tu postal"].includes((x.config as { name?: string } | null)?.name ?? ""));
  const items = ((section?.config as { items?: { imageUrl?: string; title?: string; text?: string; link?: string }[] } | null)?.items ?? []);
  return items.flatMap((i) => {
    const link = (i.link ? toWholesaleUrl(i.link) : null) ?? (i.title === "Destinos" ? "/mayoristas/destinos" : null);
    if (!i.title || !link || link === "#") return [];
    return [{ imageUrl: i.imageUrl ?? null, title: i.title, text: "Paquetes de 6 postales", link, cta: "Ver paquetes →" }];
  });
}

/// Solo los paquetes cuya postal está en esa lista de productos (una colección o un destino).
export function paquetesDe(paquetes: PaqueteDe6[], productIds: Iterable<string>): PaqueteDe6[] {
  const ids = new Set(productIds);
  return paquetes.filter((p) => ids.has(p.id));
}

/// Búsqueda por palabras, sin tildes ni plurales, sobre el nombre y los atributos (igual que la tienda pública).
export function searchWholesale(catalog: WholesaleCatalog, query: string): WholesaleCatalog {
  const words = searchWords(query);
  if (words.length === 0) return { paquetes: [], surtidos: [] };
  const hit = (name: string, attributes: Record<string, unknown> | null | undefined) => {
    const hay = normalizeSearch(`${name} ${Object.values(attributes ?? {}).filter((v) => typeof v === "string").join(" ")}`);
    return words.every((w) => hay.includes(w));
  };
  return {
    paquetes: catalog.paquetes.filter((p) => hit(p.name, p.attributes)),
    surtidos: catalog.surtidos.filter((s) => hit(s.name, s.attributes as Record<string, unknown> | null)),
  };
}

/// «Lo que encontré en el camino» de la tienda, para la portada de mayoristas: es la misma sección, pero el envío
/// gratis habla de lo de mayoristas. null si la tienda no la tiene.
export async function getWholesaleValuesBlock(brandId: string): Promise<Record<string, unknown> | null> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" }, select: { config: true } });
  const found = sections.find((x) => (x.config as { name?: string } | null)?.name === PALMERA_VALORES_NOMBRE);
  if (!found) return null;
  const config = found.config as { items?: { icon?: string; title?: string; text?: string }[] } & Record<string, unknown>;
  const items = (config.items ?? []).map((i) => (i.icon === "envio" ? { ...i, text: `Te las llevo gratis desde ${copFormat(WHOLESALE_FREE_SHIPPING_FROM)}` } : i));
  return { ...config, items };
}

/// El buscador «¿No encontraste lo que buscabas?» de la portada de la tienda, para repetirlo igual en mayoristas.
/// null si la tienda no lo tiene.
export async function getWholesaleSearchBlock(brandId: string): Promise<Record<string, unknown> | null> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK", enabled: true }, select: { config: true } });
  const found = sections.find((x) => (x.config as { layout?: string } | null)?.layout === "search");
  return found ? (found.config as Record<string, unknown>) : null;
}

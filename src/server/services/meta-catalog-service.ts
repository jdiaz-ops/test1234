import { prisma } from "@/lib/prisma";
import { publicStoreUrl } from "@/lib/store-url";
import { plainText, type MetaCatalogItem } from "@/lib/meta-catalog";
import { parseLpv } from "@/lib/palmera-afinidad";
import { WHOLESALE_COLLECTION_SLUG } from "@/server/services/store-order-service";

/// Los artículos del catálogo de Meta de una tienda: productos activos con
/// foto, sin los de Mayoristas (los anuncios son para el público final).
/// Un producto con opciones sale una vez por opción.
export async function getMetaCatalog(storefrontSlug: string, options: { includeWholesale?: boolean } = {}) {
  const brand = await prisma.brandProfile.findUnique({
    where: { storefrontSlug },
    select: { id: true, companyName: true, storefrontSlug: true, customDomain: true, customDomainActiveAt: true },
  });
  const base = brand ? publicStoreUrl(brand) : null;
  if (!brand || !base) return null;

  const products = await prisma.product.findMany({
    where: {
      brandId: brand.id,
      manual: true,
      status: "ACTIVE",
      available: true,
      slug: { not: null },
      type: "PHYSICAL",
      ...(options.includeWholesale ? {} : { NOT: { brandCollections: { some: { collection: { slug: WHOLESALE_COLLECTION_SLUG } } } } }),
    },
    orderBy: { createdAt: "asc" },
    take: 5000,
    select: {
      id: true,
      name: true,
      slug: true,
      sku: true,
      externalId: true,
      description: true,
      price: true,
      compareAtPrice: true,
      stock: true,
      imageUrl: true,
      hasVariants: true,
      optionNames: true,
      attributes: true,
      images: { orderBy: { position: "asc" }, select: { url: true } },
      variants: { orderBy: { position: "asc" }, select: { id: true, sku: true, option1Value: true, price: true, stock: true, imageUrl: true, images: true } },
    },
  });

  const absolute = (url: string | null | undefined) => (url ? (url.startsWith("/") ? `${base}${url}` : url) : null);
  const items: MetaCatalogItem[] = [];
  for (const p of products) {
    const gallery = [p.imageUrl, ...p.images.map((i) => i.url)].map(absolute).filter((u): u is string => Boolean(u));
    const attributes = (p.attributes ?? {}) as Record<string, unknown>;
    const text = (key: string) => (typeof attributes[key] === "string" && (attributes[key] as string).trim() ? (attributes[key] as string).trim() : null);
    // Etiquetas para los sets de Meta (por regla): tema, destino, estilo, tipo y colección.
    const tema = text("Tema");
    const kind = parseLpv(p.externalId)?.kind ?? null;
    const tipo = kind === "serie" ? "Serie de 6" : kind === "surtido" ? "Surtido" : kind === "postal" ? "Postal" : text("Tipo");
    // Los surtidos (mayoristas) llevan tema «Mayoristas» y sin destino: así los sets del público nunca los traen.
    const labels = kind === "surtido"
      ? ["Mayoristas", null, text("Estilo"), tipo, text("Colección")]
      : [tema === "Aves" || tema === "Animales" ? "Aves y animales" : tema, text("Destino"), text("Estilo"), tipo, text("Colección")];
    const productType = tema && text("Colección") ? `${tema} > ${text("Colección")}` : text("Tipo");
    const common = {
      labels,
      title: p.name,
      description: plainText(p.description),
      link: `${base}/${p.slug}`,
      brand: brand.companyName,
      productType,
    };
    const list = Number(p.price);
    const compare = p.compareAtPrice != null ? Number(p.compareAtPrice) : null;
    // Con precio tachado: el de lista es el tachado y el de oferta el actual.
    const prices = (current: number) => (compare != null && compare > current ? { price: compare, salePrice: current } : { price: current, salePrice: null });

    if (p.hasVariants && p.variants.length > 0) {
      for (const v of p.variants) {
        const own = [v.imageUrl, ...v.images].map(absolute).filter((u): u is string => Boolean(u));
        const photos = Array.from(new Set(own.length > 0 ? own : gallery));
        if (photos.length === 0) continue;
        items.push({
          ...common,
          id: v.id,
          mpn: v.sku,
          groupId: p.id,
          imageLink: photos[0],
          additionalImages: photos.slice(1),
          ...prices(v.price != null ? Number(v.price) : list),
          stock: v.stock,
          option: v.option1Value ? { name: p.optionNames[0] ?? "Opción", value: v.option1Value } : null,
        });
      }
    } else {
      const photos = Array.from(new Set(gallery));
      if (photos.length === 0) continue;
      items.push({ ...common, id: p.id, mpn: p.sku, groupId: null, imageLink: photos[0], additionalImages: photos.slice(1), ...prices(list), stock: p.stock, option: null });
    }
  }
  return { storeName: brand.companyName, storeUrl: base, items };
}

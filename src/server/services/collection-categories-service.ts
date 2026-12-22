import { prisma } from "@/lib/prisma";
import { collectionCategoryOptions, type TrailNode } from "@/lib/collection-trail";

/// El filtro «Categoría» de una colección: las opciones del menú (ver collectionCategoryOptions) y a cuáles
/// pertenece cada producto. `order` es el orden del menú; `byProduct`, producto → categorías.
export async function getCollectionCategories(brandId: string, menu: TrailNode[], slug: string): Promise<{ order: string[]; byProduct: Record<string, string[]> } | null> {
  const options = collectionCategoryOptions(menu, slug);
  if (!options) return null;
  const allSlugs = [...new Set(options.flatMap((o) => o.slugs))];
  const rows = await prisma.productBrandCollection.findMany({
    where: { collection: { brandId, slug: { in: allSlugs } } },
    select: { productId: true, collection: { select: { slug: true } } },
  });
  const labelsOfSlug = new Map<string, string[]>();
  for (const o of options) for (const s of o.slugs) labelsOfSlug.set(s, [...(labelsOfSlug.get(s) ?? []), o.label]);
  const byProduct: Record<string, string[]> = {};
  for (const r of rows) {
    for (const label of labelsOfSlug.get(r.collection.slug) ?? []) {
      const list = (byProduct[r.productId] ??= []);
      if (!list.includes(label)) list.push(label);
    }
  }
  return { order: options.map((o) => o.label), byProduct };
}

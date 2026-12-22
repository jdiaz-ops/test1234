import { prisma } from "@/lib/prisma";
import { collectionCategoryOptions, type TrailNode } from "@/lib/collection-trail";

/// El filtro «Categoría» de una colección: las opciones del menú (ver collectionCategoryOptions) y a cuáles
/// pertenece cada producto. `order` es el orden del menú; `byProduct`, producto → categorías.
export async function getCollectionCategories(brandId: string, menu: TrailNode[], slug: string): Promise<{ order: string[]; byProduct: Record<string, string[]> } | null> {
  const options = collectionCategoryOptions(menu, slug);
  if (!options) return null;
  const allSlugs = [...new Set(options.flatMap((o) => o.slugs))];
  const allDestinos = [...new Set(options.flatMap((o) => o.destinos))];
  const [rows, destRows] = await Promise.all([
    prisma.productBrandCollection.findMany({
      where: { collection: { brandId, slug: { in: allSlugs } } },
      select: { productId: true, collection: { select: { slug: true } } },
    }),
    // Las entradas del menú que son páginas de destino (Cartagena, Medellín…) cuentan por la etiqueta de lugar.
    allDestinos.length > 0 ? prisma.productDestination.findMany({ where: { brandId, slug: { in: allDestinos } }, select: { productId: true, slug: true } }) : Promise.resolve([]),
  ]);
  const labelsOfSlug = new Map<string, string[]>();
  for (const o of options) for (const s of o.slugs) labelsOfSlug.set(s, [...(labelsOfSlug.get(s) ?? []), o.label]);
  const labelsOfDestino = new Map<string, string[]>();
  for (const o of options) for (const d of o.destinos) labelsOfDestino.set(d, [...(labelsOfDestino.get(d) ?? []), o.label]);
  const byProduct: Record<string, string[]> = {};
  const add = (productId: string, labels: string[]) => {
    for (const label of labels) {
      const list = (byProduct[productId] ??= []);
      if (!list.includes(label)) list.push(label);
    }
  };
  for (const r of rows) add(r.productId, labelsOfSlug.get(r.collection.slug) ?? []);
  for (const r of destRows) add(r.productId, labelsOfDestino.get(r.slug) ?? []);
  return { order: options.map((o) => o.label), byProduct };
}

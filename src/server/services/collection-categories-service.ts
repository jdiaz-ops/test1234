import { prisma } from "@/lib/prisma";
import { collectionCategoryOptions, type TrailNode } from "@/lib/collection-trail";

/// El filtro «Categoría» de una colección: las opciones del menú (ver collectionCategoryOptions) y a cuáles
/// pertenece cada producto. `order` es el orden del menú; `byProduct`, producto → categorías.
export type CollectionCategories = {
  order: string[];
  byProduct: Record<string, string[]>;
  /// Subcategorías (solo en la colección de primer nivel): su orden, de qué categoría es cada una y a cuáles pertenece cada producto.
  subOrder: string[];
  subParent: Record<string, string>;
  subByProduct: Record<string, string[]>;
};

export async function getCollectionCategories(brandId: string, menu: TrailNode[], slug: string): Promise<CollectionCategories | null> {
  const options = collectionCategoryOptions(menu, slug);
  if (!options) return null;
  const subs = options.flatMap((o) => (o.children ?? []).map((c) => ({ ...c, parent: o.label })));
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
  const slugLabels = (list: { label: string; slugs: string[] }[]) => {
    const bySlug = new Map<string, string[]>();
    for (const o of list) for (const sl of o.slugs) bySlug.set(sl, [...(bySlug.get(sl) ?? []), o.label]);
    return bySlug;
  };
  const destinoLabels = (list: { label: string; destinos: string[] }[]) => {
    const byDestino = new Map<string, string[]>();
    for (const o of list) for (const d of o.destinos) byDestino.set(d, [...(byDestino.get(d) ?? []), o.label]);
    return byDestino;
  };
  const addTo = (target: Record<string, string[]>, productId: string, labels: string[]) => {
    for (const label of labels) {
      const l = (target[productId] ??= []);
      if (!l.includes(label)) l.push(label);
    }
  };
  // Primero, por colecciones del menú.
  const byProduct: Record<string, string[]> = {};
  const topBySlug = slugLabels(options);
  for (const r of rows) addTo(byProduct, r.productId, topBySlug.get(r.collection.slug) ?? []);
  // La etiqueta de lugar (Cartagena, Medellín…) solo ubica a las postales que no quedaron en ninguna categoría:
  // una postal de flores con lugar sigue en Naturaleza y no sale al elegir «Destinos» (pedido del 2026-12-22).
  const topByDestino = destinoLabels(options);
  for (const r of destRows) if (!byProduct[r.productId]) addTo(byProduct, r.productId, topByDestino.get(r.slug) ?? []);
  // Subcategorías: por colecciones; y por lugar, solo en los productos que ya son de esa categoría.
  const subByProduct: Record<string, string[]> = {};
  if (subs.length > 0) {
    const subBySlug = slugLabels(subs);
    for (const r of rows) addTo(subByProduct, r.productId, subBySlug.get(r.collection.slug) ?? []);
    for (const r of destRows) {
      for (const c of subs) if (c.destinos.includes(r.slug) && byProduct[r.productId]?.includes(c.parent)) addTo(subByProduct, r.productId, [c.label]);
    }
  }
  // Una subcategoría con el mismo nombre en dos grupos se cuenta en el primero (los nombres del menú no se repiten).
  const subParent: Record<string, string> = {};
  for (const c of subs) subParent[c.label] ??= c.parent;
  return {
    order: options.map((o) => o.label),
    byProduct,
    subOrder: [...new Set(subs.map((c) => c.label))],
    subParent,
    subByProduct,
  };
}

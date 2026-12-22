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
  const index = (list: { label: string; slugs: string[]; destinos: string[] }[]) => {
    const bySlug = new Map<string, string[]>();
    const byDestino = new Map<string, string[]>();
    for (const o of list) {
      for (const s of o.slugs) bySlug.set(s, [...(bySlug.get(s) ?? []), o.label]);
      for (const d of o.destinos) byDestino.set(d, [...(byDestino.get(d) ?? []), o.label]);
    }
    const byProduct: Record<string, string[]> = {};
    const add = (productId: string, labels: string[]) => {
      for (const label of labels) {
        const l = (byProduct[productId] ??= []);
        if (!l.includes(label)) l.push(label);
      }
    };
    for (const r of rows) add(r.productId, bySlug.get(r.collection.slug) ?? []);
    for (const r of destRows) add(r.productId, byDestino.get(r.slug) ?? []);
    return byProduct;
  };
  // Una subcategoría con el mismo nombre en dos grupos se cuenta en el primero (los nombres del menú no se repiten).
  const subParent: Record<string, string> = {};
  for (const c of subs) subParent[c.label] ??= c.parent;
  return {
    order: options.map((o) => o.label),
    byProduct: index(options),
    subOrder: [...new Set(subs.map((c) => c.label))],
    subParent,
    subByProduct: subs.length > 0 ? index(subs) : {},
  };
}

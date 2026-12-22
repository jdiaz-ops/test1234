import type { CollectionCategories } from "@/server/services/collection-categories-service";

type WithAttributes = { id: string; attributes?: Record<string, string> | null };

const unique = (list: string[]) => [...new Set(list)];

/// Una colección entera (surtido) cuenta en las categorías y subcategorías de las postales de su misma colección
/// (atributo «Colección»): así «Aves de la Sierra Nevada» cae en Naturaleza → Aves y animales aunque el surtido no esté
/// en las colecciones del menú. Si el surtido ya trae categorías propias, se suman. Pedido del 2026-12-22.
export function withSurtidoCategories(categories: CollectionCategories | null, postales: WithAttributes[], surtidos: WithAttributes[]): CollectionCategories | null {
  if (!categories) return null;
  const cats = new Map<string, string[]>();
  const subs = new Map<string, string[]>();
  for (const p of postales) {
    const key = p.attributes?.["Colección"];
    if (!key) continue;
    cats.set(key, unique([...(cats.get(key) ?? []), ...(categories.byProduct[p.id] ?? [])]));
    subs.set(key, unique([...(subs.get(key) ?? []), ...(categories.subByProduct[p.id] ?? [])]));
  }
  const byProduct = { ...categories.byProduct };
  const subByProduct = { ...categories.subByProduct };
  for (const s of surtidos) {
    const key = s.attributes?.["Colección"];
    if (!key) continue;
    const c = unique([...(byProduct[s.id] ?? []), ...(cats.get(key) ?? [])]);
    const sc = unique([...(subByProduct[s.id] ?? []), ...(subs.get(key) ?? [])]);
    if (c.length > 0) byProduct[s.id] = c;
    if (sc.length > 0) subByProduct[s.id] = sc;
  }
  return { ...categories, byProduct, subByProduct };
}

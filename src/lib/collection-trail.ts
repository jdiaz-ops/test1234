/// «El camino» dentro de las colecciones (pedido del 2026-12-22): arriba de los productos, fichas con las
/// colecciones hermanas del mismo grupo del menú (en «Todo lo religioso»: Navidad, Santuarios, Vírgenes…).
/// En una colección de primer nivel (Todas las postales, Series de 6 postales) salen los grupos.
export type TrailNode = { id: string; label: string; url: string; children?: TrailNode[] };
export type Trail = { heading: string; chips: { label: string; url: string }[] };

const isGroup = (n: TrailNode) => n.url === "#" || n.url === "";

function find(nodes: TrailNode[], url: string, parent: TrailNode | null): { node: TrailNode; parent: TrailNode | null } | null {
  for (const n of nodes) {
    if (n.url === url) return { node: n, parent };
    const inside = find(n.children ?? [], url, n);
    if (inside) return inside;
  }
  return null;
}

export function collectionTrail(menu: TrailNode[], slug: string): Trail | null {
  const found = find(menu, `/coleccion/${slug}`, null);
  if (!found) return null;
  const { node, parent } = found;
  if (parent && isGroup(parent)) {
    const chips = (parent.children ?? []).filter((c) => c.id !== node.id).map((c) => ({ label: c.label, url: c.url }));
    return chips.length > 0 ? { heading: `Más de ${parent.label.toLowerCase()}`, chips } : null;
  }
  if (!parent) {
    // Colección de primer nivel: los grupos del menú (cada uno lleva a su «Ver todo…»).
    const chips = menu
      .filter((n) => isGroup(n) && (n.children ?? []).length > 0)
      .map((n) => ({ label: n.label, url: (n.children ?? [])[0].url }));
    return chips.length > 0 ? { heading: "Explora por", chips } : null;
  }
  return null;
}

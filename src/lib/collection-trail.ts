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

/// Las categorías por las que se filtra una colección, tal cual el menú (pedido del 2026-12-22): en «Ver toda la
/// naturaleza» son sus hermanas (Árboles y palmas, Aves y animales, Flores…); en la colección de primer nivel
/// (Todas las postales) son los grupos (Naturaleza, Religiosas). Cada opción trae las colecciones que la forman.
/// null si no hay al menos dos.
export type CategoryOption = { label: string; slugs: string[]; destinos: string[]; /** Los hijos de un grupo del menú: las subcategorías. */ children?: CategoryOption[] };
const collectionSlugOf = (url: string) => /^\/coleccion\/([^/?#]+)/.exec(url)?.[1] ?? null;
const destinoSlugOf = (url: string) => /^\/destinos\/([^/?#]+)/.exec(url)?.[1] ?? null;
const isHead = (label: string) => /^Ver (toda|todo|todas|todos)\b/i.test(label);

/// Las colecciones y los destinos que forman una opción del menú (la propia o, si es un grupo, las de sus hijos).
function partsOf(node: TrailNode): { slugs: string[]; destinos: string[] } {
  const nodes = collectionSlugOf(node.url) || destinoSlugOf(node.url) ? [node] : (node.children ?? []);
  return {
    slugs: nodes.map((k) => collectionSlugOf(k.url)).filter((s): s is string => Boolean(s)),
    destinos: nodes.map((k) => destinoSlugOf(k.url)).filter((s): s is string => Boolean(s)),
  };
}

export function collectionCategoryOptions(menu: TrailNode[], slug: string): CategoryOption[] | null {
  const found = find(menu, `/coleccion/${slug}`, null);
  if (!found) return null;
  const { node, parent } = found;
  let candidates: TrailNode[] = [];
  if (parent && isGroup(parent) && isHead(node.label)) candidates = (parent.children ?? []).filter((c) => c.id !== node.id && !isHead(c.label));
  else if (!parent) candidates = menu.filter((n) => isGroup(n));
  const toOption = (c: TrailNode): CategoryOption[] => {
    const parts = partsOf(c);
    return parts.slugs.length + parts.destinos.length > 0 ? [{ label: c.label, ...parts }] : [];
  };
  const options = candidates.flatMap((c) => {
    const [option] = toOption(c);
    if (!option) return [];
    // En la colección de primer nivel, cada grupo trae sus hijos como subcategorías.
    if (!parent && (c.children ?? []).length > 0) {
      const children = (c.children ?? []).filter((k) => !isHead(k.label)).flatMap(toOption);
      if (children.length >= 2) option.children = children;
    }
    return [option];
  });
  return options.length >= 2 ? options : null;
}

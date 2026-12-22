import type { StoreHeaderMenuItem } from "@/components/storefront/store-header";
import type { Trail } from "@/lib/collection-trail";

/// La dirección de un enlace del menú de la tienda, vista desde la tienda de mayoristas. null = ahí no va
/// (series de 6, la propia colección «Mayoristas», páginas de la tienda pública…).
export function toWholesaleUrl(url: string): string | null {
  if (url.trim() === "" || url.trim() === "#") return "#";
  if (/^\/destinos\/?$/.test(url)) return "/mayoristas/destinos";
  if (/^\/coleccion\/?$/.test(url)) return "/mayoristas/coleccion/todas";
  if (/^\/coleccion\/(mayoristas|series-de-6|kits-de-6)\/?$/.test(url)) return null;
  const c = /^\/coleccion\/([^/?#]+)/.exec(url);
  if (c) return `/mayoristas/coleccion/${c[1]}`;
  const d = /^\/destinos\/([^/?#]+)/.exec(url);
  if (d) return `/mayoristas/destinos/${d[1]}`;
  return null;
}

/// El mismo menú de la tienda pública, con enlaces de mayoristas; lo que no aplica se quita (y los grupos que
/// quedan vacíos también). Al final se suma «Colecciones enteras».
export function wholesaleMenu(items: StoreHeaderMenuItem[]): StoreHeaderMenuItem[] {
  const walk = (nodes: StoreHeaderMenuItem[]): StoreHeaderMenuItem[] =>
    nodes.flatMap((node) => {
      const url = toWholesaleUrl(node.url);
      if (url == null) return [];
      const children = walk(node.children ?? []);
      if (url === "#" && children.length === 0) return [];
      return [{ ...node, url, children: children.length > 0 ? children : undefined }];
    });
  return [
    ...walk(items),
    { id: "w-enteras", label: "Colecciones enteras", url: "/mayoristas/coleccion/colecciones-enteras" },
  ];
}

/// Las fichas «Explora por» / «Más de…» de una colección, con enlaces de la tienda de mayoristas.
export function wholesaleTrail(trail: Trail | null): Trail | null {
  if (!trail) return null;
  const chips = trail.chips.flatMap((c) => {
    const url = toWholesaleUrl(c.url);
    return url && url !== "#" ? [{ label: c.label, url }] : [];
  });
  return chips.length > 0 ? { ...trail, chips } : null;
}

/// La barra de abajo del celular (Inicio · Explorar · Carrito) para la tienda de mayoristas: los mismos botones de la
/// tienda, con enlaces de mayoristas (Inicio → la portada de mayoristas, Explorar → todas las postales de mayoristas).
/// El carrito sigue abriendo el panel del carrito. Lo que no tiene equivalente se deja como está.
export function wholesaleMobileNavUrl(url: string): string {
  const clean = url.trim();
  if (clean === "" || clean === "/") return "/mayoristas";
  if (clean === "/carrito") return clean;
  if (/^\/coleccion\/?$/.test(clean) || /^\/coleccion\/todas-las-postales\/?$/.test(clean)) return "/mayoristas/coleccion/todas";
  return toWholesaleUrl(clean) ?? clean;
}

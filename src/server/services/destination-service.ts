import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { DESTINOS, DESTINOS_CON_PAGINA, PREFIJOS_CON_DESTINO, destinoPrincipal, destinosDeDiseno } from "@/lib/palmera-destinos";
import { postalExternalId } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { cardProductSelect } from "@/lib/card-product-select";
import { createStorefrontMenuItem } from "@/server/services/store-page-service";
import { MENU_DESTINOS_CURADOS, destinosMenuRoot } from "@/server/services/menu-destinos";

/// Destinos de las postales (pedido del 2026-12-20): cada postal vive en su
/// colección y se muestra además en la página de cada uno de sus destinos
/// (/destinos/{slug}) por etiqueta, sin duplicar nada. Atributos «Destino» y
/// «Departamento» para filtrar en colecciones y en el buscador.

const LETTERS = ["A", "B", "C", "D", "E"];
const GENERIC_COLLECTIONS = new Set(["todas-las-postales", "series-de-6", "kits-de-6", "mayoristas"]);

/// Etiqueta las postales de una colección según data/destinos.json. Se puede repetir.
export async function tagDestinations(brandId: string, prefix: string): Promise<number> {
  let tagged = 0;
  for (let n = 1; n <= 6; n++) {
    const slugs = destinosDeDiseno(prefix, n);
    if (slugs.length === 0) continue;
    const products = await prisma.product.findMany({
      where: { brandId, externalId: { in: LETTERS.map((l) => postalExternalId(prefix, l, n)) } },
      select: { id: true, attributes: true },
    });
    const { ciudad, departamento } = destinoPrincipal(slugs);
    for (const p of products) {
      await prisma.productDestination.deleteMany({ where: { productId: p.id, slug: { notIn: slugs } } });
      await prisma.productDestination.createMany({
        data: slugs.filter((s) => DESTINOS[s]).map((slug) => ({ brandId, productId: p.id, slug, name: DESTINOS[slug].nombre, kind: DESTINOS[slug].tipo })),
        skipDuplicates: true,
      });
      const attributes = { ...((p.attributes as Record<string, unknown> | null) ?? {}) };
      if (ciudad) attributes.Destino = ciudad;
      if (departamento) attributes.Departamento = departamento;
      await prisma.product.update({ where: { id: p.id }, data: { attributes: attributes as Prisma.InputJsonValue } });
      tagged++;
    }
  }
  return tagged;
}

export async function tagAllDestinations(brandId: string): Promise<number> {
  let total = 0;
  for (const prefix of PREFIJOS_CON_DESTINO) total += await tagDestinations(brandId, prefix);
  return total;
}

export type PublicDestination = { slug: string; name: string; kind: string; count: number };

/// Destinos con al menos una postal a la venta, con cuántas tienen.
export async function listPublicDestinations(brandId: string): Promise<PublicDestination[]> {
  const rows = await prisma.productDestination.findMany({
    where: { brandId, slug: { in: [...DESTINOS_CON_PAGINA] }, product: { status: "ACTIVE", available: true } },
    select: { slug: true, name: true, kind: true },
  });
  const map = new Map<string, PublicDestination>();
  for (const r of rows) {
    const found = map.get(r.slug);
    if (found) found.count++;
    else map.set(r.slug, { slug: r.slug, name: r.name, kind: r.kind, count: 1 });
  }
  const order = (kind: string) => ["ciudad", "departamento", "region"].indexOf(kind);
  return [...map.values()].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, "es") : order(a.kind) - order(b.kind)));
}

/// Todas las postales con ese destino (sin importar colección ni estilo) y las
/// colecciones de donde vienen, para enlazarlas.
export async function getDestinationPage(brandId: string, slug: string) {
  // Sin 2 postales o más el destino no tiene página: solo vive en el filtro.
  if (!DESTINOS_CON_PAGINA.has(slug)) return null;
  const rows = await prisma.productDestination.findMany({
    where: { brandId, slug, product: { status: "ACTIVE", available: true } },
    select: { name: true, kind: true, product: { select: { ...cardProductSelect, externalId: true, brandCollections: { select: { collection: { select: { slug: true, name: true } } } } } } },
  });
  if (rows.length === 0) return null;
  const rank = (externalId: string | null) => {
    // Las series del destino (Cartagena, Bogotá) van primero.
    if (externalId?.startsWith("lpv-destino-")) return `0${externalId}`;
    const m = /^lpv-(?:([A-Z]{2,4})-)?([A-E])([1-6])$/.exec(externalId ?? "");
    return m ? `${m[1] ?? "SMC"}${m[2]}${m[3]}` : externalId ?? "";
  };
  const products = rows.map((r) => r.product).sort((a, b) => rank(a.externalId).localeCompare(rank(b.externalId)));
  const collections = new Map<string, { slug: string; name: string }>();
  for (const p of products) for (const c of p.brandCollections) if (!GENERIC_COLLECTIONS.has(c.collection.slug)) collections.set(c.collection.slug, c.collection);
  return { name: rows[0].name, kind: rows[0].kind, products, collections: [...collections.values()] };
}

/// En el menú: «Destinos» → una entrada por destino con página y con postales
/// (un destino sin postales a la venta daría un enlace roto), y «Ver todos los
/// destinos». No repite una entrada que ya exista (por enlace o por nombre).
export async function ensureDestinationMenu(brandId: string): Promise<number> {
  const withProducts = await prisma.productDestination.groupBy({ by: ["slug"], where: { brandId } });
  const withPage = withProducts.map((g) => g.slug).filter((slug) => DESTINOS_CON_PAGINA.has(slug) && DESTINOS[slug]);
  if (withPage.length === 0) return 0;
  // Al menú solo van los destinos curados; el resto se llega por «Ver todos los destinos».
  const wanted = withPage.filter((slug) => MENU_DESTINOS_CURADOS.includes(slug));
  const root = await destinosMenuRoot(brandId);
  let created = 0;
  const add = async (label: string, url: string) => {
    if (await prisma.storefrontMenuItem.findFirst({ where: { brandId, url } })) return;
    if (await prisma.storefrontMenuItem.findFirst({ where: { brandId, parentId: root.id, label } })) return;
    await createStorefrontMenuItem(brandId, { label, url, parentId: root.id });
    created++;
  };
  for (const slug of wanted.filter((s) => DESTINOS[s].tipo === "ciudad")) await add(DESTINOS[slug].nombre, `/destinos/${slug}`);
  for (const slug of wanted.filter((s) => DESTINOS[s].tipo === "departamento" || DESTINOS[s].tipo === "region")) await add(DESTINOS[slug].nombre, `/destinos/${slug}`);
  await add("Ver todos los destinos", "/destinos");
  return created;
}

/// Quita del menú los destinos que ya no tienen página (por ejemplo, si se
/// retiró la colección que los hacía llegar a 2 postales). Deja «Ver todos los destinos».
export async function pruneDestinationMenu(brandId: string): Promise<number> {
  const items = await prisma.storefrontMenuItem.findMany({ where: { brandId, url: { startsWith: "/destinos/" } }, select: { id: true, url: true } });
  const stale = items.filter((i) => !DESTINOS_CON_PAGINA.has(i.url.slice("/destinos/".length)));
  if (stale.length === 0) return 0;
  await prisma.storefrontMenuItem.deleteMany({ where: { id: { in: stale.map((i) => i.id) } } });
  return stale.length;
}

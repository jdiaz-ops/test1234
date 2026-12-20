import { prisma } from "@/lib/prisma";
import { cardProductSelect } from "@/lib/card-product-select";
import { stockWhere, type StockOptions } from "@/lib/product-stock";
import { afinidadDe, LPV_LETTERS, lpvExternalId, parseLpv, pickExplore, pickExploreSurtidos, prefixesDeAfinidad, rankRelated } from "@/lib/palmera-afinidad";
import { getPublicBrandCollections } from "@/server/services/brand-collection-service";
import { NEW_COLLECTIONS } from "@/server/services/store-presets/lapalmeraviajera-colecciones";

/// Productos similares y «explorar otras temáticas» de la ficha de producto
/// (pedido del 2026-12-20): lo parecido es del mismo motivo; lo de explorar,
/// de otros motivos. Hoy aplica a las postales y series de La Palmera Viajera;
/// para cualquier otro producto devuelve null y la ficha usa lo de siempre.

const NOT_WHOLESALE = { NOT: { brandCollections: { some: { collection: { slug: "mayoristas" } } } } } as const;
const SMC_SLUG = "santa-marta-clasica";
const NO_EXPLORAR = new Set(["todas-las-postales", "series-de-6", "kits-de-6", "mayoristas", "destinos"]);

export async function getThematicRelated(brandId: string, productId: string, limit = 4, options?: StockOptions) {
  const me = await prisma.product.findUnique({ where: { id: productId }, select: { externalId: true } });
  const ref = parseLpv(me?.externalId);
  if (!me?.externalId || !ref) return null;
  const wholesale = ref.kind === "surtido"; // los surtidos mayoristas solo se relacionan con surtidos

  const prefixes = prefixesDeAfinidad(ref.prefix);
  const smcIds = prefixes.includes("SMC")
    ? LPV_LETTERS.flatMap((letter) => [1, 2, 3, 4, 5, 6].map((n) => lpvExternalId({ prefix: "SMC", kind: "postal", n }, letter)))
    : [];
  const rows = await prisma.product.findMany({
    where: {
      brandId,
      manual: true,
      status: "ACTIVE",
      available: true,
      id: { not: productId },
      ...(wholesale ? {} : NOT_WHOLESALE),
      ...stockWhere(options),
      AND: [
        { OR: [...prefixes.map((p) => ({ externalId: { startsWith: `lpv-${p}-` } })), ...(smcIds.length ? [{ externalId: { in: smcIds } }] : [])] },
        ...(wholesale ? [{ externalId: { endsWith: "-PACK" } }] : []),
      ],
    },
    select: { ...cardProductSelect, externalId: true },
    take: 1500,
  });
  const chosen = rankRelated({ id: productId, externalId: me.externalId }, rows, limit);
  return chosen.length >= 2 ? chosen : null;
}

export type ExploreCollection = { id: string; name: string; slug: string; imageUrl: string | null };

const prefixBySlug = new Map<string, string>([[SMC_SLUG, "SMC"], ...NEW_COLLECTIONS.map((c): [string, string] => [c.slug, c.prefix])]);

export async function getExploreCollections(brandId: string, productId: string, limit = 8, options?: StockOptions): Promise<ExploreCollection[]> {
  const [collections, me, own] = await Promise.all([
    getPublicBrandCollections(brandId, options),
    prisma.product.findUnique({ where: { id: productId }, select: { externalId: true } }),
    prisma.productBrandCollection.findMany({ where: { productId }, select: { collection: { select: { slug: true } } } }),
  ]);
  const ref = parseLpv(me?.externalId);
  if (!ref || ref.kind === "surtido") return []; // las colecciones son del público; los surtidos exploran surtidos
  const ownSlugs = new Set(own.map((o) => o.collection.slug));
  const pool = collections.filter((c) => !NO_EXPLORAR.has(c.slug) && !ownSlugs.has(c.slug) && c.imageUrl);
  return pickExplore(pool, (slug) => prefixBySlug.get(slug) ?? null, afinidadDe(ref.prefix), productId, limit);
}

/// «Explora otras temáticas» en la página de un surtido mayorista: surtidos de
/// otros motivos (nunca postales sueltas).
export async function getExploreSurtidos(brandId: string, productId: string, limit = 8, options?: StockOptions) {
  const me = await prisma.product.findUnique({ where: { id: productId }, select: { externalId: true } });
  const ref = parseLpv(me?.externalId);
  if (!me?.externalId || ref?.kind !== "surtido") return [];
  const rows = await prisma.product.findMany({
    where: { brandId, manual: true, status: "ACTIVE", available: true, id: { not: productId }, externalId: { endsWith: "-PACK" }, ...stockWhere(options) },
    select: { ...cardProductSelect, externalId: true },
    take: 500,
  });
  return pickExploreSurtidos({ id: productId, externalId: me.externalId }, rows, limit);
}

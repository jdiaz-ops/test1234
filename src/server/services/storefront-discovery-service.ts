import { prisma } from "@/lib/prisma";
import { cardProductSelect } from "@/lib/card-product-select";
import { stockWhere, type StockOptions } from "@/lib/product-stock";
import { afinidadDe, LPV_LETTERS, lpvExternalId, parseLpv, pickExplore, pickExploreSurtidos, prefixesDeAfinidad, rankRelated, seeded } from "@/lib/palmera-afinidad";
import { getPublicBrandCollections } from "@/server/services/brand-collection-service";
import { isRetiredProduct } from "@/server/services/store-presets/lapalmeraviajera-retirar";
import { NEW_COLLECTIONS } from "@/server/services/store-presets/lapalmeraviajera-colecciones";

/// Productos similares y «explorar otras temáticas» de la ficha de producto
/// (pedido del 2026-12-20): lo parecido es del mismo motivo; lo de explorar,
/// de otros motivos. Hoy aplica a las postales y series de La Palmera Viajera;
/// para cualquier otro producto devuelve null y la ficha usa lo de siempre.

const NOT_WHOLESALE = { NOT: { brandCollections: { some: { collection: { slug: "mayoristas" } } } } } as const;
const SMC_SLUG = "santa-marta-clasica";
const NO_EXPLORAR = new Set(["todas-las-postales", "series-de-6", "kits-de-6", "mayoristas", "destinos", "todo-lo-religioso", "todas-las-aves-y-animales", "toda-la-naturaleza"]);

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

export type SetItem = { id: string; slug: string; name: string; shortName: string; imageUrl: string | null; price: number; compareAtPrice?: number | null; stock: number | null };

/// «Completa tu serie» (postal: otras 2 del mismo estilo y colección) y «Combínala
/// con otra serie» (serie: 2 series de colecciones parecidas): se agregan juntas
/// con un solo botón, al precio de cada una (sin descuento). Pedido del 2026-12-20.
export async function getCompleteSet(brandId: string, productId: string, options?: StockOptions): Promise<{ kind: "postal" | "serie"; items: SetItem[] } | null> {
  const me = await prisma.product.findUnique({ where: { id: productId }, select: { externalId: true } });
  const ref = parseLpv(me?.externalId);
  if (!me?.externalId || !ref || ref.kind === "surtido") return null;
  const select = { id: true, slug: true, name: true, imageUrl: true, price: true, stock: true, externalId: true } as const;
  const base = { brandId, manual: true, status: "ACTIVE" as const, available: true, id: { not: productId }, ...stockWhere(options) };
  const shortName = (name: string) => (ref.kind === "postal" ? name.replace(/^Postal\s+/i, "").split(" · ")[0] : name.replace(/^Serie de 6 postales · /, "").split(" · ")[0]);
  let rows: { id: string; slug: string | null; name: string; imageUrl: string | null; price: unknown; stock: number | null; externalId: string | null }[];
  if (ref.kind === "postal") {
    const same = await prisma.product.findMany({
      where: { ...base, externalId: { startsWith: ref.prefix === "SMC" ? `lpv-${ref.letter}` : `lpv-${ref.prefix}-${ref.letter}` } },
      select,
    });
    const candidates = same.filter((r) => {
      const other = parseLpv(r.externalId);
      return other?.kind === "postal" && other.prefix === ref.prefix && other.letter === ref.letter && other.n !== ref.n;
    });
    rows = candidates
      .map((r) => ({ r, k: seeded(`${productId}|${r.id}`) }))
      .sort((a, b) => a.k - b.k)
      .slice(0, 2)
      .map((x) => x.r);
  } else {
    const pool = await prisma.product.findMany({
      where: { ...base, externalId: { endsWith: "-KIT" }, ...NOT_WHOLESALE },
      select,
      take: 800,
    });
    rows = rankRelated({ id: productId, externalId: me.externalId }, pool, 2);
  }
  const items = rows.filter((r) => r.slug).map((r) => ({ id: r.id, slug: r.slug!, name: r.name, shortName: shortName(r.name), imageUrl: r.imageUrl, price: Number(r.price), stock: r.stock }));
  return items.length === 2 ? { kind: ref.kind, items } : null;
}

/// Al final de cada colección (pedido del 2026-12-20): «También te puede gustar»
/// (series de colecciones del mismo motivo) y «Explora otras temáticas» (colecciones
/// de otros motivos), para que sigan explorando. No aplica a Mayoristas.
export async function getCollectionRecommendations(brandId: string, collectionSlug: string, options?: StockOptions) {
  if (collectionSlug === "mayoristas") return { similar: [], explore: [] as ExploreCollection[] };
  const prefix = prefixBySlug.get(collectionSlug) ?? null;
  const others = prefix ? prefixesDeAfinidad(prefix).filter((p) => p !== prefix) : [];
  const rows =
    prefix && others.length > 0
      ? await prisma.product.findMany({
          where: {
            brandId,
            manual: true,
            status: "ACTIVE",
            available: true,
            ...NOT_WHOLESALE,
            ...stockWhere(options),
            AND: [{ OR: others.map((p) => ({ externalId: { startsWith: `lpv-${p}-` } })) }, { externalId: { endsWith: "-KIT" } }],
          },
          select: { ...cardProductSelect, externalId: true },
          take: 300,
        })
      : [];
  const similar = prefix ? rankRelated({ id: `col-${collectionSlug}`, externalId: `lpv-${prefix}-A-KIT` }, rows, 4) : [];
  const collections = await getPublicBrandCollections(brandId, options);
  const pool = collections.filter((c) => !NO_EXPLORAR.has(c.slug) && c.slug !== collectionSlug && c.imageUrl);
  const explore = pickExplore(pool, (slug) => prefixBySlug.get(slug) ?? null, prefix ? afinidadDe(prefix) : null, `col-${collectionSlug}`, 8);
  return { similar: similar.length >= 2 ? similar : [], explore };
}

export type WholesaleDesign = { id: string; slug: string; name: string; imageUrl: string | null; stock: number | null; n: number };
export type WholesaleStyle = { letter: string; name: string; designs: WholesaleDesign[] };

/// «Arma tu surtido» (pedido del 2026-12-20): en la página de un surtido, los 6 diseños de su
/// colección en cada estilo, para pedirlos sueltos por paquetes de 6. Cada uno es la postal de
/// siempre (mismo código); el carrito guarda la cantidad en postales.
export async function getWholesaleDesigns(brandId: string, productId: string, currentName: string, options?: StockOptions): Promise<{ currentLetter: string; styles: WholesaleStyle[] } | null> {
  const me = await prisma.product.findUnique({ where: { id: productId }, select: { externalId: true } });
  const ref = parseLpv(me?.externalId);
  if (!ref || ref.kind !== "surtido") return null;
  const ids = LPV_LETTERS.flatMap((letter) => [1, 2, 3, 4, 5, 6].map((n) => lpvExternalId({ prefix: ref.prefix, kind: "postal", n }, letter)));
  const rows = await prisma.product.findMany({
    where: { brandId, manual: true, status: "ACTIVE", available: true, externalId: { in: ids }, ...stockWhere(options) },
    select: { id: true, slug: true, name: true, imageUrl: true, stock: true, externalId: true, attributes: true },
  });
  const styles: WholesaleStyle[] = [];
  for (const letter of LPV_LETTERS) {
    const mine = rows
      .map((r) => ({ r, p: parseLpv(r.externalId) }))
      .filter((x) => x.p?.letter === letter && x.r.slug)
      .sort((a, b) => (a.p!.n ?? 0) - (b.p!.n ?? 0));
    if (mine.length === 0) continue;
    const attrs = (mine[0].r.attributes ?? {}) as Record<string, unknown>;
    styles.push({
      letter,
      name: typeof attrs["Estilo"] === "string" ? (attrs["Estilo"] as string) : letter,
      designs: mine.map(({ r, p }) => ({ id: r.id, slug: r.slug!, name: r.name.replace(/^Postal\s+/i, "").split(" · ")[0], imageUrl: r.imageUrl, stock: r.stock, n: p!.n ?? 0 })),
    });
  }
  void currentName;
  return styles.length > 0 ? { currentLetter: ref.letter, styles } : null;
}

/// «También te puede gustar» del carrito (pedido del 2026-12-21): sugerencias
/// del mismo motivo de lo que ya lleva la persona (quien lleva vírgenes ve más
/// religiosas), del mismo tipo (postales con postales, series con series) y, en
/// el carrito mayorista, solo surtidos. Si el carrito no es de La Palmera
/// Viajera devuelve null y se usan las sugerencias de siempre.
export async function getCartSuggestions(brandId: string, cartProductIds: string[], wholesale: boolean, limit = 4, options?: StockOptions) {
  const inCart = await prisma.product.findMany({ where: { brandId, id: { in: cartProductIds } }, select: { id: true, externalId: true } });
  const refs = inCart.flatMap((p) => {
    const ref = parseLpv(p.externalId);
    return ref ? [ref] : [];
  });
  if (refs.length === 0) return null;

  // Mayorista: surtidos. Público: lo mismo que lleva (postales o series), lo que más lleve.
  const count = (kind: string) => refs.filter((r) => r.kind === kind).length;
  const kind = wholesale ? "surtido" : count("serie") > count("postal") ? "serie" : "postal";
  const suffix = kind === "surtido" ? "-PACK" : kind === "serie" ? "-KIT" : null;

  const familyCount = new Map<string, number>();
  const letterCount = new Map<string, number>();
  for (const r of refs) {
    familyCount.set(afinidadDe(r.prefix), (familyCount.get(afinidadDe(r.prefix)) ?? 0) + 1);
    letterCount.set(r.letter, (letterCount.get(r.letter) ?? 0) + 1);
  }
  const families = [...familyCount.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f);
  const cartPrefixes = new Set(refs.map((r) => r.prefix));
  const topLetter = [...letterCount.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const taken = new Set(refs.map((r) => (r.kind === "postal" ? `${r.prefix}-${r.n}` : `${r.prefix}-${r.letter}`)));
  const seed = [...cartProductIds].sort().join(",");

  const rows = await prisma.product.findMany({
    where: {
      brandId,
      manual: true,
      status: "ACTIVE",
      available: true,
      id: { notIn: cartProductIds },
      ...(wholesale ? {} : NOT_WHOLESALE),
      ...stockWhere(options),
      externalId: suffix ? { startsWith: "lpv-", endsWith: suffix } : { startsWith: "lpv-" },
    },
    select: { ...cardProductSelect, externalId: true },
    take: 2500,
  });

  const scored = rows.flatMap((c) => {
    const ref = parseLpv(c.externalId);
    if (!ref || ref.kind !== kind) return [];
    const design = ref.kind === "postal" ? `${ref.prefix}-${ref.n}` : `${ref.prefix}-${ref.letter}`;
    if (taken.has(design)) return [];
    const famIndex = families.indexOf(afinidadDe(ref.prefix));
    // Primero el mismo motivo (la familia que más lleva), luego lo demás.
    const base = famIndex >= 0 ? famIndex * 2 + (cartPrefixes.has(ref.prefix) ? 0 : 0.5) : 20;
    const score = base + (ref.letter === topLetter ? 0 : 0.4) + seeded(`${seed}|${c.id}`) * 0.4;
    return [{ c, ref, score }];
  });
  scored.sort((a, b) => a.score - b.score);

  // Sin repetir diseño ni llenar todo con una sola colección.
  const chosen: typeof rows = [];
  const seen = new Set<string>();
  const perPrefix = new Map<string, number>();
  for (const { c, ref } of scored) {
    const design = ref.kind === "postal" ? `${ref.prefix}-${ref.n}` : `${ref.prefix}-${ref.letter}`;
    if (seen.has(design)) continue;
    const n = perPrefix.get(ref.prefix) ?? 0;
    if (n >= (kind === "postal" ? 2 : 1)) continue;
    seen.add(design);
    perPrefix.set(ref.prefix, n + 1);
    chosen.push(c);
    if (chosen.length >= limit) break;
  }
  return chosen.length > 0 ? chosen : null;
}

export type PaqueteDe6 = { id: string; slug: string; name: string; imageUrl: string | null; images: string[]; stock: number | null; attributes: Record<string, string> };

/// «Paquetes de 6» (pedido del 2026-12-22): cada postal suelta de la tienda vista como un paquete de 6 del mismo
/// diseño para mayoristas. No son productos nuevos: es la misma postal (mismo código e inventario), que el carrito
/// guarda en postales sueltas mayoristas. Quedan fuera las retiradas y las que no alcanzan para un paquete.
export async function getWholesalePaquetes(brandId: string, packSize: number, options?: StockOptions): Promise<PaqueteDe6[]> {
  const rows = await prisma.product.findMany({
    where: {
      brandId,
      manual: true,
      status: "ACTIVE",
      available: true,
      externalId: { startsWith: "lpv-" },
      NOT: [{ externalId: { endsWith: "-KIT" } }, { externalId: { endsWith: "-PACK" } }, { brandCollections: { some: { collection: { slug: "mayoristas" } } } }],
      ...stockWhere(options),
    },
    select: { id: true, slug: true, name: true, imageUrl: true, stock: true, externalId: true, attributes: true, images: { select: { url: true }, orderBy: { position: "asc" }, take: 4 } },
    orderBy: { createdAt: "asc" },
  });
  return rows
    .filter((r) => parseLpv(r.externalId)?.kind === "postal" && r.slug && !isRetiredProduct(r.externalId, r.attributes) && (r.stock == null || r.stock >= packSize))
    .map((r) => {
      const attrs: Record<string, string> = {};
      for (const [k, v] of Object.entries((r.attributes as Record<string, unknown> | null) ?? {})) if (typeof v === "string") attrs[k] = v;
      return { id: r.id, slug: r.slug!, name: r.name, imageUrl: r.imageUrl, images: r.images.map((i) => i.url), stock: r.stock, attributes: attrs };
    });
}

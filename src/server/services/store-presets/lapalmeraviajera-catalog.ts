import { prisma } from "@/lib/prisma";
import { createManualProduct, type ManualProductInput } from "@/server/services/brand-store-product-service";
import { createBrandCollection } from "@/server/services/brand-collection-service";
import { createStorefrontMenuItem } from "@/server/services/store-page-service";
import { syncBundleStock } from "@/server/services/bundle-service";
import { driveImageUrl } from "@/server/services/store-presets/lapalmeraviajera-fotos";

/// El catálogo de La Palmera Viajera, colección por colección (pedido del
/// 2026-12-18). Cada colección nueva es un `CollectionSpec` en
/// lapalmeraviajera-colecciones.ts y se publica sola al desplegar (un paso
/// por colección, ver data-steps). Una colección = un lugar (destino) o un
/// tema, con 6 diseños × 3 estilos = 18 postales, un kit de 6 por estilo
/// ($30.000) y un pack mayorista por estilo y tamaño.
///
/// Códigos: {PREFIJO}-{ESTILO}{DISEÑO}, ej. SMC-A1 = Santa Marta Clásica,
/// óleo, diseño 1. Estilos: A Óleo, B Serigrafía, C Minimal de línea.

export const STYLES = [
  { letter: "A", name: "Óleo" },
  { letter: "B", name: "Serigrafía" },
  { letter: "C", name: "Minimal de línea" },
  { letter: "D", name: "Vitral" },
  { letter: "E", name: "Retablo popular" },
] as const;

/// Los estilos que lleva una colección: por defecto los tres primeros (óleo,
/// serigrafía y minimal); una colección puede traer más (`styles`).
const DEFAULT_STYLES = ["A", "B", "C"];
/// Cada colección puede darle otro nombre (y otra descripción corta) a una
/// letra: en Aves de la Sierra Nevada D es «Lámina de naturalista» y E «Papel
/// recortado»; en Vírgenes de Colombia siguen Vitral y Retablo popular.
type StyleOverrides = { styleNames?: Record<string, string>; styleLooks?: Record<string, string> };
export const styleOf = (spec: StyleOverrides, letter: string): { letter: string; name: string } => {
  const base = STYLES.find((s) => s.letter === letter);
  if (!base) throw new Error(`Estilo inválido: ${letter}`);
  return { letter, name: spec.styleNames?.[letter] ?? base.name };
};
export const stylesOf = (spec: { styles?: string[] } & StyleOverrides) =>
  STYLES.filter((s) => (spec.styles ?? DEFAULT_STYLES).includes(s.letter)).map((s) => styleOf(spec, s.letter));

export const KIT_PRICE = 30000;
/// Lo que costarían las 6 postales sueltas ($6.000 × 6): va tachado junto al precio del kit.
export const KIT_COMPARE_PRICE = 36000;
export const POSTAL_PRICE = 6000;
export const PACKS = [
  { label: "Starter", units: 6, price: 90000 },
  { label: "Tienda", units: 12, price: 165600 },
  { label: "Mayorista", units: 24, price: 302400 },
] as const;

export type CollectionSpec = {
  /// Letras de los estilos de la colección (por defecto A, B y C). A Óleo, B
  /// Serigrafía, C Minimal de línea, D Vitral, E Retablo popular.
  styles?: string[];
  /// Nombre del estilo por letra, si esta colección lo llama distinto
  /// ({ D: "Lámina de naturalista", E: "Papel recortado" }).
  styleNames?: Record<string, string>;
  /// Cómo se describe el estilo por letra en las descripciones (si cambia el nombre).
  styleLooks?: Record<string, string>;
  /// Una frase corta por diseño (en el orden de `designs`), sin datos inventados;
  /// va en la ficha de cada postal.
  designNotes?: string[];
  /// 2 a 4 letras mayúsculas: SMC, TYE, AVE…
  prefix: string;
  name: string;
  slug: string;
  /// Lugar (va en el menú «Destinos») o tema (en «Temas»).
  kind: "destino" | "tema";
  /// destino: el lugar ("Tayrona") que agrupa varias colecciones en el menú
  /// (obligatorio). tema: la familia ("Aves", "Flores", "Religiosas") que
  /// agrupa varias colecciones; sin familia, la colección va directo en Temas.
  group?: string;
  description: string;
  /// Exactamente 6, en orden (el número del diseño es la posición + 1).
  designs: string[];
  /// Ids de Drive de las 6 fotos de cada postal: «A1» → [portada, frente y
  /// reverso, medidas, escritorio, repisa, regalo].
  photos?: Record<string, string[]>;
  /// La «pared de postales» (imagen de la colección).
  wall?: string;
  /// Ids de Drive de las 4 fotos de cada kit y pack, por clave {ESTILO}-{TIPO}:
  /// «A-KIT», «A-P36», «A-P72», «A-P144» → [portada, qué incluye, frente y
  /// reverso, escritorio]. Sin fotos propias llevan la pared de postales.
  listingPhotos?: Record<string, string[]>;
  /// Unidades de cada postal al publicar (por defecto 100: se imprime bajo demanda).
  initialStock?: number;
};

export const MENU_ROOTS = { destinos: "Destinos", temas: "Temas" } as const;

const slugify = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export function validateSpec(spec: CollectionSpec) {
  if (!/^[A-Z]{2,4}$/.test(spec.prefix)) throw new Error(`Prefijo inválido: ${spec.prefix}`);
  if (spec.designs.length !== 6) throw new Error(`${spec.name}: la colección lleva 6 diseños.`);
  if (spec.kind === "destino" && !spec.group) throw new Error(`${spec.name}: falta el destino (group).`);
}

/// El padre con ese nombre (sin link) en el menú, o lo crea.
async function menuParent(brandId: string, label: string, parentId: string | null) {
  const found = await prisma.storefrontMenuItem.findFirst({ where: { brandId, label, parentId } });
  return found ?? createStorefrontMenuItem(brandId, { label, url: "#", parentId });
}

/// Pone la colección en el menú: Destinos → {lugar} → {colección}, o Temas → {colección}.
/// El menú de la tienda esconde solo lo que no tiene productos a la venta.
export async function addCollectionToMenu(brandId: string, spec: CollectionSpec) {
  const root = await menuParent(brandId, spec.kind === "destino" ? MENU_ROOTS.destinos : MENU_ROOTS.temas, null);
  const parent = spec.group ? await menuParent(brandId, spec.group, root.id) : root;
  const url = `/coleccion/${spec.slug}`;
  const exists = await prisma.storefrontMenuItem.findFirst({ where: { brandId, url } });
  if (!exists) await createStorefrontMenuItem(brandId, { label: spec.name, url, parentId: parent.id });
}

// `_description` se conserva solo para no tocar todas las llamadas.
export async function collectionBySlug(brandId: string, slug: string, name: string, _description: string) {
  return (
    (await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug } } })) ??
    // Sin texto bajo el título de la colección (pedido del 2026-12-19): la descripción no se guarda.
    (await createBrandCollection(brandId, { name }))
  );
}

/// La colección de las series de 6 (antes «kits-de-6»): la dirección nueva es
/// series-de-6; si todavía no se renombró (paso 029) se usa la anterior.
export async function seriesCollection(brandId: string) {
  return (
    (await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug: "series-de-6" } } })) ??
    (await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug: "kits-de-6" } } })) ??
    (await createBrandCollection(brandId, { name: "Series de 6" }))
  );
}

/// Publica una colección completa. Se puede repetir sin duplicar nada. Los
/// productos quedan ACTIVOS solo cuando tienen fotos en Marcolini (ver el
/// paso de fotos); sin fotos quedan en borrador.
export async function publishCollectionSpec(brandId: string, spec: CollectionSpec): Promise<{ products: number }> {
  validateSpec(spec);
  const brand = await prisma.brandProfile.findUniqueOrThrow({ where: { id: brandId }, select: { storefrontSlug: true } });
  if (brand.storefrontSlug !== "lapalmeraviajera") throw new Error("Esta plantilla es solo para la tienda lapalmeraviajera.");

  const collection = await collectionBySlug(brandId, spec.slug, spec.name, spec.description);
  const all = await collectionBySlug(brandId, "todas-las-postales", "Todas las postales", "Todas las postales de La Palmera Viajera, en sus tres estilos.");
  // La pared de postales es la imagen de la colección (si todavía no tiene una).
  if (spec.wall && !collection.imageUrl) await prisma.brandCollection.update({ where: { id: collection.id }, data: { imageUrl: driveImageUrl(spec.wall) } });

  let created = 0;
  const make = async (externalId: string, collectionIds: string[], data: ManualProductInput) => {
    if (await prisma.product.findFirst({ where: { brandId, externalId }, select: { id: true } })) return;
    await createManualProduct(brandId, { ...data, externalId, status: "DRAFT", collectionIds });
    created++;
  };
  const placeKey = spec.kind === "destino" ? "Destino" : "Tema";
  const place = spec.group ?? spec.name;

  // El orden en la colección es el de creación: arriba el kit, luego las
  // postales por estilo (óleo 1 a 6, serigrafía 1 a 6, minimal 1 a 6).
  for (const style of stylesOf(spec)) {
    for (const [i, design] of spec.designs.entries()) {
      const code = `${style.letter}${i + 1}`;
      await make(`lpv-${spec.prefix}-${code}`, [collection.id, all.id], {
        name: `Postal ${design} · ${style.name}`,
        slug: slugify(`${design} ${style.name} ${spec.prefix}`),
        description: `<p>Postal de ${design}, en estilo ${style.name}.${spec.designNotes?.[i] ? ` ${spec.designNotes[i]}` : ""} Vertical, de 10 × 15 cm, para decorar, guardar o regalar.</p>`,
        price: POSTAL_PRICE,
        stock: spec.initialStock ?? 100,
        sku: `${spec.prefix}-${code}`,
        attributes: { Estilo: style.name, [placeKey]: place, Colección: spec.name },
      });
    }
  }

  // Un kit y tres packs por estilo (SMC-A-KIT, SMC-A-P36…), cada uno con sus fotos.
  for (const style of stylesOf(spec)) created += await publishStyleListings(brandId, spec, style.letter);
  await orderCollection(brandId, spec.slug);
  await orderCollection(brandId, "todas-las-postales");
  await addCollectionToMenu(brandId, spec);
  // Destinos (lugares) de sus postales, según data/destinos.json. Import dinámico: el servicio de destinos usa este archivo.
  const { tagDestinations, ensureDestinationMenu } = await import("@/server/services/destination-service");
  if ((await tagDestinations(brandId, spec.prefix)) > 0) await ensureDestinationMenu(brandId);
  return { products: created };
}

/// Los listados de un estilo (pedido del 2026-12-18): un kit de 6 (una de
/// cada diseño, $30.000, para el público) y tres packs mayoristas (6, 12 o 24 de
/// cada diseño, solo en Mayoristas). Códigos {PREFIJO}-{ESTILO}-{TIPO}:
/// SMC-A-KIT, SMC-A-P36, SMC-A-P72, SMC-A-P144. No tienen inventario propio:
/// salen de las 6 postales del estilo. Sin fotos quedan en borrador.
export const LISTINGS = [
  { code: "KIT", perDesign: 1, price: KIT_PRICE },
  { code: "P36", perDesign: PACKS[0].units, price: PACKS[0].price, label: PACKS[0].label },
  { code: "P72", perDesign: PACKS[1].units, price: PACKS[1].price, label: PACKS[1].label },
  { code: "P144", perDesign: PACKS[2].units, price: PACKS[2].price, label: PACKS[2].label },
] as const;

/// La Colección 1 se armó antes de este sistema y sus postales son lpv-A1; las demás, lpv-TYE-A1.
export const postalExternalId = (prefix: string, letter: string, n: number) => (prefix === "SMC" ? `lpv-${letter}${n}` : `lpv-${prefix}-${letter}${n}`);
export const listingExternalId = (prefix: string, letter: string, code: string) => `lpv-${prefix}-${letter}-${code}`;
const cop = (n: number) => `$${n.toLocaleString("es-CO")}`;

export type ListingCollection = Pick<CollectionSpec, "prefix" | "name" | "slug" | "listingPhotos" | "wall" | "styleNames" | "styleLooks"> & { designs?: string[] };

/// Fotos de un listado: las de la colección (4 ids) o, si no hay, la pared de postales.
export function listingPhotoIds(spec: ListingCollection, letter: string, code: string): string[] {
  return spec.listingPhotos?.[`${letter}-${code}`] ?? (spec.wall ? [spec.wall] : []);
}

export async function publishStyleListings(brandId: string, spec: ListingCollection, letter: string): Promise<number> {
  const style = styleOf(spec, letter);
  const collection = await collectionBySlug(brandId, spec.slug, spec.name, "");
  const kits = await seriesCollection(brandId);
  const packs = await collectionBySlug(brandId, "mayoristas", "Mayoristas", "Surtidos al por mayor para hoteles, hostales y tiendas.");
  const all = await collectionBySlug(brandId, "todas-las-postales", "Todas las postales", "Todas las postales de La Palmera Viajera, en sus tres estilos.");
  const postalIds = (
    await prisma.product.findMany({
      where: { brandId, externalId: { in: [1, 2, 3, 4, 5, 6].map((n) => postalExternalId(spec.prefix, letter, n)) } },
      select: { id: true },
    })
  ).map((p) => p.id);

  let created = 0;
  const kit = LISTINGS[0];
  {
    const externalId = listingExternalId(spec.prefix, letter, kit.code);
    let product = await prisma.product.findFirst({ where: { brandId, externalId }, select: { id: true } });
    if (!product) {
      const name = `Serie de 6 postales · ${spec.name} · ${style.name}`;
      await createManualProduct(brandId, {
        externalId,
        name,
        slug: slugify(name),
        description: kitDescription(spec, letter),
        largeDescription: true,
        price: kit.price,
        compareAtPrice: KIT_COMPARE_PRICE,
        sku: `${spec.prefix}-${letter}-${kit.code}`,
        status: "DRAFT",
        collectionIds: [collection.id, kits.id, all.id],
        images: listingPhotoIds(spec, letter, kit.code).map(driveImageUrl),
        attributes: { Tipo: "Serie", Estilo: style.name, Colección: spec.name },
      });
      product = await prisma.product.findFirstOrThrow({ where: { brandId, externalId }, select: { id: true } });
      created++;
    }
    // Los kits van también en «Todas las postales» (arriba, antes de las postales).
    await prisma.productBrandCollection.createMany({ data: [{ productId: product.id, collectionId: all.id, position: 0 }], skipDuplicates: true });
    // Fotos que llegaron después de crear el listado: se agregan al final.
    const wanted = listingPhotoIds(spec, letter, kit.code);
    const have = await prisma.productImage.count({ where: { productId: product.id } });
    if (wanted.length > have) {
      await prisma.productImage.createMany({ data: wanted.slice(have).map((id, i) => ({ productId: product!.id, url: driveImageUrl(id), position: have + i })) });
      if (have === 0) await prisma.product.update({ where: { id: product.id }, data: { imageUrl: driveImageUrl(wanted[0]) } });
    }
    if ((await prisma.productBundleItem.count({ where: { bundleProductId: product.id } })) === 0 && postalIds.length > 0) {
      await prisma.productBundleItem.createMany({
        data: postalIds.map((componentProductId) => ({ bundleProductId: product!.id, bundleVariantId: null, componentProductId, componentVariantId: null, quantity: kit.perDesign })),
      });
    }
  }
  created += await publishStylePack(brandId, spec, letter, packs.id, postalIds);
  await syncBundleStock(prisma);
  return created;
}

const STYLE_LOOK: Record<string, string> = {
  A: "pintadas al óleo, con la luz dorada del Caribe",
  B: "en serigrafía, con colores planos y mucho carácter",
  C: "en línea fina, limpias y minimalistas",
  D: "en vitral, con colores que brillan como luz a través del cristal",
  E: "en retablo popular, con color pleno y mucha devoción",
};

const names = (designs?: string[]) => (designs && designs.length === 6 ? `${designs.slice(0, 5).join(", ")} y ${designs[5]}` : "los 6 diseños de la colección");

/// Descripción del producto de packs: precisa (cuánto trae cada opción y a cuánto sale cada postal) y pensada para que den ganas de pedir.
export function packDescription(spec: Pick<ListingCollection, "name" | "designs" | "styleNames" | "styleLooks">, letter: string) {
  const style = styleOf(spec, letter);
  return [
    `<p><strong>Llena tu vitrina con ${spec.name}.</strong> Seis diseños ${spec.styleLooks?.[letter] ?? STYLE_LOOK[letter]}: ${names(spec.designs)}. Cada surtido trae los 6 diseños en cantidades iguales, para que tu exhibidor luzca completo desde el primer día.</p>`,
    `<ul>${PACK_TIERS.map((t) => `<li><strong>Surtido de ${t.perDesign * 6} postales</strong>: ${t.perDesign} de cada diseño, a ${cop(t.price / (t.perDesign * 6))} c/u.${t.label === "Mayorista" ? " El mejor precio por postal." : t.label === "Starter" ? " Ideal para probar." : ""}</li>`).join("")}</ul>`,
    `<p>Postales de 10 × 15 cm en cartulina opalina mate, listas para exhibir, enmarcar o regalar. Vienen sueltas, sin fajilla ni marco. Estilo ${style.name}. Puedes combinar surtidos de distintas colecciones y estilos en un mismo pedido.</p>`,
  ].join("");
}

export function kitDescription(spec: Pick<ListingCollection, "name" | "designs" | "styleNames" | "styleLooks">, letter: string) {
  const style = styleOf(spec, letter);
  return [
    `<p><strong>La colección ${spec.name} completa, en una sola serie.</strong> Seis diseños ${spec.styleLooks?.[letter] ?? STYLE_LOOK[letter]}: ${names(spec.designs)}. Una postal de cada diseño, por $30.000 en vez de $36.000.</p>`,
    `<p>Postales de 10 × 15 cm en cartulina opalina mate, sueltas y sin fajilla ni marco, para guardar, enmarcar o regalar. Estilo ${style.name}.</p>`,
  ].join("");
}

const PACK_TIERS = LISTINGS.filter((l) => l.code !== "KIT");
/// «Surtido de 36 (6 de cada diseño)»: el título de la opción es lo que va antes del paréntesis.
export const packOptionLabel = (t: { label?: string; perDesign: number }) => `Surtido de ${t.perDesign * 6} (${t.perDesign} de cada diseño)`;
export const packExternalId = (prefix: string, letter: string) => `lpv-${prefix}-${letter}-PACK`;

/// Cada opción del pack (Starter, Tienda, Mayorista) con sus fotos exactas:
/// la galería del producto pasa a ser la del Starter y cada variante lleva las
/// suyas. Solo toca los packs cuyas opciones todavía no tienen fotos propias
/// (después, las fotos ya copiadas a Marcolini no se vuelven a enlazar a Drive).
export async function setPackPhotos(brandId: string, spec: ListingCollection, letter: string): Promise<boolean> {
  const product = await prisma.product.findFirst({
    where: { brandId, externalId: packExternalId(spec.prefix, letter) },
    select: { id: true, images: { orderBy: { position: "asc" }, select: { url: true } }, variants: { select: { id: true, sku: true, imageUrl: true, images: true } } },
  });
  if (!product || product.variants.length === 0 || product.variants.every((v) => v.images.length > 0)) return false;

  const drive = (tier: (typeof PACK_TIERS)[number]) => listingPhotoIds(spec, letter, tier.code).map(driveImageUrl);
  const [dStarter, dTienda, dMayorista] = PACK_TIERS.map(drive);
  const e = product.images.map((i) => i.url);
  const variantOf = (tier: (typeof PACK_TIERS)[number]) => product.variants.find((v) => v.sku === `${spec.prefix}-${letter}-${tier.code}`);
  let sets: string[][];
  if (e.length === 13) {
    // La galería anterior mezclaba las fotos de los tres packs: portada del
    // Starter, los tres «qué incluye», frente y reverso, escritorio, la pared y
    // las 6 portadas. Se reordenan las que ya están copiadas en Marcolini y solo
    // las dos fotos de escritorio que faltan se traen de Drive.
    const common = e.slice(6); // pared + 6 portadas
    sets = [
      [e[0], e[1], e[4], e[5], ...common],
      [variantOf(PACK_TIERS[1])?.imageUrl ?? dTienda[0], e[2], e[4], dTienda[3], ...common],
      [variantOf(PACK_TIERS[2])?.imageUrl ?? dMayorista[0], e[3], e[4], dMayorista[3], ...common],
    ];
  } else {
    sets = [dStarter, dTienda, dMayorista];
  }
  await prisma.$transaction([
    prisma.productImage.deleteMany({ where: { productId: product.id } }),
    prisma.productImage.createMany({ data: sets[0].map((url, position) => ({ productId: product.id, url, position })) }),
    prisma.product.update({ where: { id: product.id }, data: { imageUrl: sets[0][0] ?? null } }),
    ...PACK_TIERS.flatMap((tier, i) => {
      const variant = variantOf(tier);
      return variant ? [prisma.productVariant.update({ where: { id: variant.id }, data: { images: sets[i], imageUrl: sets[i][0] ?? null } })] : [];
    }),
  ]);
  return true;
}

/// Un solo producto de packs por estilo (SMC-A-PACK) con 3 opciones: Starter
/// (SMC-A-P36), Tienda (P72) y Mayorista (P144), «desde $90.000». Al escoger
/// una opción cambia el precio y la portada. La galería lleva las fotos
/// comunes y las tres «Qué incluye», una por pack.
async function publishStylePack(brandId: string, spec: ListingCollection, letter: string, packsCollectionId: string, postalIds: string[]): Promise<number> {
  const style = styleOf(spec, letter);
  const externalId = packExternalId(spec.prefix, letter);

  // El sistema anterior: un producto por pack. Se borra si nadie lo compró; si tiene pedidos, queda oculto.
  for (const tier of PACK_TIERS) {
    const old = await prisma.product.findFirst({ where: { brandId, externalId: listingExternalId(spec.prefix, letter, tier.code) }, select: { id: true, sku: true } });
    if (!old) continue;
    if ((await prisma.storeOrderItem.count({ where: { productId: old.id } })) === 0) await prisma.product.delete({ where: { id: old.id } });
    else await prisma.product.update({ where: { id: old.id }, data: { status: "DRAFT", available: false, sku: `${old.sku}-v1` } });
  }

  let product = await prisma.product.findFirst({ where: { brandId, externalId }, select: { id: true } });
  let created = 0;
  if (!product) {
    // La galería del producto es la del Starter (la opción que abre escogida); cada opción trae sus fotos exactas.
    const gallery = listingPhotoIds(spec, letter, PACK_TIERS[0].code);
    const name = `${spec.name} · ${style.name}`;
    await createManualProduct(brandId, {
      externalId,
      name,
      slug: slugify(`surtido mayorista de postales ${name}`),
      description: packDescription(spec, letter),
      largeDescription: true,
      price: PACK_TIERS[0].price,
      sku: `${spec.prefix}-${letter}-PACK`,
      status: "DRAFT",
      collectionIds: [packsCollectionId],
      images: gallery.map(driveImageUrl),
      hasVariants: true,
      optionNames: ["Tamaño"],
      variants: PACK_TIERS.map((t) => {
        const portada = listingPhotoIds(spec, letter, t.code)[0];
        return {
          option1Value: packOptionLabel(t),
          option2Value: null,
          option3Value: null,
          price: t.price,
          sku: `${spec.prefix}-${letter}-${t.code}`,
          stock: 0,
          imageUrl: portada ? driveImageUrl(portada) : null,
          images: listingPhotoIds(spec, letter, t.code).map(driveImageUrl),
        };
      }),
      attributes: { Tipo: "Mayoristas", Estilo: style.name, Colección: spec.name },
    });
    product = await prisma.product.findFirstOrThrow({ where: { brandId, externalId }, select: { id: true } });
    created++;
  }
  if ((await prisma.productBundleItem.count({ where: { bundleProductId: product.id } })) === 0 && postalIds.length > 0) {
    const variants = await prisma.productVariant.findMany({ where: { productId: product.id }, select: { id: true, sku: true } });
    for (const tier of PACK_TIERS) {
      const variant = variants.find((v) => v.sku === `${spec.prefix}-${letter}-${tier.code}`);
      if (!variant) continue;
      await prisma.productBundleItem.createMany({
        data: postalIds.map((componentProductId) => ({ bundleProductId: product!.id, bundleVariantId: variant.id, componentProductId, componentVariantId: null, quantity: tier.perDesign })),
      });
    }
  }
  return created;
}

/// El orden de una colección: arriba los kits (óleo, serigrafía, minimal), luego
/// las postales por estilo y número; lo demás al final.
export async function orderCollection(brandId: string, slug: string) {
  const collection = await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug } }, select: { id: true } });
  if (!collection) return;
  const rows = await prisma.productBrandCollection.findMany({ where: { collectionId: collection.id }, select: { productId: true, product: { select: { externalId: true } } } });
  const letters = STYLES.map((s) => s.letter as string);
  // Orden de las colecciones (el del plan); las demás, al final.
  const PLAN = ["SMC", "TYE", "MIS", "SMH", "TYX", "SNA", "SMP", "CSI", "SMU", "TYS", "CSJ", "VIR", "AVE", "AVC", "FAN", "FAG", "FAR", "VIS", "SAT", "SAC", "SAM", "SAO", "FNV", "FOB", "AVK", "FLO", "FLT", "FLE", "CFL", "PAL", "ARB", "MAP", "FRU", "CAC", "CLA", "CTG", "BOG", "MED", "EJE", "MAR", "AGU", "PBA", "PBB", "PTA", "PTB"];
  const planIndex = (prefix: string) => (PLAN.includes(prefix) ? PLAN.indexOf(prefix) : PLAN.length);
  const rank = (externalId: string | null): number[] => {
    const kit = /^lpv-([A-Z]{2,4})-([A-E])-KIT$/.exec(externalId ?? "");
    if (kit) return [0, planIndex(kit[1]), letters.indexOf(kit[2]), 0];
    const pack = /^lpv-([A-Z]{2,4})-([A-E])-PACK$/.exec(externalId ?? "");
    if (pack) return [0, planIndex(pack[1]), letters.indexOf(pack[2]), 0];
    const postal = /^lpv-(?:([A-Z]{2,4})-)?([A-E])([1-6])$/.exec(externalId ?? "");
    if (postal) return [1, planIndex(postal[1] ?? "SMC"), letters.indexOf(postal[2]), Number(postal[3])];
    return [2, 0, 0, 0];
  };
  const sorted = [...rows].sort((a, b) => {
    const ra = rank(a.product.externalId);
    const rb = rank(b.product.externalId);
    return ra[0] - rb[0] || ra[1] - rb[1] || ra[2] - rb[2] || ra[3] - rb[3];
  });
  for (const [position, row] of sorted.entries()) {
    await prisma.productBrandCollection.updateMany({ where: { collectionId: collection.id, productId: row.productId }, data: { position } });
  }
  await prisma.brandCollection.update({ where: { id: collection.id }, data: { sortOrder: "MANUAL" } });
}

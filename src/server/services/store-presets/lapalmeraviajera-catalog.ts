import { prisma } from "@/lib/prisma";
import { createManualProduct, type ManualProductInput } from "@/server/services/brand-store-product-service";
import { createBrandCollection } from "@/server/services/brand-collection-service";
import { createStorefrontMenuItem } from "@/server/services/store-page-service";
import { syncBundleStock } from "@/server/services/bundle-service";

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
] as const;

export const KIT_PRICE = 30000;
export const POSTAL_PRICE = 6000;
export const PACKS = [
  { label: "Starter", units: 6, price: 90000 },
  { label: "Tienda", units: 12, price: 165600 },
  { label: "Mayorista", units: 24, price: 302400 },
] as const;

export type CollectionSpec = {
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
  /// Unidades de cada postal al publicar (por defecto 0: no se vende hasta poner inventario).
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

async function collectionBySlug(brandId: string, slug: string, name: string, description: string) {
  return (
    (await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug } } })) ??
    (await createBrandCollection(brandId, { name, description }))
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
  const kits = await collectionBySlug(brandId, "kits-de-6", "Kits de 6", "La colección completa en un solo kit: seis postales del mismo estilo por $30.000.");
  const packs = await collectionBySlug(brandId, "mayoristas", "Mayoristas", "Packs al por mayor para hoteles, hostales y tiendas. Precios sin IVA.");

  let created = 0;
  const make = async (externalId: string, collectionIds: string[], data: ManualProductInput) => {
    if (await prisma.product.findFirst({ where: { brandId, externalId }, select: { id: true } })) return;
    await createManualProduct(brandId, { ...data, externalId, status: "DRAFT", collectionIds });
    created++;
  };
  const placeKey = spec.kind === "destino" ? "Destino" : "Tema";
  const place = spec.group ?? spec.name;

  await make(`lpv-${spec.prefix}-kit`, [collection.id, kits.id], {
    name: `Kit de 6 postales · ${spec.name}`,
    slug: slugify(`kit de 6 postales ${spec.name}`),
    description: `<p>Los seis diseños de ${spec.name} en un solo kit, en el estilo que escojas. Postales verticales de 10 × 15 cm, para guardar, enmarcar o regalar.</p>`,
    price: KIT_PRICE,
    hasVariants: true,
    optionNames: ["Estilo"],
    variants: STYLES.map((s) => ({ option1Value: s.name, option2Value: null, option3Value: null, price: null, sku: `${spec.prefix}-KIT-${s.letter}`, stock: spec.initialStock ?? 0 })),
    attributes: { Tipo: "Kit", Colección: spec.name },
  });

  // El orden en la colección es el de creación: arriba el kit, luego las
  // postales por estilo (óleo 1 a 6, serigrafía 1 a 6, minimal 1 a 6).
  for (const style of STYLES) {
    for (const [i, design] of spec.designs.entries()) {
      const code = `${style.letter}${i + 1}`;
      await make(`lpv-${spec.prefix}-${code}`, [collection.id, all.id], {
        name: `${design} · ${style.name}`,
        slug: slugify(`${design} ${style.name} ${spec.prefix}`),
        description: `<p>Postal ilustrada de ${design}, en estilo ${style.name}. Vertical, de 10 × 15 cm, para guardar, enmarcar o regalar.</p>`,
        price: POSTAL_PRICE,
        stock: spec.initialStock ?? 0,
        sku: `${spec.prefix}-${code}`,
        attributes: { Estilo: style.name, [placeKey]: place, Colección: spec.name },
      });
    }
  }

  await make(`lpv-${spec.prefix}-pack`, [packs.id], {
    name: `Pack mayorista · ${spec.name}`,
    slug: slugify(`pack mayorista ${spec.name}`),
    description: `<p>Para hoteles boutique, hostales y tiendas de souvenirs. Los 6 diseños de ${spec.name} en cantidades iguales, en el estilo que escojas. Compra uno o varios packs, y de varias colecciones a la vez. Precios sin IVA.</p>`,
    price: PACKS[0].price,
    hasVariants: true,
    optionNames: ["Pack", "Estilo"],
    variants: PACKS.flatMap((pack) =>
      STYLES.map((s) => ({
        option1Value: `${pack.label} · ${pack.units * 6} postales (${pack.units} de cada diseño)`,
        option2Value: s.name,
        option3Value: null,
        price: pack.price,
        sku: `${spec.prefix}-MAY-${s.letter}-${pack.label.toUpperCase()}`,
        stock: spec.initialStock ?? 0,
      })),
    ),
    attributes: { Tipo: "Mayoristas", Colección: spec.name },
  });

  await defineCollectionBundles(brandId, spec);
  await addCollectionToMenu(brandId, spec);
  return { products: created };
}

/// Kit = 1 de cada postal del estilo; pack = 6, 12 o 24 de cada una.
export async function defineCollectionBundles(brandId: string, spec: CollectionSpec) {
  const products = await prisma.product.findMany({
    where: { brandId, externalId: { startsWith: `lpv-${spec.prefix}-` } },
    select: { id: true, externalId: true, variants: { select: { id: true, option1Value: true, option2Value: true } } },
  });
  const postal = (letter: string, n: number) => products.find((p) => p.externalId === `lpv-${spec.prefix}-${letter}${n}`)?.id;
  const letterOf = (styleName: string | null) => STYLES.find((s) => s.name === styleName)?.letter;
  const rows: { bundleProductId: string; bundleVariantId: string; componentProductId: string; quantity: number }[] = [];
  const add = (bundleProductId: string, bundleVariantId: string, letter: string, quantity: number) => {
    for (let n = 1; n <= 6; n++) {
      const componentProductId = postal(letter, n);
      if (componentProductId) rows.push({ bundleProductId, bundleVariantId, componentProductId, quantity });
    }
  };
  const kit = products.find((p) => p.externalId === `lpv-${spec.prefix}-kit`);
  for (const v of kit?.variants ?? []) {
    const letter = letterOf(v.option1Value);
    if (kit && letter) add(kit.id, v.id, letter, 1);
  }
  const pack = products.find((p) => p.externalId === `lpv-${spec.prefix}-pack`);
  for (const v of pack?.variants ?? []) {
    const letter = letterOf(v.option2Value);
    const units = PACKS.find((x) => (v.option1Value ?? "").startsWith(x.label))?.units;
    if (pack && letter && units) add(pack.id, v.id, letter, units);
  }
  if (rows.length > 0) await prisma.productBundleItem.createMany({ data: rows.map((r) => ({ ...r, componentVariantId: null })), skipDuplicates: true });
  await syncBundleStock(prisma);
}

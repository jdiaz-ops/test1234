import { isDeepStrictEqual } from "node:util";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { deepMergeThemeConfig, parseThemeConfig } from "@/lib/brand-theme";
import { REST_OF_COUNTRY } from "@/lib/colombia-regions";
import { DEFAULT_SECTION_CONFIG } from "@/lib/storefront-sections";
import { createManualProduct, type ManualProductInput } from "@/server/services/brand-store-product-service";
import { createBrandCollection } from "@/server/services/brand-collection-service";
import { createShippingZone } from "@/server/services/shipping-zone-service";
import { createStorePage, createStorefrontMenuItem } from "@/server/services/store-page-service";
import { syncBundleStock } from "@/server/services/bundle-service";

/// La tienda de La Palmera Viajera (postales ilustradas del Caribe
/// colombiano), armada con lo que contó Juan el 2026-12-18. Se aplica una
/// vez a la marca ya creada (Admin → Marcas) y se puede repetir sin duplicar
/// nada: lo que ya existe no se toca.
///
/// Los productos nacen en BORRADOR y sin inventario: no se publican hasta
/// que tengan fotos y cantidades (la marca los activa desde Productos).
/// No lleva logo ni fotos (se suben desde el panel).

export const LA_PALMERA_VIAJERA_SLUG = "lapalmeraviajera";

const COLLECTION = { name: "Santa Marta Clásica", slug: "santa-marta-clasica" };

/// Los 6 diseños de la Colección 1, en orden (el número es el del código).
const DESIGNS = [
  "El Morro",
  "Catedral Basílica de Santa Marta",
  "Centro Histórico de Santa Marta",
  "Quinta de San Pedro Alejandrino",
  "Bahía de Taganga",
  "Playa Blanca",
];

/// Cada diseño existe en 3 estilos; la letra va en el código (A1 = óleo del diseño 1).
const STYLES = [
  { letter: "A", name: "Óleo" },
  { letter: "B", name: "Serigrafía" },
  { letter: "C", name: "Minimal de línea" },
] as const;

/// Packs al por mayor: 6 diseños en cantidades iguales, precios sin IVA.
const PACKS = [
  { name: "Starter · 36 postales (6 de cada diseño)", price: 90000 },
  { name: "Tienda · 72 postales (12 de cada diseño)", price: 165600 },
  { name: "Mayorista · 144 postales (24 de cada diseño)", price: 302400 },
] as const;

const POSTAL_PRICE = 6000;
const KIT_PRICE = 30000;
const SHIPPING_PRICE = 15000;
const FREE_SHIPPING_FROM = 120000;

const p = (text: string) => `<p>${text}</p>`;

function postalDescription(design: string, style: string, code: string) {
  return [
    p(`Postal ilustrada de ${design}, en estilo ${style}. Vertical, de 10 × 15 cm, para guardar, enmarcar o regalar.`),
    p(`Código ${code}. Hecha en Santa Marta, con una palmera rosada escondida en la ilustración: encuéntrala.`),
  ].join("");
}

const WHOLESALE_PAGE = [
  p("¿Tienes un hotel boutique, un hostal o una tienda de souvenirs? Llévate el Caribe colombiano en postales ilustradas para tus huéspedes y clientes."),
  "<h3>Packs al por mayor</h3>",
  "<ul>",
  `<li><strong>Starter:</strong> 36 postales (6 de cada diseño) a $2.500 c/u. Total $90.000.</li>`,
  `<li><strong>Tienda:</strong> 72 postales (12 de cada diseño) a $2.300 c/u. Total $165.600.</li>`,
  `<li><strong>Mayorista:</strong> 144 postales (24 de cada diseño) a $2.100 c/u. Total $302.400.</li>`,
  "</ul>",
  p("Cada pack trae los 6 diseños de la colección en cantidades iguales. Tú escoges el estilo: Óleo, Serigrafía o Minimal de línea. Precios sin IVA."),
  p("Para tu pedido, escógelo en la tienda o escríbenos a @la_palmera_viajera en Instagram."),
].join("");


/// Cuántas unidades de CADA postal lleva cada pack (6 diseños en cantidades
/// iguales): Starter 6, Tienda 12, Mayorista 24.
const PACK_UNITS: Record<string, number> = { Starter: 6, Tienda: 12, Mayorista: 24 };

/// De qué se arma cada kit y cada pack (ver bundle-service.ts): el kit del
/// estilo X = 1 de cada una de las 6 postales de ese estilo; el pack =
/// 6, 12 o 24 de cada una. Su inventario sale del de las postales. Se puede
/// repetir sin duplicar nada.
export async function defineLaPalmeraBundles(brandId: string): Promise<number> {
  const products = await prisma.product.findMany({
    where: { brandId, externalId: { startsWith: "lpv-" } },
    select: { id: true, externalId: true, variants: { select: { id: true, option1Value: true, option2Value: true } } },
  });
  const postalId = (letter: string, n: number) => products.find((x) => x.externalId === `lpv-${letter}${n}`)?.id;
  const rows: Prisma.ProductBundleItemCreateManyInput[] = [];
  const add = (bundleProductId: string, bundleVariantId: string, letter: string, units: number) => {
    for (let n = 1; n <= DESIGNS.length; n++) {
      const componentProductId = postalId(letter, n);
      if (componentProductId) rows.push({ bundleProductId, bundleVariantId, componentProductId, componentVariantId: null, quantity: units });
    }
  };
  const letterOf = (styleName: string | null) => STYLES.find((st) => st.name === styleName)?.letter;

  const kit = products.find((x) => x.externalId === "lpv-kit-6");
  for (const v of kit?.variants ?? []) {
    const letter = letterOf(v.option1Value);
    if (kit && letter) add(kit.id, v.id, letter, 1);
  }
  const pack = products.find((x) => x.externalId === "lpv-pack-mayorista");
  for (const v of pack?.variants ?? []) {
    const letter = letterOf(v.option2Value);
    const units = PACK_UNITS[(v.option1Value ?? "").split(" ")[0]];
    if (pack && letter && units) add(pack.id, v.id, letter, units);
  }
  if (rows.length > 0) await prisma.productBundleItem.createMany({ data: rows, skipDuplicates: true });
  await syncBundleStock(prisma);
  return rows.length;
}

type Step = string;

export async function applyLaPalmeraViajeraPreset(brandId: string): Promise<Step[]> {
  const brand = await prisma.brandProfile.findUniqueOrThrow({
    where: { id: brandId },
    select: { storefrontSlug: true, description: true, city: true, instagramHandle: true },
  });
  if (brand.storefrontSlug !== LA_PALMERA_VIAJERA_SLUG) {
    throw new Error("Esta plantilla es solo para la tienda lapalmeraviajera.");
  }
  const done: Step[] = [];

  // Datos de la marca: solo lo que esté vacío.
  await prisma.brandProfile.update({
    where: { id: brandId },
    data: {
      ...(brand.description ? {} : { description: "Postales ilustradas del Caribe colombiano, con estética de afiche turístico vintage. Hechas en Santa Marta." }),
      ...(brand.city ? {} : { city: "Santa Marta" }),
      ...(brand.instagramHandle ? {} : { instagramHandle: "la_palmera_viajera" }),
    },
  });

  // Diseño: crema, rosa y olivo; títulos en serif.
  const current = await prisma.brandTheme.findUnique({ where: { brandId } });
  const base = parseThemeConfig(current?.publishedConfig ?? current?.draftConfig ?? {});
  const theme = parseThemeConfig(
    deepMergeThemeConfig(base as unknown as Record<string, unknown>, {
      colors: { fondo: "#F6EEDC", texto: "#545C24", principal: "#B8647C", secundario: "#E8608A", acento: "#E98B6B", botones: "#B8647C" },
      typography: { headingFont: "Playfair Display", bodyFont: "Nunito Sans" },
      announcementBar: {
        enabled: true,
        messages: [
          { text: "Envío gratis desde $120.000", link: "" },
          { text: "Postales ilustradas del Caribe colombiano", link: "" },
        ],
        bgColor: "#545C24",
        textColor: "#F6EEDC",
      },
      productListing: { imageRatio: "portrait" },
    }),
  );
  const config = theme as unknown as Prisma.InputJsonValue;
  await prisma.brandTheme.upsert({
    where: { brandId },
    create: { brandId, draftConfig: config, publishedConfig: config, publishedAt: new Date() },
    update: { draftConfig: config, publishedConfig: config, publishedAt: new Date() },
  });
  done.push("Diseño: colores crema, rosa y olivo; títulos en serif");

  // Envío: $15.000 a todo el país, gratis desde $120.000.
  if ((await prisma.shippingZone.count({ where: { brandId } })) === 0) {
    await createShippingZone(brandId, {
      name: "Colombia",
      regions: [REST_OF_COUNTRY],
      rates: [
        { name: "Envío nacional", price: SHIPPING_PRICE, condition: "NONE", conditionValue: null, conditionMaxValue: null },
        { name: "Envío gratis", price: 0, condition: "MIN_ORDER_AMOUNT", conditionValue: FREE_SHIPPING_FROM, conditionMaxValue: null },
      ],
    });
    done.push("Envío: $15.000 a todo el país, gratis desde $120.000");
  }

  // Colecciones.
  let collection = await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug: COLLECTION.slug } } });
  if (!collection) {
    collection = await createBrandCollection(brandId, {
      name: COLLECTION.name,
      description: "Seis lugares de Santa Marta, cada uno en tres estilos: Óleo, Serigrafía y Minimal de línea.",
    });
    done.push(`Colección «${COLLECTION.name}»`);
  }

  // Productos (en borrador y sin inventario hasta tener fotos y cantidades).
  const exists = async (externalId: string) => Boolean(await prisma.product.findFirst({ where: { brandId, externalId }, select: { id: true } }));
  let created = 0;
  const make = async (externalId: string, data: ManualProductInput) => {
    if (await exists(externalId)) return;
    await createManualProduct(brandId, { ...data, externalId, status: "DRAFT", collectionIds: [collection!.id] });
    created++;
  };

  for (const [i, design] of DESIGNS.entries()) {
    for (const style of STYLES) {
      const code = `${style.letter}${i + 1}`;
      await make(`lpv-${code}`, {
        name: `${design} · ${style.name}`,
        slug: `${design} ${style.name}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
        description: postalDescription(design, style.name, code),
        price: POSTAL_PRICE,
        stock: 0,
        sku: code,
        attributes: { Estilo: style.name, Destino: design },
      });
    }
  }

  await make("lpv-kit-6", {
    name: "Kit de 6 postales · Santa Marta Clásica",
    slug: "kit-de-6-postales-santa-marta-clasica",
    description: [
      p("Los seis diseños de la colección Santa Marta Clásica en un solo kit, en el estilo que escojas. Postales verticales de 10 × 15 cm."),
      p("Para guardar, enmarcar o regalar."),
    ].join(""),
    price: KIT_PRICE,
    hasVariants: true,
    optionNames: ["Estilo"],
    variants: STYLES.map((s) => ({ option1Value: s.name, option2Value: null, option3Value: null, price: null, sku: `KIT-${s.letter}`, stock: 0 })),
    attributes: { Tipo: "Kit" },
  });

  await make("lpv-pack-mayorista", {
    name: "Pack mayorista · 6 diseños",
    slug: "pack-mayorista",
    description: [
      p("Para hoteles boutique, hostales y tiendas de souvenirs. Los 6 diseños de la colección en cantidades iguales, en el estilo que escojas."),
      p("Precios sin IVA."),
    ].join(""),
    price: PACKS[0].price,
    hasVariants: true,
    optionNames: ["Pack", "Estilo"],
    variants: PACKS.flatMap((pack) =>
      STYLES.map((s) => ({ option1Value: pack.name, option2Value: s.name, option3Value: null, price: pack.price, sku: `MAY-${s.letter}-${pack.price}`, stock: 0 })),
    ),
    attributes: { Tipo: "Mayoristas" },
  });
  if (created > 0) done.push(`${created} productos en borrador (sin fotos ni inventario todavía)`);
  if ((await defineLaPalmeraBundles(brandId)) > 0) done.push("Packs y kit con el inventario de sus postales");

  // Página y menú.
  let wholesale = await prisma.storePage.findFirst({ where: { brandId, slug: "mayoristas" } });
  if (!wholesale) {
    wholesale = await createStorePage(brandId, { title: "Mayoristas", body: WHOLESALE_PAGE });
    done.push("Página «Mayoristas»");
  }
  if ((await prisma.storefrontMenuItem.count({ where: { brandId } })) === 0) {
    await createStorefrontMenuItem(brandId, { label: "Postales", url: `/coleccion/${COLLECTION.slug}` });
    await createStorefrontMenuItem(brandId, { label: "Mayoristas", url: `/pagina/${wholesale.slug}` });
    done.push("Menú: Postales y Mayoristas");
  }

  // Página de inicio.
  // Solo si la página de inicio está vacía o son las secciones en blanco que
  // deja copiar otra tienda: nunca pisa lo que la marca ya editó.
  const existingSections = await prisma.storefrontSection.findMany({ where: { brandId } });
  const untouched = existingSections.every(
    (sec) => isDeepStrictEqual(sec.config, DEFAULT_SECTION_CONFIG[sec.type as keyof typeof DEFAULT_SECTION_CONFIG]),
  );
  if (untouched) {
    await prisma.storefrontSection.deleteMany({ where: { brandId } });
    await prisma.storefrontSection.createMany({
      data: [
        { type: "TEXT", config: { heading: "Postales del Caribe colombiano", body: "Ilustraciones de afiche turístico vintage, para guardar, enmarcar o regalar. Verticales, de 10 × 15 cm." } },
        { type: "FEATURED_COLLECTION", config: { collectionId: collection.id, title: COLLECTION.name } },
        { type: "TEXT", config: { heading: "¿Tienes un hotel o una tienda?", body: "Mira nuestros packs al por mayor en la sección Mayoristas." } },
      ].map((s, position) => ({ brandId, position, enabled: true, type: s.type as "TEXT" | "FEATURED_COLLECTION", config: s.config })),
    });
    done.push("Página de inicio: bienvenida, colección y mayoristas");
  }

  return done;
}

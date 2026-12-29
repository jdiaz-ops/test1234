import { isRetiredProduct } from "@/server/services/store-presets/lapalmeraviajera-retirar";
import { COLECCION_NOMBRES_CORTOS } from "@/lib/palmera-colecciones";
import { prisma } from "@/lib/prisma";
import { createShippingZone } from "@/server/services/shipping-zone-service";
import { serieYSurtido, slugSerieYSurtido } from "@/lib/palmera-vocabulario";
import { saveRedirects } from "@/server/services/storefront-redirect-service";
import { parseThemeConfig } from "@/lib/brand-theme";
import { afinidadDe, parseLpv } from "@/lib/palmera-afinidad";
import type { Prisma } from "@prisma/client";
import { organizeTemasMenu } from "@/server/services/menu-destinos";
import { addCollectionToMenu, KIT_COMPARE_PRICE, LISTINGS, MENU_ROOTS, packOptionLabel, packDescription, kitDescription } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { createBrandCollection } from "@/server/services/brand-collection-service";
import { syncBundleStock } from "@/server/services/bundle-service";
import { createStorefrontMenuItem } from "@/server/services/store-page-service";

/// Ajustes a la tienda ya publicada (2026-12-18), tras revisarla en el
/// celular y definir el catálogo por destinos y temas:
/// - se quita la frase «Código… palmera rosada escondida» de las descripciones;
/// - ya no se muestra «N disponibles» en la ficha;
/// - los códigos de la Colección 1 llevan el prefijo SMC (A1 → SMC-A1);
/// - el kit de 6 y los packs van en sus propias colecciones, y el pack
///   lleva el nombre de su colección (habrá uno por colección);
/// - el menú: Destinos (con Santa Marta), Temas, Todas las postales, Kits de
///   6 y Mayoristas. El menú esconde solo lo que no tiene productos a la
///   venta, así que Temas aparece cuando salga la primera colección temática.

const OLD_WHOLESALE_TAIL = "Para tu pedido, escógelo en la tienda o escríbenos a @la_palmera_viajera en Instagram.";

export async function applyPalmeraAjustes(brandId: string) {
  const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-" } }, select: { id: true, externalId: true, sku: true, description: true, name: true } });

  for (const p of products) {
    const description = (p.description ?? "").replace(/<p>Código [^<]*<\/p>/g, "");
    const code = p.externalId.replace("lpv-", "");
    const sku = /^[A-E][1-6]$/.test(code) && p.sku === code ? `SMC-${code}` : p.sku;
    const name = p.externalId === "lpv-pack-mayorista" && p.name === "Pack mayorista · 6 diseños" ? "Pack mayorista · Santa Marta Clásica" : p.name;
    if (description !== (p.description ?? "") || sku !== p.sku || name !== p.name) {
      await prisma.product.update({ where: { id: p.id }, data: { description: description || null, sku, name } });
    }
  }

  // «N disponibles» fuera de la ficha del producto.
  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (theme) {
    for (const key of ["draftConfig", "publishedConfig"] as const) {
      if (!theme[key]) continue;
      const parsed = parseThemeConfig(theme[key]);
      const config = { ...parsed, productDetail: { ...parsed.productDetail, showStock: false } } as unknown as Prisma.InputJsonValue;
      await prisma.brandTheme.update({ where: { brandId }, data: { [key]: config } });
    }
  }

  // Colecciones de kits, packs y todas las postales.
  const ensure = async (slug: string, name: string, description: string) =>
    (await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug } } })) ?? (await createBrandCollection(brandId, { name, description }));
  const all = await ensure("todas-las-postales", "Todas las postales", "Todas las postales de La Palmera Viajera, en sus tres estilos.");
  const kits = await ensure("kits-de-6", "Kits de 6", "La colección completa en un solo kit: seis postales del mismo estilo por $30.000.");
  const packs = await ensure("mayoristas", "Mayoristas", "Packs al por mayor para hoteles, hostales y tiendas.");
  const place = async (collectionId: string, productIds: string[]) => {
    if (productIds.length === 0) return;
    await prisma.productBrandCollection.createMany({ data: productIds.map((productId, position) => ({ productId, collectionId, position })), skipDuplicates: true });
  };
  await place(all.id, products.filter((p) => /^lpv-[A-E][1-6]$/.test(p.externalId)).map((p) => p.id));
  await place(kits.id, products.filter((p) => p.externalId === "lpv-kit-6").map((p) => p.id));
  await place(packs.id, products.filter((p) => p.externalId === "lpv-pack-mayorista").map((p) => p.id));

  // La página Mayoristas manda a los packs.
  const page = await prisma.storePage.findFirst({ where: { brandId, slug: "mayoristas" } });
  if (page && page.body.includes(OLD_WHOLESALE_TAIL)) {
    await prisma.storePage.update({
      where: { id: page.id },
      data: {
        body: page.body.replace(
          `<p>${OLD_WHOLESALE_TAIL}</p>`,
          '<p>Puedes comprar uno o varios packs, y de varias colecciones a la vez (por ejemplo 1 de la Colección 1 y 2 de la Colección 2). <a href="/coleccion/mayoristas">Ver los packs y comprar</a>. ¿Necesitas más? Escríbenos a @la_palmera_viajera en Instagram.</p>',
        ),
      },
    });
  }

  // El menú: solo si sigue como lo dejó la plantilla (Postales y Mayoristas).
  const menu = await prisma.storefrontMenuItem.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  if (menu.length === 2 && menu[0].label === "Postales" && menu[1].label === "Mayoristas") {
    await prisma.storefrontMenuItem.deleteMany({ where: { brandId } });
    await addCollectionToMenu(brandId, { prefix: "SMC", name: "Santa Marta Clásica", slug: "santa-marta-clasica", kind: "destino", group: "Santa Marta", description: "", designs: [] as unknown as string[] });
    // Temas: primero «Ver todas las postales», luego las series de 6, luego «Destinos» y los demás temas.
    await organizeTemasMenu(brandId);
    await createStorefrontMenuItem(brandId, { label: "Mayoristas", url: "/coleccion/mayoristas" });
  }
}

/// El orden de la Colección 1 en la tienda (pedido del 2026-12-18): arriba el
/// kit, luego las postales por estilo (óleo 1 a 6, serigrafía 1 a 6, minimal
/// 1 a 6), y los packs mayoristas solo en Mayoristas, nunca en la parte para
/// el público.
export async function applyPalmeraOrden(brandId: string) {
  // La colección de packs nació con el nombre «Packs mayoristas» (link
  // packs-mayoristas); el link tiene que ser «mayoristas», que es el que usan
  // la página Mayoristas y el filtro que esconde los packs del público.
  const old = await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug: "packs-mayoristas" } } });
  if (old && !(await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug: "mayoristas" } } }))) {
    await prisma.brandCollection.update({ where: { id: old.id }, data: { name: "Mayoristas", slug: "mayoristas" } });
  }
  const bySlug = async (slug: string) => prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug } }, select: { id: true } });
  const [clasica, todas] = await Promise.all([bySlug("santa-marta-clasica"), bySlug("todas-las-postales")]);
  const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-" } }, select: { id: true, externalId: true } });
  const idOf = (externalId: string) => products.find((p) => p.externalId === externalId)?.id;

  const pack = idOf("lpv-pack-mayorista");
  if (clasica && pack) await prisma.productBrandCollection.deleteMany({ where: { collectionId: clasica.id, productId: pack } });

  const postales = ["A", "B", "C"].flatMap((style) => [1, 2, 3, 4, 5, 6].map((n) => idOf(`lpv-${style}${n}`))).filter((id): id is string => Boolean(id));
  const kit = idOf("lpv-kit-6");
  const setPositions = async (collectionId: string, ordered: string[]) => {
    for (const [position, productId] of ordered.entries()) {
      await prisma.productBrandCollection.updateMany({ where: { collectionId, productId }, data: { position } });
    }
  };
  if (clasica) {
    await setPositions(clasica.id, [...(kit ? [kit] : []), ...postales]);
    await prisma.brandCollection.update({ where: { id: clasica.id }, data: { sortOrder: "MANUAL" } });
  }
  if (todas) {
    await setPositions(todas.id, postales);
    await prisma.brandCollection.update({ where: { id: todas.id }, data: { sortOrder: "MANUAL" } });
  }
}

/// 2026-12-18: 100 unidades por cada postal individual (se imprime bajo
/// demanda) y fuera la frase «Precios sin IVA» (por ahora no se cobra IVA).
/// El kit y los packs no tienen inventario propio: salen de las postales.
export async function applyPalmeraInventarioYTextos(brandId: string) {
  const postales = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-" } }, select: { id: true, externalId: true, description: true } });
  const strip = (html: string | null) => (html ?? "").replace(/\s*Precios sin IVA\.?/g, "").replace(/<p>\s*<\/p>/g, "");
  for (const p of postales) {
    const isPostal = /^lpv-([A-Z]{2,4}-)?[A-E][1-6]$/.test(p.externalId ?? "");
    const description = strip(p.description);
    if (isPostal) {
      await prisma.product.update({ where: { id: p.id }, data: { stock: 100, ...(description !== p.description ? { description } : {}) } });
      await prisma.productVariant.updateMany({ where: { productId: p.id }, data: { stock: 100 } });
    } else if (description !== p.description) {
      await prisma.product.update({ where: { id: p.id }, data: { description } });
    }
  }
  const cols = await prisma.brandCollection.findMany({ where: { brandId, description: { contains: "sin IVA" } }, select: { id: true, description: true } });
  for (const c of cols) await prisma.brandCollection.update({ where: { id: c.id }, data: { description: strip(c.description) } });
  const pages = await prisma.storePage.findMany({ where: { brandId, body: { contains: "sin IVA" } }, select: { id: true, body: true } });
  for (const pg of pages) await prisma.storePage.update({ where: { id: pg.id }, data: { body: strip(pg.body) } });
  await syncBundleStock(prisma);
}

/// 2026-12-18: las opciones del pack dicen cuántas unidades de cada
/// referencia trae («Starter · 36 postales (6 unidades de cada una de las 6
/// referencias)»). Cambia solo el texto de la opción; el inventario y los
/// pedidos siguen atados a la misma variante.
export async function applyPalmeraNombresDePack(brandId: string) {
  for (const tier of LISTINGS.filter((l) => l.code !== "KIT")) {
    await prisma.productVariant.updateMany({
      where: { sku: { endsWith: `-${tier.code}` }, product: { brandId, externalId: { startsWith: "lpv-" }, hasVariants: true } },
      data: { option1Value: packOptionLabel(tier) },
    });
  }
}

/// 2026-12-18: descripciones nuevas de los kits y los packs (más precisas y
/// con ganas de comprar), y el bloque «Qué incluye» de los packs.
export async function applyPalmeraDescripciones(brandId: string, collections: { prefix: string; name: string; designs?: string[] }[]) {
  const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-" } }, select: { id: true, externalId: true } });
  for (const p of products) {
    const m = /^lpv-([A-Z]{2,4})-([A-E])-(KIT|PACK)$/.exec(p.externalId ?? "");
    if (!m) continue;
    const spec = collections.find((c) => c.prefix === m[1]);
    if (!spec) continue;
    if (m[3] === "KIT") await prisma.product.update({ where: { id: p.id }, data: { description: kitDescription(spec, m[2]), largeDescription: true } });
    else
      await prisma.product.update({
        where: { id: p.id },
        data: { description: packDescription(spec, m[2]), largeDescription: true },
      });
  }
}

/// 2026-12-18: se quita el cuadro «Qué incluye cada pack» de los packs (la
/// descripción y las fotos ya lo dicen, y el envío gratis va bajo el botón).
export async function applyPalmeraSinCuadroQueIncluye(brandId: string) {
  await prisma.product.updateMany({
    where: { brandId, externalId: { startsWith: "lpv-" }, includesTitle: "Qué incluye cada pack" },
    data: { includesTitle: null, includesItems: [] },
  });
}

/// 2026-12-18 (SEO): la palabra «Postal» en el título de cada postal y de los
/// packs («Postal El Morro · Óleo», «Pack mayorista de postales · …»). El link
/// de cada producto no cambia.
export async function applyPalmeraTitulosConPostal(brandId: string) {
  const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-" } }, select: { id: true, externalId: true, name: true } });
  for (const p of products) {
    const id = p.externalId ?? "";
    let name = p.name;
    if (/^lpv-([A-Z]{2,4}-)?[A-E][1-6]$/.test(id) && !/^postal\b/i.test(name)) name = `Postal ${name}`;
    else if (/^lpv-[A-Z]{2,4}-[A-E]-PACK$/.test(id) && name.startsWith("Pack mayorista · ")) name = name.replace("Pack mayorista · ", "Pack mayorista de postales · ");
    if (name !== p.name) await prisma.product.update({ where: { id: p.id }, data: { name } });
  }
}

/// 2026-12-18: el kit de 6 muestra $30.000 con los $36.000 tachados (lo que
/// costarían las 6 postales sueltas).
export async function applyPalmeraPrecioTachadoKits(brandId: string) {
  await prisma.product.updateMany({
    where: { brandId, externalId: { startsWith: "lpv-", endsWith: "-KIT" } },
    data: { compareAtPrice: KIT_COMPARE_PRICE },
  });
}

/// 2026-12-19: las fotos de las tarjetas se ven completas (las postales son
/// 2:3 y llevan la etiqueta abajo: en el marco 4:5 recortado se cortaría).
export async function applyPalmeraFotoCompleta(brandId: string) {
  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (!theme) return;
  for (const key of ["draftConfig", "publishedConfig"] as const) {
    if (!theme[key]) continue;
    const parsed = parseThemeConfig(theme[key]);
    const config = { ...parsed, productListing: { ...parsed.productListing, imageFit: "contain" } } as unknown as Prisma.InputJsonValue;
    await prisma.brandTheme.update({ where: { brandId }, data: { [key]: config } });
  }
}

/// 2026-12-19: WhatsApp de la tienda (+57 313 405 8607): botón flotante y un
/// mensaje en la barra de arriba, que se desliza con los otros.
export const PALMERA_WHATSAPP = "573134058607";
export async function applyPalmeraWhatsapp(brandId: string) {
  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (!theme) return;
  const link = `https://wa.me/${PALMERA_WHATSAPP}`;
  for (const key of ["draftConfig", "publishedConfig"] as const) {
    if (!theme[key]) continue;
    const parsed = parseThemeConfig(theme[key]);
    const messages = parsed.announcementBar.messages;
    const withWhatsapp = messages.some((m) => m.link?.includes("wa.me"))
      ? messages
      : [...messages, { text: "Escríbenos por WhatsApp: +57 313 405 8607", link }].slice(0, 4);
    const config = {
      ...parsed,
      whatsapp: { enabled: true, number: PALMERA_WHATSAPP, message: "Hola, quiero información sobre las postales de La Palmera Viajera." },
      announcementBar: { ...parsed.announcementBar, enabled: true, messages: withWhatsapp },
    } as unknown as Prisma.InputJsonValue;
    await prisma.brandTheme.update({ where: { brandId }, data: { [key]: config } });
  }
}

/// 2026-12-21: portadas de las 4 colecciones que no tenían: se toma la foto
/// principal de un producto de cada una (ya está en Marcolini). Devuelve
/// cuántas faltan por falta de foto, para reintentar en otra corrida.
const PORTADAS: { slug: string[]; from: string[] }[] = [
  { slug: ["virgenes-de-colombia"], from: ["lpv-VIR-A-KIT", "lpv-VIR-A1"] },
  { slug: ["todas-las-postales"], from: ["lpv-FLO-A-KIT", "lpv-SMC-A-KIT", "lpv-A1"] },
  { slug: ["series-de-6", "kits-de-6"], from: ["lpv-SMC-A-KIT", "lpv-CTG-A-KIT"] },
  { slug: ["mayoristas"], from: ["lpv-SMC-A-PACK", "lpv-VIR-A-PACK"] },
];
export async function applyPalmeraPortadasFaltantes(brandId: string) {
  let missing = 0;
  for (const { slug, from } of PORTADAS) {
    const collection = await prisma.brandCollection.findFirst({ where: { brandId, slug: { in: slug } }, select: { id: true, imageUrl: true } });
    if (!collection || collection.imageUrl) continue;
    let url: string | null = null;
    for (const externalId of from) {
      const product = await prisma.product.findFirst({ where: { brandId, externalId, status: "ACTIVE" }, select: { imageUrl: true } });
      if (product?.imageUrl && product.imageUrl.includes(".r2.dev/")) {
        url = product.imageUrl;
        break;
      }
    }
    if (url) await prisma.brandCollection.update({ where: { id: collection.id }, data: { imageUrl: url } });
    else missing++;
  }
  return missing;
}

/// 2026-12-21: la barra de abajo en el celular lleva el botón «Ver categorías»
/// (al índice de colecciones) entre Inicio y Carrito.
export async function applyPalmeraBarraMovil(brandId: string) {
  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (!theme) return;
  for (const key of ["draftConfig", "publishedConfig"] as const) {
    if (!theme[key]) continue;
    const parsed = parseThemeConfig(theme[key]);
    const items = parsed.mobileNav.items.map((item, i) => (i === 1 ? { ...item, enabled: true, label: "Ver categorías", url: "/coleccion" } : item));
    const config = { ...parsed, mobileNav: { ...parsed.mobileNav, enabled: true, items } } as unknown as Prisma.InputJsonValue;
    await prisma.brandTheme.update({ where: { brandId }, data: { [key]: config } });
  }
}

/// 2026-12-19: rediseño de la portada (mockup «Portada La Palmera Viajera»,
/// inspirado en Astral Ancestral). Las imágenes llegaron por GitHub (rama
/// fotos-vir-canva, carpeta imagenes-home/) y se copian a Marcolini en WebP.
const HOME_RAW = "https://raw.githubusercontent.com/jdiaz-ops/test1234/fotos-vir-canva/imagenes-home";
export const PALMERA_PRIMERA_COMPRA = "PRIMERA10";

export async function applyPalmeraPortada(brandId: string) {
  // Idempotente: si la portada nueva ya está armada no se vuelve a tocar (las
  // fotos ya copiadas a Marcolini no deben volver a enlazarse a GitHub).
  const existing = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" }, select: { config: true } });
  if (existing.some((sec) => (sec.config as { name?: string } | null)?.name === "Carrusel de portada")) return;
  const bySlug = async (slug: string) => (await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug } }, select: { id: true } }))?.id ?? null;
  const [kits, todas] = await Promise.all([bySlug("kits-de-6"), bySlug("todas-las-postales")]);

  const blank = { name: "", title: "", text: "", buttonText: "", buttonLink: "", imageUrl: "", imagePosition: "left", columns: 3, align: "center", background: "", textColor: "", items: [] as unknown[] };
  const sections: { type: "CUSTOM_BLOCK" | "FEATURED_COLLECTION"; config: Record<string, unknown> }[] = [
    {
      type: "CUSTOM_BLOCK",
      config: {
        ...blank,
        name: "Carrusel de portada",
        layout: "hero",
        background: "#F5EDDA",
        textColor: "#4D5A1F",
        items: [
          { imageUrl: `${HOME_RAW}/portada-1-virgenes.jpg`, title: "Vírgenes de Colombia", text: "Seis advocaciones, cinco estilos. Postales de 10 × 15 cm para guardar, enmarcar o regalar.", buttonText: "Ver la colección", link: "/coleccion/virgenes-de-colombia" },
          { imageUrl: `${HOME_RAW}/portada-2-santa-marta.jpg`, title: "Santa Marta Clásica", text: "Seis rincones de Santa Marta en postales ilustradas.", buttonText: "Ver la colección", link: "/coleccion/santa-marta-clasica" },
          { imageUrl: `${HOME_RAW}/portada-3-kits.jpg`, title: "Kits de 6 postales", text: "Una de cada diseño por $30.000, en vez de $36.000.", buttonText: "Ver los kits", link: "/coleccion/kits-de-6" },
        ],
      },
    },
    ...(kits ? [{ type: "FEATURED_COLLECTION" as const, config: { collectionId: kits, title: "Kits de 6 postales", subtitle: "Una postal de cada diseño, por $30.000 en vez de $36.000.", background: "#4D5A1F", textColor: "#F5EDDA", hideKits: false } }] : []),
    ...(todas ? [{ type: "FEATURED_COLLECTION" as const, config: { collectionId: todas, title: "Postales", subtitle: "$6.000 cada una. Escoge tu estilo.", background: "", textColor: "", hideKits: true } }] : []),
    {
      type: "CUSTOM_BLOCK",
      config: {
        ...blank,
        name: "Bloques de colección",
        layout: "tiles",
        items: [
          { imageUrl: `${HOME_RAW}/bloque-santa-marta-clasica.jpg`, title: "Santa Marta Clásica", text: "Colección", buttonText: "", link: "/coleccion/santa-marta-clasica" },
          { imageUrl: `${HOME_RAW}/bloque-virgenes-de-colombia.jpg`, title: "Vírgenes de Colombia", text: "Colección", buttonText: "", link: "/coleccion/virgenes-de-colombia" },
        ],
      },
    },
    {
      type: "CUSTOM_BLOCK",
      config: { ...blank, name: "Mayoristas", layout: "text", title: "¿Tienes un hotel o una tienda?", text: "Llena tu vitrina de postales con nuestros packs al por mayor.", buttonText: "Ver la colección Mayoristas", buttonLink: "/coleccion/mayoristas", background: "#EBC9CE", textColor: "#4D5A1F", align: "center" },
    },
  ];
  await prisma.storefrontSection.deleteMany({ where: { brandId } });
  await prisma.storefrontSection.createMany({ data: sections.map((s, position) => ({ brandId, position, enabled: true, type: s.type, config: s.config as Prisma.InputJsonValue })) });

  // Código de bienvenida: 10%, solo para la primera compra.
  await prisma.storeDiscount.upsert({
    where: { brandId_code: { brandId, code: PALMERA_PRIMERA_COMPRA } },
    create: { brandId, code: PALMERA_PRIMERA_COMPRA, kind: "PERCENT", percent: 10, active: true, firstPurchaseOnly: true },
    update: {},
  });

  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (!theme) return;
  for (const key of ["draftConfig", "publishedConfig"] as const) {
    if (!theme[key]) continue;
    const parsed = parseThemeConfig(theme[key]);
    const messages = [
      { text: "Envíos a todo el país", link: "" },
      { text: "Envío gratis desde $120.000", link: "" },
    ];
    const config = {
      ...parsed,
      header: { ...parsed.header, desktop: { ...parsed.header.desktop, logoPosition: "center" }, mobile: { ...parsed.header.mobile, logoPosition: "center" } },
      announcementBar: { ...parsed.announcementBar, enabled: true, messages, bgColor: "#4D5A1F", textColor: "#F5EDDA" },
      popup: {
        ...parsed.popup,
        enabled: true,
        imageUrl: `${HOME_RAW}/bienvenida.jpg`,
        emailCapture: true,
        title: "10% de descuento en tu primera compra",
        subtitle: "Déjanos tu correo y te llega el código.",
        buttonText: "Quiero mi 10%",
        discountCode: PALMERA_PRIMERA_COMPRA,
      },
    } as unknown as Prisma.InputJsonValue;
    await prisma.brandTheme.update({ where: { brandId }, data: { [key]: config } });
  }
}

/// 2026-12-19: PRIMERA10 solo sirve en la primera compra de cada correo.
export async function applyPalmeraCodigoPrimeraCompra(brandId: string) {
  await prisma.storeDiscount.updateMany({ where: { brandId, code: PALMERA_PRIMERA_COMPRA }, data: { firstPurchaseOnly: true } });
}

/// 2026-12-19 (ajustes tras ver la portada en el celular): la franja de
/// postales se llama «Postales» (sin «sueltas») y las fotos de las tarjetas
/// se ajustan solas: las postales 2:3 completas, las demás como siempre.
export async function applyPalmeraNombreEnEncabezado(brandId: string) {
  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (!theme) return;
  for (const key of ["draftConfig", "publishedConfig"] as const) {
    if (!theme[key]) continue;
    const parsed = parseThemeConfig(theme[key]);
    const config = { ...parsed, header: { ...parsed.header, showNameBesideLogo: true } } as unknown as Prisma.InputJsonValue;
    await prisma.brandTheme.update({ where: { brandId }, data: { [key]: config } });
  }
}

export async function applyPalmeraAjustesPortada(brandId: string) {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "FEATURED_COLLECTION" }, select: { id: true, config: true } });
  for (const sec of sections) {
    const config = sec.config as { title?: string };
    if (config.title === "Postales sueltas") {
      await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: { ...config, title: "Postales" } as Prisma.InputJsonValue } });
    }
  }
  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (!theme) return;
  for (const key of ["draftConfig", "publishedConfig"] as const) {
    if (!theme[key]) continue;
    const parsed = parseThemeConfig(theme[key]);
    const config = { ...parsed, productListing: { ...parsed.productListing, imageFit: "auto" } } as unknown as Prisma.InputJsonValue;
    await prisma.brandTheme.update({ where: { brandId }, data: { [key]: config } });
  }
}

/// 2026-12-19: por ahora no se muestra WhatsApp en la tienda. Se apaga el botón
/// flotante y se quita el mensaje de la barra de arriba. El número queda
/// guardado en la configuración para volver a encenderlo cuando se quiera.
export async function applyPalmeraOcultarWhatsapp(brandId: string) {
  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (!theme) return;
  for (const key of ["draftConfig", "publishedConfig"] as const) {
    if (!theme[key]) continue;
    const parsed = parseThemeConfig(theme[key]);
    const messages = parsed.announcementBar.messages.filter((m) => !m.link?.includes("wa.me") && !/whatsapp/i.test(m.text));
    const config = {
      ...parsed,
      whatsapp: { ...parsed.whatsapp, enabled: false },
      announcementBar: { ...parsed.announcementBar, messages },
    } as unknown as Prisma.InputJsonValue;
    await prisma.brandTheme.update({ where: { brandId }, data: { [key]: config } });
  }
}

/// 2026-12-19: el carrusel de portada pasa a 3 banners horizontales 16:9 con el
/// texto y el botón dentro de la imagen (imagenes-home/banner-*.jpg en la rama
/// fotos-vir-canva). Sustituye las fotos verticales portada-*.jpg.
export const PALMERA_BANNERS = [
  { file: "banner-1-virgenes.jpg", title: "Vírgenes de Colombia", link: "/coleccion/virgenes-de-colombia" },
  { file: "banner-2-santa-marta.jpg", title: "Santa Marta Clásica", link: "/coleccion/santa-marta-clasica" },
  { file: "banner-3-kits.jpg", title: "Kits de 6 postales", link: "/coleccion/kits-de-6" },
] as const;
export async function applyPalmeraBanners(brandId: string) {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" }, select: { id: true, config: true } });
  const hero = sections.find((sec) => (sec.config as { layout?: string } | null)?.layout === "hero");
  if (!hero) return;
  const config = hero.config as Record<string, unknown>;
  const items = PALMERA_BANNERS.map((b) => ({ imageUrl: `${HOME_RAW}/${b.file}`, title: b.title, text: "", buttonText: "", link: b.link }));
  await prisma.storefrontSection.update({ where: { id: hero.id }, data: { config: { ...config, items } as Prisma.InputJsonValue } });
}

/// 2026-12-19: franja de confianza justo debajo del carrusel. La tienda es
/// nueva y aún no tiene reseñas: frase de marca + envío gratis, pagos, guía de
/// rastreo y origen. Discreta (fondo crema más oscuro, sin tarjetas).
export const PALMERA_VALORES_NOMBRE = "Frase de marca";
export async function applyPalmeraValores(brandId: string) {
  const existing = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" }, select: { id: true, type: true, config: true, position: true } });
  if (existing.some((sec) => sec.type === "CUSTOM_BLOCK" && (sec.config as { name?: string } | null)?.name === PALMERA_VALORES_NOMBRE)) return;
  const heroIndex = existing.findIndex((sec) => sec.type === "CUSTOM_BLOCK" && (sec.config as { layout?: string } | null)?.layout === "hero");
  const at = heroIndex === -1 ? 0 : heroIndex + 1;
  const config = {
    name: PALMERA_VALORES_NOMBRE, layout: "values", imagePosition: "left", columns: 4, align: "center", imageUrl: "", buttonText: "", buttonLink: "",
    title: "Postales ilustradas de Colombia, hechas por creadoras",
    text: "En La Palmera Viajera convertimos rincones y devociones de Colombia en postales de 10 × 15 cm para guardar, enmarcar o regalar.",
    background: "#EFE5C8", textColor: "#4D5A1F",
    items: [
      { imageUrl: "", title: "Envío gratis", text: "En compras desde $120.000", buttonText: "", link: "", icon: "envio" },
      { imageUrl: "", title: "Pago seguro", text: "Tarjeta, PSE y Nequi", buttonText: "", link: "", icon: "pago" },
      { imageUrl: "", title: "Número de guía", text: "Sigue tu pedido hasta tu puerta", buttonText: "", link: "", icon: "guia" },
      { imageUrl: "", title: "Hecho por creadoras", text: "Ilustraciones originales, impresas con cuidado", buttonText: "", link: "", icon: "hecho" },
    ],
  };
  await prisma.$transaction([
    ...existing.filter((sec) => sec.position >= at).map((sec) => prisma.storefrontSection.update({ where: { id: sec.id }, data: { position: sec.position + 1 } })),
    prisma.storefrontSection.create({ data: { brandId, position: at, enabled: true, type: "CUSTOM_BLOCK", config: config as Prisma.InputJsonValue } }),
  ]);
}

/// 2026-12-19: texto definitivo de la frase de marca, en la voz de la Palmera
/// Viajera (primera persona). Nunca dice que dibuja ni cómo se hacen las
/// imágenes, ni menciona la palmera escondida (es un secreto). La tienda irá
/// creciendo también hacia regalos, sin encerrarse en un tema.
export async function applyPalmeraFraseDeMarca(brandId: string) {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" }, select: { id: true, config: true } });
  const sec = sections.find((x) => (x.config as { name?: string } | null)?.name === PALMERA_VALORES_NOMBRE);
  if (!sec) return;
  const config = sec.config as Record<string, unknown>;
  const punto = (icon: string, title: string, text: string) => ({ imageUrl: "", title, text, buttonText: "", link: "", icon });
  await prisma.storefrontSection.update({
    where: { id: sec.id },
    data: {
      config: {
        ...config,
        // «palmera» = la palmera del logo (sin círculo) que pinta el propio bloque.
        imageUrl: "palmera",
        title: "Lo que encontré en el camino",
        text: "Viajo, miro, encuentro. Lo que me hace sentir algo en el camino te lo traigo en postales para decorar, guardar y regalar. Me llaman la Palmera Viajera.",
        items: [
          punto("envio", "Envío gratis", "Te las llevo gratis desde $120.000"),
          punto("pago", "Pago seguro", "Paga con tarjeta, PSE o Nequi"),
          punto("guia", "Número de guía", "Te paso el número de guía para que me sigas hasta tu puerta"),
          punto("crecen", "Colecciones que crecen", "Siempre vuelvo con algo nuevo"),
        ],
      } as Prisma.InputJsonValue,
    },
  });
}

/// 2026-12-21: el cuarto punto de la frase de marca deja de decir «Colecciones
/// que crecen» y habla de la variedad (cientos de opciones, docenas de temas y estilos).
export async function applyPalmeraValorOpciones(brandId: string) {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" }, select: { id: true, config: true } });
  const sec = sections.find((x) => (x.config as { name?: string } | null)?.name === PALMERA_VALORES_NOMBRE);
  if (!sec) return;
  const config = sec.config as { items?: { icon?: string; title: string; text: string }[] };
  const items = (config.items ?? []).map((i) => (i.icon === "crecen" ? { ...i, title: "Cientos de opciones", text: "Docenas de temas y estilos. Seguro hay algo que te va a encantar" } : i));
  await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: { ...config, items } as Prisma.InputJsonValue } });
}

/// 2026-12-21: textos que ve Google y WhatsApp (sin «ilustradas», y ya no solo Caribe) y la barra de
/// abajo del celular: «Explorar» en vez de «Ver categorías».
export const PALMERA_DESCRIPCION =
  "Postales de lugares y cosas que encontré por Colombia: temas, destinos y estilos para decorar, guardar y regalar. Envío gratis desde $120.000.";
export async function applyPalmeraTextosGoogle(brandId: string) {
  await prisma.brandProfile.update({ where: { id: brandId }, data: { description: PALMERA_DESCRIPCION } });
  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (!theme) return;
  for (const key of ["draftConfig", "publishedConfig"] as const) {
    if (!theme[key]) continue;
    const parsed = parseThemeConfig(theme[key]);
    const items = parsed.mobileNav.items.map((item, i) => (i === 1 ? { ...item, label: "Explorar" } : item));
    const config = { ...parsed, mobileNav: { ...parsed.mobileNav, items } } as unknown as Prisma.InputJsonValue;
    await prisma.brandTheme.update({ where: { brandId }, data: { [key]: config } });
  }
}

/// 2026-12-21: orden de la portada. Después del carrusel va «Explora a tu manera» (por tema, por
/// destino y las series); la frase de marca baja a después de los productos; la fila de series no
/// lleva precios en el texto. No se repite.
export async function applyPalmeraPortadaV2(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const nameOf = (sec: { config: unknown }) => (sec.config as { name?: string } | null)?.name;
  const titleOf = (sec: { config: unknown }) => (sec.config as { title?: string } | null)?.title ?? "";
  const hero = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === "Carrusel de portada");
  if (!hero) return "later";
  const frase = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === PALMERA_VALORES_NOMBRE);
  const series = sections.find((x) => x.type === "FEATURED_COLLECTION" && /serie|kit/i.test(titleOf(x)));
  const postales = sections.find((x) => x.type === "FEATURED_COLLECTION" && titleOf(x) === "Postales");
  if (series) {
    const cfg = series.config as Record<string, unknown>;
    await prisma.storefrontSection.update({ where: { id: series.id }, data: { config: { ...cfg, title: "Series de 6 postales", subtitle: "Una postal de cada diseño." } as Prisma.InputJsonValue } });
  }
  // «Explora a tu manera»: tres recuadros con fotos que ya están en Cloudflare.
  let explora = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === "Explora a tu manera");
  if (!explora) {
    const photo = async (ids: string[]) => {
      for (const externalId of ids) {
        const p = await prisma.product.findFirst({ where: { brandId, externalId, status: "ACTIVE" }, select: { imageUrl: true } });
        if (p?.imageUrl && p.imageUrl.includes(".r2.dev/")) return p.imageUrl;
      }
      return null;
    };
    const [tema, destino, serie] = await Promise.all([photo(["lpv-VIR-A-KIT", "lpv-FLO-A-KIT"]), photo(["lpv-CTG-A-KIT", "lpv-SMC-A-KIT", "lpv-FLO-A-KIT"]), photo(["lpv-SMC-A-KIT", "lpv-VIR-A-KIT", "lpv-FLO-A-KIT"])]);
    if (!tema || !destino || !serie) return "later";
    const blank = { name: "", title: "", text: "", buttonText: "", buttonLink: "", imageUrl: "", imagePosition: "left", columns: 3, align: "center", background: "", textColor: "", items: [] as unknown[] };
    explora = await prisma.storefrontSection.create({
      data: {
        brandId,
        position: sections.length,
        enabled: true,
        type: "CUSTOM_BLOCK",
        config: {
          ...blank,
          name: "Explora a tu manera",
          title: "Explora a tu manera",
          layout: "tiles",
          items: [
            { imageUrl: tema, title: "Por tema", text: "Religiosas, aves, naturaleza…", buttonText: "", link: "/coleccion" },
            { imageUrl: destino, title: "Por destino", text: "Santa Marta, Cartagena, Bogotá…", buttonText: "", link: "/destinos" },
            { imageUrl: serie, title: "Series de 6 postales", text: "Una de cada diseño", buttonText: "", link: "/coleccion/series-de-6" },
          ],
        } as Prisma.InputJsonValue,
      },
    });
  }
  const first = [hero, explora, series, postales, frase].filter((x): x is NonNullable<typeof x> => Boolean(x));
  const all = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const ordered = [...first, ...all.filter((x) => !first.some((f) => f.id === x.id))];
  for (const [position, sec] of ordered.entries()) {
    if (sec.position !== position) await prisma.storefrontSection.update({ where: { id: sec.id }, data: { position } });
  }
  return "done";
}

/// 2026-12-21: la sección «Series de 6 postales» sale de la portada (se oculta, no se borra) y «Lo que
/// encontré en el camino» va justo después del carrusel, antes de «Explora a tu manera». No se repite.
export async function applyPalmeraPortadaV3(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const nameOf = (sec: { config: unknown }) => (sec.config as { name?: string } | null)?.name;
  const titleOf = (sec: { config: unknown }) => (sec.config as { title?: string } | null)?.title ?? "";
  const hero = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === "Carrusel de portada");
  if (!hero) return "later";
  const frase = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === PALMERA_VALORES_NOMBRE);
  const explora = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === "Explora a tu manera");
  const series = sections.find((x) => x.type === "FEATURED_COLLECTION" && /serie|kit/i.test(titleOf(x)));
  if (series && series.enabled) await prisma.storefrontSection.update({ where: { id: series.id }, data: { enabled: false } });
  const first = [hero, frase, explora].filter((x): x is NonNullable<typeof x> => Boolean(x));
  const ordered = [...first, ...sections.filter((x) => !first.some((f) => f.id === x.id))];
  for (const [position, sec] of ordered.entries()) {
    if (sec.position !== position) await prisma.storefrontSection.update({ where: { id: sec.id }, data: { position } });
  }
  return "done";
}

/// 2026-12-21: textos y orden del carrusel de portada: sin «ilustradas» ni precios, botones con nombre
/// y la oferta de las series de primera (la sección de series salió de la portada). No se repite.
export async function applyPalmeraHeroTextos(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } });
  const hero = sections.find((x) => (x.config as { name?: string } | null)?.name === "Carrusel de portada");
  if (!hero) return "later";
  const config = hero.config as { items?: { link?: string; text?: string; buttonText?: string }[] };
  const linkOf = (i: { link?: string }) => i.link ?? "";
  const items = (config.items ?? []).map((i) => {
    if (/virgenes/.test(linkOf(i))) return { ...i, buttonText: "Ver las vírgenes" };
    if (/santa-marta/.test(linkOf(i))) return { ...i, text: "Seis rincones de Santa Marta en postales.", buttonText: "Ver Santa Marta" };
    if (/series-de-6|kits-de-6/.test(linkOf(i))) return { ...i, text: "Una postal de cada diseño, en una sola serie.", buttonText: "Ver las series" };
    return i;
  });
  // Las series primero, luego el resto en su orden.
  const isSeries = (i: { link?: string }) => /series-de-6|kits-de-6/.test(linkOf(i));
  const ordered = [...items.filter(isSeries), ...items.filter((i) => !isSeries(i))];
  await prisma.storefrontSection.update({ where: { id: hero.id }, data: { config: { ...config, items: ordered } as Prisma.InputJsonValue } });
  return "done";
}

/// 2026-12-21: cuarto recuadro de «Explora a tu manera»: «Todas las postales». No se repite.
export async function applyPalmeraExploraTodas(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } });
  const sec = sections.find((x) => (x.config as { name?: string } | null)?.name === "Explora a tu manera");
  if (!sec) return "later";
  const config = sec.config as { items?: { imageUrl?: string; title?: string; text?: string; buttonText?: string; link?: string }[] };
  const items = config.items ?? [];
  if (items.some((i) => /todas-las-postales/.test(i.link ?? ""))) return "done";
  let imageUrl: string | null = null;
  for (const externalId of ["lpv-FLO-A-KIT", "lpv-AVE-A-KIT", "lpv-VIR-A-KIT", "lpv-CTG-A-KIT"]) {
    const p = await prisma.product.findFirst({ where: { brandId, externalId, status: "ACTIVE" }, select: { imageUrl: true } });
    if (p?.imageUrl && p.imageUrl.includes(".r2.dev/") && !items.some((i) => i.imageUrl === p.imageUrl)) {
      imageUrl = p.imageUrl;
      break;
    }
  }
  if (!imageUrl) return "later";
  const next = [...items, { imageUrl, title: "Todas las postales", text: "Más de mil diseños", buttonText: "", link: "/coleccion/todas-las-postales" }];
  await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: { ...config, items: next } as Prisma.InputJsonValue } });
  return "done";
}

/// 2026-12-21: «Encuentra tu postal» (antes «Explora a tu manera»): una postal por recuadro con el nombre
/// debajo (Religiosas, Naturaleza, Destinos, Todas las postales). No se repite.
export async function applyPalmeraEncuentraTuPostal(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } });
  const sec = sections.find((x) => ["Explora a tu manera", "Encuentra tu postal"].includes((x.config as { name?: string } | null)?.name ?? ""));
  if (!sec) return "later";
  const photo = async (ids: string[]) => {
    for (const externalId of ids) {
      const p = await prisma.product.findFirst({ where: { brandId, externalId, status: "ACTIVE" }, select: { imageUrl: true } });
      if (p?.imageUrl && p.imageUrl.includes(".r2.dev/")) return p.imageUrl;
    }
    return null;
  };
  const [religiosas, naturaleza, destinos, todas] = await Promise.all([
    photo(["lpv-VIR-A1", "lpv-VIR-A2", "lpv-VIR-A3", "lpv-FLO-A3"]),
    photo(["lpv-FLO-A1", "lpv-AVE-A1", "lpv-FLT-A1"]),
    photo(["lpv-CTG-A1", "lpv-CTG-A2", "lpv-A1", "lpv-FLO-A4"]),
    photo(["lpv-A1", "lpv-A2", "lpv-FLO-A2"]),
  ]);
  if (!religiosas || !naturaleza || !destinos || !todas) return "later";
  const old = sec.config as Record<string, unknown>;
  const config = {
    ...old,
    name: "Encuentra tu postal",
    layout: "postcards",
    title: "Encuentra tu postal",
    text: "Elige por dónde quieres empezar",
    items: [
      { imageUrl: religiosas, title: "Religiosas", text: "Vírgenes, santuarios, Navidad", buttonText: "", link: "/coleccion/todo-lo-religioso" },
      { imageUrl: naturaleza, title: "Naturaleza", text: "Aves, flores, árboles, mar", buttonText: "", link: "/coleccion/toda-la-naturaleza" },
      { imageUrl: destinos, title: "Destinos", text: "Santa Marta, Cartagena, Bogotá", buttonText: "", link: "/destinos" },
      { imageUrl: todas, title: "Todas las postales", text: "Más de mil diseños", buttonText: "", link: "/coleccion/todas-las-postales" },
    ],
  };
  await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: config as Prisma.InputJsonValue } });
  return "done";
}

/// 2026-12-22: textos nuevos de «Encuentra tu postal» → «¿Qué postal buscas hoy?», y debajo un banner
/// «Colecciones para enamorarse»: una postal por colección, en una fila que se desliza. No se repite.
const COLECCIONES_BANNER: { name: string; label: string; text: string }[] = [
  { name: "Vírgenes de Colombia", label: "Vírgenes", text: "Seis advocaciones" },
  { name: "Aves de Colombia", label: "Aves", text: "Del Caribe a la Sierra" },
  { name: "Flores de Colombia", label: "Flores", text: "Orquídeas y más" },
  { name: "Mar y aguas de Colombia", label: "Mar y aguas", text: "Arrecifes y cascadas" },
  { name: "Santa Marta Clásica", label: "Santa Marta Clásica", text: "Seis rincones" },
  { name: "Pueblos de Colombia", label: "Pueblos", text: "Calles y fachadas" },
  { name: "Frutas, café y cacao", label: "Café y cacao", text: "Sabores de la tierra" },
  { name: "Santuarios e iglesias", label: "Santuarios e iglesias", text: "Fe en cada rincón" },
];
export async function applyPalmeraColeccionesBanner(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const nameOf = (s: { config: unknown }) => (s.config as { name?: string } | null)?.name;
  const encuentra = sections.find((x) => x.type === "CUSTOM_BLOCK" && ["Encuentra tu postal", "¿Qué postal buscas hoy?"].includes(nameOf(x) ?? ""));
  if (!encuentra) return "later";
  // Textos nuevos de los 4 recuadros.
  const old = encuentra.config as { items?: { title?: string; text?: string }[] } & Record<string, unknown>;
  const lines: Record<string, string> = {
    Religiosas: "Vírgenes y santuarios que te acompañan",
    Naturaleza: "Aves, flores y paisajes para mirar cada día",
    Destinos: "El lugar que quieres recordar, o regalar",
    "Todas las postales": "Más de mil, y seguro una es la tuya",
  };
  const items = (old.items ?? []).map((i) => (i.title && lines[i.title] ? { ...i, text: lines[i.title] } : i));
  await prisma.storefrontSection.update({
    where: { id: encuentra.id },
    data: { config: { ...old, name: "¿Qué postal buscas hoy?", title: "¿Qué postal buscas hoy?", text: "Para ti, para enmarcar o para regalar", items } as Prisma.InputJsonValue },
  });
  // Banner de colecciones.
  // Con el nombre largo o con el corto (el paso de nombres cortos puede haber corrido ya).
  const namesOf = (name: string) => [name, COLECCION_NOMBRES_CORTOS[name]].filter((n): n is string => Boolean(n));
  const cols = await prisma.brandCollection.findMany({ where: { brandId, name: { in: COLECCIONES_BANNER.flatMap((c) => namesOf(c.name)) } }, select: { name: true, slug: true, imageUrl: true } });
  const cards = COLECCIONES_BANNER.flatMap((c) => {
    const f = namesOf(c.name).map((n) => cols.find((x) => x.name === n)).find(Boolean);
    return f?.imageUrl ? [{ imageUrl: f.imageUrl, title: c.label, text: c.text, buttonText: "", link: `/coleccion/${f.slug}` }] : [];
  });
  if (cards.length < 4) return "later";
  const exists = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === "Colecciones para enamorarse");
  const blank = { name: "Colecciones para enamorarse", title: "Colecciones para enamorarse", text: "Cada una: 6 diseños en 5 estilos", buttonText: "Ver todas las colecciones →", buttonLink: "/coleccion", imageUrl: "", imagePosition: "left", columns: 3, align: "center", background: "", textColor: "", layout: "postcards", items: cards };
  const row = exists
    ? await prisma.storefrontSection.update({ where: { id: exists.id }, data: { enabled: true, config: blank as Prisma.InputJsonValue } })
    : await prisma.storefrontSection.create({ data: { brandId, position: encuentra.position + 1, enabled: true, type: "CUSTOM_BLOCK", config: blank as Prisma.InputJsonValue } });
  const all = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const rest = all.filter((x) => x.id !== row.id);
  const at = rest.findIndex((x) => x.id === encuentra.id);
  rest.splice(at + 1, 0, row);
  for (const [position, sec] of rest.entries()) if (sec.position !== position) await prisma.storefrontSection.update({ where: { id: sec.id }, data: { position } });
  return "done";
}

/// 2026-12-22: micro-enlace «Ver postales →» (y «Ver todas →») en los 4 recuadros de «¿Qué postal buscas hoy?». No se repite.
export async function applyPalmeraVerPostales(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } });
  const sec = sections.find((x) => ["¿Qué postal buscas hoy?", "Encuentra tu postal"].includes((x.config as { name?: string } | null)?.name ?? ""));
  if (!sec) return "later";
  const config = sec.config as { items?: { link?: string }[] };
  const items = (config.items ?? []).map((i) => ({ ...i, buttonText: /todas-las-postales/.test(i.link ?? "") ? "Ver todas →" : "Ver postales →" }));
  await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: { ...config, items } as Prisma.InputJsonValue } });
  return "done";
}

/// 2026-12-22: se oculta (no se borra) el carrusel de portada y «Lo que encontré en el camino» queda de primero. No se repite.
export async function applyPalmeraSinCarrusel(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const nameOf = (x: { config: unknown }) => (x.config as { name?: string } | null)?.name;
  const hero = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === "Carrusel de portada");
  const frase = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === PALMERA_VALORES_NOMBRE);
  if (!hero || !frase) return "later";
  if (hero.enabled) await prisma.storefrontSection.update({ where: { id: hero.id }, data: { enabled: false } });
  const ordered = [frase, ...sections.filter((x) => x.id !== frase.id)];
  for (const [position, sec] of ordered.entries()) if (sec.position !== position) await prisma.storefrontSection.update({ where: { id: sec.id }, data: { position } });
  return "done";
}

/// 2026-12-22: «¿Qué postal buscas hoy?» va de primero en la portada, con los recuadros en el orden
/// Naturaleza, Destinos, Religiosas, Todas las postales. No se repite.
export async function applyPalmeraQueBuscasPrimero(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const sec = sections.find((x) => x.type === "CUSTOM_BLOCK" && ["¿Qué postal buscas hoy?", "Encuentra tu postal"].includes((x.config as { name?: string } | null)?.name ?? ""));
  if (!sec) return "later";
  const config = sec.config as { items?: { title?: string }[] };
  const rank = (t?: string) => ["Naturaleza", "Destinos", "Religiosas", "Todas las postales"].indexOf(t ?? "");
  const items = [...(config.items ?? [])].sort((p, q) => (rank(p.title) < 0 ? 99 : rank(p.title)) - (rank(q.title) < 0 ? 99 : rank(q.title)));
  await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: { ...config, items } as Prisma.InputJsonValue } });
  const ordered = [sec, ...sections.filter((x) => x.id !== sec.id)];
  for (const [position, row] of ordered.entries()) if (row.position !== position) await prisma.storefrontSection.update({ where: { id: row.id }, data: { position } });
  return "done";
}

/// 2026-12-22: textos «Una colección, una pared» del banner de colecciones. No se repite.
export async function applyPalmeraColeccionesTextosB(brandId: string): Promise<"done" | "later"> {
  const sec = (await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } })).find((x) => (x.config as { name?: string } | null)?.name === "Colecciones para enamorarse");
  if (!sec) return "later";
  const lines: Record<string, string> = {
    Vírgenes: "Para una mesa de noche con fe",
    Aves: "Para una pared que canta",
    Flores: "Para darle color a un rincón",
    "Mar y aguas": "Para respirar hondo en casa",
    "Santa Marta Clásica": "Para recordar tu viaje",
    Pueblos: "Para soñar con una calle",
    "Café y cacao": "Para la cocina",
    "Santuarios e iglesias": "Para quien te cuida",
  };
  const config = sec.config as { items?: { title?: string; text?: string }[] };
  const items = (config.items ?? []).map((i) => (i.title && lines[i.title] ? { ...i, text: lines[i.title] } : i));
  await prisma.storefrontSection.update({
    where: { id: sec.id },
    data: { config: { ...config, name: "Una colección, una pared", title: "Una colección, una pared", text: "Seis postales que combinan entre sí. Enmárcalas juntas o regálalas una a una.", items } as Prisma.InputJsonValue },
  });
  return "done";
}

/// 2026-12-22: más colecciones en la fila de «Una colección, una pared». Se agregan las que tengan portada
/// y todavía no estén. No se repite.
export async function applyPalmeraColeccionesMas(brandId: string): Promise<"done" | "later"> {
  const sec = (await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } })).find((x) => ["Una colección, una pared", "Colecciones para enamorarse"].includes((x.config as { name?: string } | null)?.name ?? ""));
  if (!sec) return "later";
  const more: { names: string[]; label: string; text: string }[] = [
    { names: ["Árboles y palmas de Colombia", "Árboles y palmas"], label: "Árboles y palmas", text: "Para un rincón con sombra" },
    { names: ["Mariposas de Colombia"], label: "Mariposas", text: "Para que vuele el color" },
    { names: ["Mamíferos de Colombia"], label: "Mamíferos", text: "Para el cuarto de los niños" },
    { names: ["Navidad"], label: "Navidad", text: "Para colgar en diciembre" },
    { names: ["Puertas y ventanas de Colombia", "Puertas y ventanas"], label: "Puertas y ventanas", text: "Para asomarte a otro lugar" },
    { names: ["Cartagena I", "Cartagena"], label: "Cartagena", text: "Para volver a la ciudad amurallada" },
    { names: ["Bogotá I", "Bogotá"], label: "Bogotá", text: "Para recordar la capital" },
    { names: ["Medellín I", "Medellín"], label: "Medellín", text: "Para recordar la eterna primavera" },
    { names: ["Eje Cafetero I", "Eje Cafetero"], label: "Eje Cafetero", text: "Para un paisaje de montaña" },
    { names: ["Reptiles y anfibios de Colombia"], label: "Reptiles y anfibios", text: "Para los curiosos de la selva" },
    { names: ["Objetos de devoción"], label: "Objetos de devoción", text: "Para tu altar" },
  ];
  const withShort = (names: string[]) => names.flatMap((n) => [n, COLECCION_NOMBRES_CORTOS[n]].filter((x): x is string => Boolean(x)));
  const config = sec.config as { items?: { imageUrl?: string; link?: string }[] };
  const items = [...(config.items ?? [])];
  const cols = await prisma.brandCollection.findMany({ where: { brandId, name: { in: more.flatMap((m) => withShort(m.names)) } }, select: { name: true, slug: true, imageUrl: true } });
  let added = 0;
  for (const m of more) {
    const c = withShort(m.names).map((n) => cols.find((x) => x.name === n)).find((x) => x?.imageUrl);
    if (!c?.imageUrl) continue;
    const link = `/coleccion/${c.slug}`;
    if (items.some((i) => i.link === link || i.imageUrl === c.imageUrl)) continue;
    items.push({ imageUrl: c.imageUrl, title: m.label, text: m.text, buttonText: "", link } as (typeof items)[number]);
    added++;
  }
  if (added === 0) return "done";
  await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: { ...config, items } as Prisma.InputJsonValue } });
  return "done";
}

/// 2026-12-22: sección «¿No encontraste lo que buscabas?» (buscador con ideas) justo antes de «Mayoristas».
/// Si ya existe, no la duplica. No se repite.
export async function applyPalmeraBuscador(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const nameOf = (x: { config: unknown }) => (x.config as { name?: string } | null)?.name;
  const mayoristas = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === "Mayoristas");
  if (!mayoristas) return "later";
  if (sections.some((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === "Buscador")) return "done";
  const ideas = ["Colibrí", "Orquídeas", "Cartagena", "Navidad", "Café"];
  const config = {
    name: "Buscador", title: "¿No encontraste lo que buscabas?", text: "Escribe lo que tienes en mente y yo lo busco.",
    layout: "search", buttonText: "", buttonLink: "", imageUrl: "", imagePosition: "left", columns: 3, align: "center", background: "", textColor: "",
    items: ideas.map((title) => ({ imageUrl: "", title, text: "", buttonText: "", link: "" })),
  };
  const row = await prisma.storefrontSection.create({ data: { brandId, position: mayoristas.position, enabled: true, type: "CUSTOM_BLOCK", config: config as Prisma.InputJsonValue } });
  const rest = sections.filter((x) => x.id !== row.id);
  const at = rest.findIndex((x) => x.id === mayoristas.id);
  rest.splice(at, 0, row);
  for (const [position, sec] of rest.entries()) if (sec.position !== position) await prisma.storefrontSection.update({ where: { id: sec.id }, data: { position } });
  return "done";
}

/// 2026-12-22: nombres cortos de las colecciones (sin «de Colombia» ni «I»), para que no se corten en la página
/// de colecciones. Solo cambia el nombre: los enlaces (slug) quedan igual. No se repite.
export async function applyPalmeraNombresCortos(brandId: string): Promise<number> {
  let renamed = 0;
  for (const [long, short] of Object.entries(COLECCION_NOMBRES_CORTOS)) {
    const r = await prisma.brandCollection.updateMany({ where: { brandId, name: long }, data: { name: short } });
    renamed += r.count;
  }
  return renamed;
}

/// 2026-12-22: la franja de Mayoristas pasa a «vitrina»: postales sobre una repisa, con el texto «Postales al
/// por mayor». Usa 8 postales distintas. No se repite.
export async function applyPalmeraMayoristasVitrina(brandId: string): Promise<"done" | "later"> {
  const sec = (await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } })).find((x) => (x.config as { name?: string } | null)?.name === "Mayoristas");
  if (!sec) return "later";
  const imgs: string[] = [];
  for (const externalId of ["lpv-VIR-A1", "lpv-AVE-A1", "lpv-FLO-A1", "lpv-CTG-A1", "lpv-MAR-A1", "lpv-PBA-A1", "lpv-SMC-A1", "lpv-CAC-A1", "lpv-A1", "lpv-FLT-A1", "lpv-MED-A1", "lpv-PAL-A1"]) {
    if (imgs.length >= 8) break;
    const p = await prisma.product.findFirst({ where: { brandId, externalId, status: "ACTIVE" }, select: { imageUrl: true } });
    if (p?.imageUrl && p.imageUrl.includes(".r2.dev/") && !imgs.includes(p.imageUrl)) imgs.push(p.imageUrl);
  }
  if (imgs.length < 6) return "later";
  const old = sec.config as Record<string, unknown>;
  const config = {
    ...old,
    layout: "vitrina",
    title: "Postales al por mayor",
    text: "Para hoteles, hostales y tiendas. Elige tu surtido y llénalo de Colombia.",
    buttonText: "Elegir mi surtido",
    buttonLink: "/coleccion/mayoristas",
    background: "#EFE5C8",
    textColor: "#4D5A1F",
    align: "center",
    items: imgs.map((imageUrl) => ({ imageUrl, title: "", text: "", buttonText: "", link: "" })),
  };
  await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: config as Prisma.InputJsonValue } });
  return "done";
}

/// 2026-12-22: franjas de color alternadas en la portada para que cada sección se vea como una sección:
/// crema · arena · crema · rosado suave · arena (la de Mayoristas ya es arena). No se repite.
export async function applyPalmeraFranjas(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } });
  const colors: Record<string, string> = {
    "¿Qué postal buscas hoy?": "#F5EDDA",
    "Encuentra tu postal": "#F5EDDA",
    [PALMERA_VALORES_NOMBRE]: "#EFE5C8",
    "Una colección, una pared": "#F5EDDA",
    "Colecciones para enamorarse": "#F5EDDA",
    Buscador: "#F3E4E8",
    Mayoristas: "#EFE5C8",
  };
  let changed = 0;
  for (const sec of sections) {
    const config = sec.config as { name?: string; background?: string; textColor?: string };
    const color = config.name ? colors[config.name] : undefined;
    if (!color || config.background === color) continue;
    // «Lo que encontré» y Mayoristas ya traen su color de letra; el resto usa el del tema.
    await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: { ...config, background: color } as Prisma.InputJsonValue } });
    changed++;
  }
  return changed > 0 || sections.length > 0 ? "done" : "later";
}

/// 2026-12-22: pie de página con el logo, el nombre, una frase y tres columnas de enlaces. No se repite.
export async function applyPalmeraPieDePagina(brandId: string): Promise<"done" | "later"> {
  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (!theme) return "later";
  for (const key of ["draftConfig", "publishedConfig"] as const) {
    if (!theme[key]) continue;
    const parsed = parseThemeConfig(theme[key]);
    const config = { ...parsed, footer: { ...parsed.footer, layout: "brand", tagline: "Postales de Colombia, encontradas en el camino." } } as unknown as Prisma.InputJsonValue;
    await prisma.brandTheme.update({ where: { brandId }, data: { [key]: config } });
  }
  return "done";
}

/// 2026-12-22: todo botón o enlace «Mayoristas» lleva a la colección /coleccion/mayoristas (antes el menú iba a la
/// página /pagina/mayoristas). Revisa el menú, las secciones de la portada y el tema (barra de abajo del celular). No se repite.
export async function applyPalmeraMayoristasEnlaces(brandId: string): Promise<number> {
  const OLD = "/pagina/mayoristas";
  const NEW = "/coleccion/mayoristas";
  let changed = 0;
  changed += (await prisma.storefrontMenuItem.updateMany({ where: { brandId, url: OLD }, data: { url: NEW } })).count;
  for (const sec of await prisma.storefrontSection.findMany({ where: { brandId } })) {
    const text = JSON.stringify(sec.config);
    if (!text.includes(OLD)) continue;
    await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: JSON.parse(text.split(OLD).join(NEW)) as Prisma.InputJsonValue } });
    changed++;
  }
  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (theme) {
    for (const key of ["draftConfig", "publishedConfig"] as const) {
      const text = theme[key] ? JSON.stringify(theme[key]) : "";
      if (!text.includes(OLD)) continue;
      await prisma.brandTheme.update({ where: { brandId }, data: { [key]: JSON.parse(text.split(OLD).join(NEW)) as Prisma.InputJsonValue } });
      changed++;
    }
  }
  return changed;
}

/// 2026-12-22: franja «montaje» (dos cintas de postales que se deslizan solas) justo encima de
/// «¿Qué postal buscas hoy?», con postales de todas las colecciones. Si ya existe, no la duplica. No se repite.
export async function applyPalmeraMontaje(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const nameOf = (x: { config: unknown }) => (x.config as { name?: string } | null)?.name;
  const que = sections.find((x) => x.type === "CUSTOM_BLOCK" && ["¿Qué postal buscas hoy?", "Encuentra tu postal"].includes(nameOf(x) ?? ""));
  if (!que) return "later";
  if (sections.some((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === "Montaje de postales")) return "done";
  // Una o dos postales de cada familia, mezcladas: nunca dos seguidas de la misma colección.
  const prefixes = ["VIR", "AVE", "FLO", "CTG", "MAR", "PBA", "CAC", "FLT", "MED", "PAL", "BOG", "EJE", "ARB", "MAP", "FAN", "AGU", "SAT", "FRU", "PTA", "CLA"];
  const ids = prefixes.flatMap((p) => [`lpv-${p}-A1`, `lpv-${p}-B4`, `lpv-${p}-C3`]);
  const found = await prisma.product.findMany({ where: { brandId, status: "ACTIVE", externalId: { in: [...ids, "lpv-A1", "lpv-B3"] } }, select: { externalId: true, imageUrl: true, attributes: true } });
  const usable = found.filter((p) => p.imageUrl && p.imageUrl.includes(".r2.dev/") && !isRetiredProduct(p.externalId, p.attributes));
  const byPrefix = new Map<string, string[]>();
  for (const p of usable) {
    const key = /^lpv-([A-Z]{2,4})-/.exec(p.externalId ?? "")?.[1] ?? "SMC";
    byPrefix.set(key, [...(byPrefix.get(key) ?? []), p.imageUrl!]);
  }
  const lists = [...byPrefix.values()];
  const mixed: string[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length && !mixed.includes(l[i])) mixed.push(l[i]);
  const images = mixed.slice(0, 20);
  if (images.length < 8) return "later";
  const config = {
    name: "Montaje de postales", title: "Más de mil postales de Colombia", text: "Más de mil postales", layout: "montaje",
    buttonText: "", buttonLink: "", imageUrl: "", imagePosition: "left", columns: 3, align: "center", background: "#EFE5C8", textColor: "",
    items: images.map((imageUrl) => ({ imageUrl, title: "", text: "", buttonText: "", link: "" })),
  };
  const row = await prisma.storefrontSection.create({ data: { brandId, position: que.position, enabled: true, type: "CUSTOM_BLOCK", config: config as Prisma.InputJsonValue } });
  const rest = sections.filter((x) => x.id !== row.id);
  rest.splice(rest.findIndex((x) => x.id === que.id), 0, row);
  for (const [position, sec] of rest.entries()) if (sec.position !== position) await prisma.storefrontSection.update({ where: { id: sec.id }, data: { position } });
  return "done";
}

/// 2026-12-22: los surtidos mayoristas se ofrecen solo en tamaño de 36 (6 de cada diseño): para más postales se
/// suma otro surtido o se agregan paquetes de 6. Se quitan los tamaños de 72 y 144. Si una opción ya tuvo pedidos
/// no se borra: queda sin inventario. Devuelve cuántas quitó. No se repite.
export async function applyPalmeraSurtidoUnico(brandId: string): Promise<number> {
  const variants = await prisma.productVariant.findMany({
    where: {
      product: { brandId, externalId: { startsWith: "lpv-" }, OR: [{ externalId: { endsWith: "-PACK" } }, { externalId: "lpv-pack-mayorista" }] },
      OR: [{ sku: { endsWith: "-P72" } }, { sku: { endsWith: "-P144" } }, { option1Value: { startsWith: "Surtido de 72" } }, { option1Value: { startsWith: "Surtido de 144" } }],
    },
    select: { id: true },
  });
  let removed = 0;
  for (const v of variants) {
    if ((await prisma.storeOrderItem.count({ where: { variantId: v.id } })) > 0) {
      await prisma.productVariant.update({ where: { id: v.id }, data: { stock: 0 } });
      continue;
    }
    await prisma.productBundleItem.deleteMany({ where: { bundleVariantId: v.id } });
    await prisma.productVariant.delete({ where: { id: v.id } });
    removed++;
  }
  return removed;
}

/// 2026-12-21: arregla el paso 060. Los banners del carrusel son imágenes horizontales (16:9) con el texto
/// pintado: van SIN texto ni botón encima. Con texto, el celular las dibuja como foto vertical y las corta.
/// Se conserva el orden (series primero). No se repite.
export async function applyPalmeraHeroSoloImagen(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } });
  const hero = sections.find((x) => (x.config as { name?: string } | null)?.name === "Carrusel de portada");
  if (!hero) return "later";
  const config = hero.config as { items?: Record<string, unknown>[] };
  const items = (config.items ?? []).map((i) => ({ ...i, text: "", buttonText: "" }));
  await prisma.storefrontSection.update({ where: { id: hero.id }, data: { config: { ...config, items } as Prisma.InputJsonValue } });
  return "done";
}

/// 2026-12-21: se ocultan (no se borran) la fila «Postales» y los bloques grandes de colección
/// (Santa Marta Clásica, Vírgenes de Colombia) de la portada. Devuelve cuántas ocultó.
export async function applyPalmeraPortadaSinFilas(brandId: string): Promise<number> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, enabled: true } });
  const hide = sections.filter((x) => {
    const c = x.config as { name?: string; title?: string } | null;
    return (x.type === "FEATURED_COLLECTION" && c?.title === "Postales") || (x.type === "CUSTOM_BLOCK" && c?.name === "Bloques de colección");
  });
  if (hide.length > 0) await prisma.storefrontSection.updateMany({ where: { id: { in: hide.map((h) => h.id) } }, data: { enabled: false } });
  return hide.length;
}

/// 2026-12-21: el recuadro «Todas las postales» de «Encuentra tu postal» usa una postal sin marco
/// (la anterior traía un borde beige y se veía más chica que las otras). No se repite.
export async function applyPalmeraTodasImagen(brandId: string): Promise<"done" | "later"> {
  const sec = (await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } })).find((x) => (x.config as { name?: string } | null)?.name === "Encuentra tu postal");
  if (!sec) return "later";
  const config = sec.config as { items?: { imageUrl?: string; link?: string }[] };
  const items = config.items ?? [];
  const idx = items.findIndex((i) => /todas-las-postales/.test(i.link ?? ""));
  if (idx < 0) return "later";
  const used = new Set(items.map((i, n) => (n === idx ? "" : i.imageUrl ?? "")));
  for (const externalId of ["lpv-AVE-A1", "lpv-MED-A1", "lpv-FAN-A1", "lpv-PAL-A1", "lpv-FLO-A2"]) {
    const p = await prisma.product.findFirst({ where: { brandId, externalId, status: "ACTIVE" }, select: { imageUrl: true } });
    if (p?.imageUrl && p.imageUrl.includes(".r2.dev/") && !used.has(p.imageUrl)) {
      const next = items.map((i, n) => (n === idx ? { ...i, imageUrl: p.imageUrl! } : i));
      await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: { ...config, items: next } as Prisma.InputJsonValue } });
      return "done";
    }
  }
  return "later";
}

/// 2026-12-21: la fila de series de la portada muestra una serie de cada colección (Óleo primero),
/// alternando familias, en vez de las mismas 3 colecciones en todos sus estilos. Solo cambia el orden.
export async function applyPalmeraSeriesVariadas(brandId: string): Promise<number> {
  const collection = await prisma.brandCollection.findFirst({ where: { brandId, slug: { in: ["series-de-6", "kits-de-6"] } }, select: { id: true } });
  if (!collection) return 0;
  const rows = await prisma.productBrandCollection.findMany({ where: { collectionId: collection.id }, include: { product: { select: { externalId: true } } } });
  type Row = (typeof rows)[number] & { ref: NonNullable<ReturnType<typeof parseLpv>> };
  const withRef = rows.flatMap((r) => {
    const ref = parseLpv(r.product.externalId);
    return ref && ref.kind === "serie" ? [{ ...r, ref } as Row] : [];
  });
  const byLetter = new Map<string, Row[]>();
  for (const r of withRef) byLetter.set(r.ref.letter, [...(byLetter.get(r.ref.letter) ?? []), r]);
  const ordered: Row[] = [];
  for (const letter of [...byLetter.keys()].sort()) {
    // Alterna entre familias (religiosas, aves, flores…) dentro de cada estilo.
    const byFamily = new Map<string, Row[]>();
    for (const r of (byLetter.get(letter) ?? []).sort((a, b) => a.ref.prefix.localeCompare(b.ref.prefix))) byFamily.set(afinidadDe(r.ref.prefix), [...(byFamily.get(afinidadDe(r.ref.prefix)) ?? []), r]);
    const lists = [...byFamily.values()];
    for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) ordered.push(l[i]);
  }
  const others = rows.filter((r) => !ordered.some((o) => o.id === r.id));
  let changed = 0;
  for (const [position, r] of [...ordered, ...others].entries()) {
    if (r.position !== position) {
      await prisma.productBrandCollection.update({ where: { id: r.id }, data: { position } });
      changed++;
    }
  }
  return changed;
}

/// 2026-12-19: vocabulario nuevo. Para el público «serie» (antes «kit») y para
/// mayoristas «surtido» (antes «pack»), en nombres, descripciones, colecciones,
/// menú, portada y el nombre de la opción. Los enlaces (/coleccion/kits-de-6) y
/// los SKUs no cambian, para no romper nada que ya se compartió.
export async function applyPalmeraSerieYSurtido(brandId: string) {
  const cambia = (t: string | null | undefined) => (t == null ? t : serieYSurtido(t));

  const products = await prisma.product.findMany({
    where: { brandId, externalId: { startsWith: "lpv-" } },
    select: { id: true, name: true, description: true, includesTitle: true, includesItems: true, optionNames: true, attributes: true },
  });
  for (const p of products) {
    const attributes = { ...((p.attributes as Record<string, unknown>) ?? {}) };
    if (typeof attributes.Tipo === "string") attributes.Tipo = serieYSurtido(attributes.Tipo);
    const data = {
      name: serieYSurtido(p.name),
      description: cambia(p.description),
      includesTitle: cambia(p.includesTitle),
      includesItems: p.includesItems.map(serieYSurtido),
      optionNames: p.optionNames.map(serieYSurtido),
      attributes: attributes as Prisma.InputJsonValue,
    };
    const igual = data.name === p.name && data.description === p.description && data.includesTitle === p.includesTitle
      && data.optionNames.join("|") === p.optionNames.join("|") && data.includesItems.join("|") === p.includesItems.join("|")
      && JSON.stringify(attributes) === JSON.stringify(p.attributes);
    if (!igual) await prisma.product.update({ where: { id: p.id }, data });
  }

  const collections = await prisma.brandCollection.findMany({ where: { brandId }, select: { id: true, name: true, description: true } });
  for (const c of collections) {
    const name = serieYSurtido(c.name);
    const description = cambia(c.description);
    if (name !== c.name || description !== c.description) await prisma.brandCollection.update({ where: { id: c.id }, data: { name, description } });
  }

  const menu = await prisma.storefrontMenuItem.findMany({ where: { brandId }, select: { id: true, label: true } });
  for (const m of menu) {
    const label = serieYSurtido(m.label);
    if (label !== m.label) await prisma.storefrontMenuItem.update({ where: { id: m.id }, data: { label } });
  }

  const TEXTOS = new Set(["title", "subtitle", "text", "buttonText", "name"]);
  const recorre = (valor: unknown, clave?: string): unknown => {
    if (typeof valor === "string") return clave && TEXTOS.has(clave) ? serieYSurtido(valor) : valor;
    if (Array.isArray(valor)) return valor.map((v) => recorre(v, clave));
    if (valor && typeof valor === "object") return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, recorre(v, k)]));
    return valor;
  };
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, select: { id: true, config: true } });
  for (const sec of sections) {
    const nuevo = recorre(sec.config);
    if (JSON.stringify(nuevo) !== JSON.stringify(sec.config)) await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: nuevo as Prisma.InputJsonValue } });
  }
}

/// 2026-12-19: las colecciones ya no llevan la línea de texto bajo el título
/// (en ninguna). El texto se quita; el nombre y los productos quedan igual.
export async function applyPalmeraSinTextoEnColecciones(brandId: string) {
  await prisma.brandCollection.updateMany({ where: { brandId, description: { not: null } }, data: { description: null } });
}

/// 2026-12-19 (segunda parte del vocabulario): también las direcciones. Las
/// colecciones y los productos con «kit» o «pack» en el slug pasan a «serie» y
/// «surtido», y la dirección vieja sigue funcionando con una redirección
/// permanente (StorefrontRedirect). Los textos de páginas también cambian.
export async function applyPalmeraSlugsYPaginas(brandId: string) {
  const redirects: { fromPath: string; toPath: string }[] = [];

  const collections = await prisma.brandCollection.findMany({ where: { brandId }, select: { id: true, slug: true } });
  const takenCollections = new Set(collections.map((c) => c.slug));
  const renamedCollections: [string, string][] = [];
  for (const c of collections) {
    const slug = slugSerieYSurtido(c.slug);
    if (slug === c.slug || takenCollections.has(slug)) continue;
    await prisma.brandCollection.update({ where: { id: c.id }, data: { slug } });
    takenCollections.add(slug);
    renamedCollections.push([c.slug, slug]);
    redirects.push({ fromPath: `/collections/${c.slug}`, toPath: `/coleccion/${slug}` });
  }

  const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-" } }, select: { id: true, slug: true, url: true } });
  const takenProducts = new Set((await prisma.product.findMany({ where: { brandId }, select: { slug: true } })).map((p) => p.slug));
  for (const p of products) {
    if (!p.slug) continue;
    const slug = slugSerieYSurtido(p.slug);
    if (slug === p.slug || takenProducts.has(slug)) continue;
    const url = p.url && p.url.endsWith(`/${p.slug}`) ? `${p.url.slice(0, -p.slug.length)}${slug}` : p.url;
    await prisma.product.update({ where: { id: p.id }, data: { slug, url } });
    takenProducts.add(slug);
    redirects.push({ fromPath: `/${p.slug}`, toPath: `/${slug}` });
  }
  if (redirects.length > 0) await saveRedirects(brandId, redirects);

  // Enlaces a las colecciones renombradas: menú y bloques de la portada.
  const swap = (text: string) => renamedCollections.reduce((acc, [from, to]) => acc.split(`/coleccion/${from}`).join(`/coleccion/${to}`), text);
  const menu = await prisma.storefrontMenuItem.findMany({ where: { brandId }, select: { id: true, url: true } });
  for (const m of menu) {
    const url = swap(m.url);
    if (url !== m.url) await prisma.storefrontMenuItem.update({ where: { id: m.id }, data: { url } });
  }
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, select: { id: true, config: true } });
  for (const sec of sections) {
    const before = JSON.stringify(sec.config);
    const after = swap(before);
    if (after !== before) await prisma.storefrontSection.update({ where: { id: sec.id }, data: { config: JSON.parse(after) as Prisma.InputJsonValue } });
  }

  // Páginas de la tienda (preguntas, envíos…): solo texto.
  const pages = await prisma.storePage.findMany({ where: { brandId }, select: { id: true, title: true, body: true } });
  for (const pg of pages) {
    const title = serieYSurtido(pg.title);
    const body = serieYSurtido(pg.body);
    if (title !== pg.title || body !== pg.body) await prisma.storePage.update({ where: { id: pg.id }, data: { title, body } });
  }
}

/// 2026-12-19: imágenes nuevas con «serie» y «surtido» dentro (rama
/// fotos-vir-canva, carpeta imagenes-vocabulario/). Se reemplazan por posición
/// (las anteriores ya están copiadas a Marcolini con otro nombre) y después se
/// copian a Marcolini en WebP (importLaPalmeraPhotos).
const VOC_RAW = "https://raw.githubusercontent.com/jdiaz-ops/test1234/fotos-vir-canva/imagenes-vocabulario";
const SMC_TIERS = [
  { code: "P36", file: "starter" },
  { code: "P72", file: "tienda" },
  { code: "P144", file: "mayorista" },
] as const;
export const vocUrl = (path: string) => `${VOC_RAW}/${path.split("/").map(encodeURIComponent).join("/")}`;

export async function applyPalmeraImagenesVocabulario(brandId: string) {
  // Banner 3 de la portada (el tercero del carrusel).
  const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" }, select: { id: true, config: true } });
  const hero = sections.find((x) => (x.config as { layout?: string } | null)?.layout === "hero");
  if (hero) {
    const config = hero.config as { items?: Record<string, unknown>[] } & Record<string, unknown>;
    const items = [...(config.items ?? [])];
    if (items[2]) {
      items[2] = { ...items[2], imageUrl: vocUrl("banner-3-series.jpg"), title: "Series de 6 postales", text: "", buttonText: "", link: "/coleccion/series-de-6" };
      await prisma.storefrontSection.update({ where: { id: hero.id }, data: { config: { ...config, items } as Prisma.InputJsonValue } });
    }
  }

  const setGallery = async (productId: string, position: number, url: string) => {
    const image = await prisma.productImage.findFirst({ where: { productId, position }, select: { id: true } });
    if (!image) return;
    await prisma.productImage.update({ where: { id: image.id }, data: { url } });
    if (position === 0) await prisma.product.update({ where: { id: productId }, data: { imageUrl: url } });
  };
  const setVariant = async (variantId: string, index: number, url: string) => {
    const variant = await prisma.productVariant.findUnique({ where: { id: variantId }, select: { images: true } });
    if (!variant || variant.images.length <= index) return;
    const images = [...variant.images];
    images[index] = url;
    await prisma.productVariant.update({ where: { id: variantId }, data: { images, ...(index === 0 ? { imageUrl: url } : {}) } });
  };

  // Vírgenes de Colombia: 5 fotos «Qué incluye» de las series y 15 de los surtidos.
  for (const letter of ["A", "B", "C", "D", "E"]) {
    const kit = await prisma.product.findFirst({ where: { brandId, externalId: `lpv-VIR-${letter}-KIT` }, select: { id: true } });
    if (kit) await setGallery(kit.id, 1, vocUrl(`vir/VIR-${letter}-SERIE-2.png`));
    const pack = await prisma.product.findFirst({ where: { brandId, externalId: `lpv-VIR-${letter}-PACK` }, select: { id: true, variants: { select: { id: true, sku: true } } } });
    if (!pack) continue;
    for (const tier of SMC_TIERS) {
      const url = vocUrl(`vir/VIR-${letter}-${tier.code.replace("P", "S")}.png`);
      const variant = pack.variants.find((v) => v.sku === `VIR-${letter}-${tier.code}`);
      if (variant) await setVariant(variant.id, 0, url);
      if (tier.code === "P36") await setGallery(pack.id, 0, url);
    }
  }

  // Santa Marta Clásica: la foto 2 «Qué incluye» de cada surtido, estilos A, B y C.
  for (const letter of ["A", "B", "C"]) {
    const pack = await prisma.product.findFirst({ where: { brandId, externalId: `lpv-SMC-${letter}-PACK` }, select: { id: true, variants: { select: { id: true, sku: true } } } });
    if (!pack) continue;
    for (const tier of SMC_TIERS) {
      const url = vocUrl(`smc/La Palmera Viajera - SMC-${letter} pack ${tier.file} foto 2 Qué incluye.jpg`);
      const variant = pack.variants.find((v) => v.sku === `SMC-${letter}-${tier.code}`);
      if (variant) await setVariant(variant.id, 1, url);
      if (tier.code === "P36") await setGallery(pack.id, 1, url);
    }
  }
}

/// 2026-12-19: los surtidos mayoristas por número y más cortos. El nivel pasa
/// de «Starter · 36 postales (6 unidades de cada una de las 6 referencias)» a
/// «Surtido de 36 (6 de cada diseño)»; la opción se llama «Tamaño»; el título
/// del producto deja de repetir «Surtido mayorista de postales» (la tarjeta lo
/// trae como etiqueta arriba). Las descripciones se vuelven a generar.
export async function applyPalmeraSurtidosPorNumero(brandId: string, collections: { prefix: string; name: string; designs?: string[] }[]) {
  const packs = await prisma.product.findMany({
    where: { brandId, externalId: { startsWith: "lpv-" }, OR: [{ externalId: { endsWith: "-PACK" } }, { externalId: "lpv-pack-mayorista" }] },
    select: { id: true, name: true, optionNames: true, variants: { select: { id: true, option1Value: true } } },
  });
  for (const p of packs) {
    const name = p.name.replace(/^(Surtido|Pack) mayorista( de postales)? · /, "");
    const optionNames = p.optionNames.map((n, i) => (i === 0 && /^(pack|surtido)$/i.test(n) ? "Tamaño" : n));
    if (name !== p.name || optionNames.join("|") !== p.optionNames.join("|")) await prisma.product.update({ where: { id: p.id }, data: { name, optionNames } });
    for (const v of p.variants) {
      const m = /(\d+) postales \((\d+) unidades de cada una de las 6 referencias\)/.exec(v.option1Value ?? "");
      if (m) await prisma.productVariant.update({ where: { id: v.id }, data: { option1Value: `Surtido de ${m[1]} (${m[2]} de cada diseño)` } });
    }
  }
  await applyPalmeraDescripciones(brandId, collections);
}

/// 2026-12-20: las fotos de apoyo de Vírgenes de Colombia (rama fotos-vir-canva,
/// carpeta fotos-vir/) llegaron después. Se agregan al final de lo que ya hay:
/// cada postal (de 1 a 6 fotos), cada serie (de 4 a 11) y cada tamaño de surtido
/// (de 1 a 10, también en la galería del producto). Solo si todavía tienen las
/// fotos de antes, así que se puede repetir sin duplicar. El copiado a
/// Marcolini lo hace el paso de fotos.
export async function applyPalmeraFotosApoyoVirgenes(brandId: string, spec: { photos?: Record<string, string[]>; listingPhotos?: Record<string, string[]> }) {
  const append = async (productId: string, current: number, urls: string[]) => {
    if (urls.length === 0) return;
    await prisma.productImage.createMany({ data: urls.map((url, i) => ({ productId, url, position: current + i })) });
  };
  for (const [code, urls] of Object.entries(spec.photos ?? {})) {
    const p = await prisma.product.findFirst({ where: { brandId, externalId: `lpv-VIR-${code}` }, select: { id: true, _count: { select: { images: true } } } });
    if (p && p._count.images === 1) await append(p.id, 1, urls.slice(1));
  }
  for (const letter of ["A", "B", "C", "D", "E"]) {
    const kit = await prisma.product.findFirst({ where: { brandId, externalId: `lpv-VIR-${letter}-KIT` }, select: { id: true, _count: { select: { images: true } } } });
    const kitUrls = spec.listingPhotos?.[`${letter}-KIT`] ?? [];
    if (kit && kit._count.images === 4) await append(kit.id, 4, kitUrls.slice(4));
    const pack = await prisma.product.findFirst({ where: { brandId, externalId: `lpv-VIR-${letter}-PACK` }, select: { id: true, _count: { select: { images: true } }, variants: { select: { id: true, sku: true, images: true } } } });
    if (!pack) continue;
    for (const tier of ["P36", "P72", "P144"]) {
      const urls = spec.listingPhotos?.[`${letter}-${tier}`] ?? [];
      const variant = pack.variants.find((v) => v.sku === `VIR-${letter}-${tier}`);
      if (variant && variant.images.length === 1) await prisma.productVariant.update({ where: { id: variant.id }, data: { images: [...variant.images, ...urls.slice(1)] } });
      if (tier === "P36" && pack._count.images === 1) await append(pack.id, 1, urls.slice(1));
    }
  }
}

/// 2026-12-20: la «pared de postales» (la foto con las 6 postales colgadas) es
/// solo del estilo Óleo, pero estaba también en las series y los surtidos de
/// los otros estilos y mostraba postales de otro estilo. Se quita de B, C, D
/// y E (el estilo A la conserva). Solo se toca lo que todavía tiene la
/// cantidad de fotos de antes (serie: 11 con la pared en el lugar 5; surtido:
/// 10 con la pared en el lugar 4), así que no se repite ni pisa fotos nuevas.
export async function applyPalmeraSinParedEnOtrosEstilos(brandId: string, prefixes: string[]) {
  let removed = 0;
  for (const prefix of prefixes) {
    for (const letter of ["B", "C", "D", "E"]) {
      const kit = await prisma.product.findFirst({ where: { brandId, externalId: `lpv-${prefix}-${letter}-KIT` }, select: { id: true } });
      const pack = await prisma.product.findFirst({ where: { brandId, externalId: `lpv-${prefix}-${letter}-PACK` }, select: { id: true, variants: { select: { id: true, images: true } } } });
      for (const [product, wallAt, total] of [[kit, 4, 11], [pack, 3, 10]] as const) {
        if (!product) continue;
        const images = await prisma.productImage.findMany({ where: { productId: product.id }, orderBy: { position: "asc" }, select: { id: true } });
        if (images.length !== total) continue;
        await prisma.$transaction([
          prisma.productImage.delete({ where: { id: images[wallAt].id } }),
          ...images.slice(wallAt + 1).map((img, i) => prisma.productImage.update({ where: { id: img.id }, data: { position: wallAt + i } })),
        ]);
        removed++;
      }
      for (const variant of pack?.variants ?? []) {
        if (variant.images.length !== 10) continue;
        await prisma.productVariant.update({ where: { id: variant.id }, data: { images: variant.images.filter((_, i) => i !== 3) } });
        removed++;
      }
    }
  }
  return removed;
}

/// 2026-12-20: se retira una colección completa de la tienda (pedido: Fiestas y
/// peregrinaciones, FPP): sus postales sueltas, series y surtidos, la colección y
/// su lugar en el menú. Un producto que ya tuvo pedidos no se borra: queda oculto
/// (borrador y sin venta) para no perder el historial. No se repite.
export async function applyPalmeraQuitarColeccion(brandId: string, prefix: string, slug: string) {
  const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: `lpv-${prefix}-` } }, select: { id: true, sku: true } });
  let deleted = 0;
  let hidden = 0;
  for (const product of products) {
    if ((await prisma.storeOrderItem.count({ where: { productId: product.id } })) === 0) {
      await prisma.product.delete({ where: { id: product.id } });
      deleted++;
    } else {
      await prisma.product.update({ where: { id: product.id }, data: { status: "DRAFT", available: false, sku: product.sku?.endsWith("-retirado") ? product.sku : `${product.sku ?? product.id}-retirado` } });
      hidden++;
    }
  }
  const collection = await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug } }, select: { id: true } });
  if (collection) await prisma.brandCollection.delete({ where: { id: collection.id } });
  const menu = await prisma.storefrontMenuItem.deleteMany({ where: { brandId, url: `/coleccion/${slug}` } });
  return { deleted, hidden, collection: collection ? 1 : 0, menu: menu.count };
}

/// 2026-12-21: «Todas las postales» es solo de postales sueltas. Las series (y los productos únicos
/// viejos de serie y surtido) salen de esa colección; siguen en la suya y en «Series de 6».
export async function applyPalmeraTodasSoloSueltas(brandId: string) {
  const todas = await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug: "todas-las-postales" } }, select: { id: true } });
  if (!todas) return 0;
  const removed = await prisma.productBrandCollection.deleteMany({
    where: {
      collectionId: todas.id,
      product: { OR: [{ externalId: { endsWith: "-KIT" } }, { externalId: { in: ["lpv-kit-6", "lpv-pack-mayorista"] } }] },
    },
  });
  return removed.count;
}

/// 2026-12-29: la foto de la ventana de bienvenida (10 %) seguía enlazada a Vercel Blob, que está pausado, y salía
/// rota. Se vuelve a enlazar a su origen (la foto de GitHub) y el copiado normal la sube a Cloudflare R2.
/// Devuelve cuántas configuraciones del tema se corrigieron.
export async function applyPalmeraPopupFoto(brandId: string): Promise<number> {
  const theme = await prisma.brandTheme.findUnique({ where: { brandId } });
  if (!theme) return 0;
  let fixed = 0;
  for (const key of ["draftConfig", "publishedConfig"] as const) {
    if (!theme[key]) continue;
    const parsed = parseThemeConfig(theme[key]);
    if (!/\.blob\.vercel-storage\.com/i.test(parsed.popup.imageUrl ?? "")) continue;
    const config = { ...parsed, popup: { ...parsed.popup, imageUrl: `${HOME_RAW}/bienvenida.jpg` } } as unknown as Prisma.InputJsonValue;
    await prisma.brandTheme.update({ where: { brandId }, data: { [key]: config } });
    fixed++;
  }
  return fixed;
}

/// 2026-12-29: zona de envío para destinos especiales (San Andrés, Amazonas, Guainía, Vaupés, Vichada y Putumayo):
/// $30.000 fijos y sin envío gratis, para no perder plata en pedidos a esos lugares. El monto es provisional: se
/// corrige en Tienda → Envíos cuando se cotice en Envia. Si ya existe una zona con ese nombre no se toca.
export const PALMERA_ZONA_ESPECIAL = "Destinos especiales";
export async function applyPalmeraZonaDestinosEspeciales(brandId: string): Promise<boolean> {
  const exists = await prisma.shippingZone.findFirst({ where: { brandId, name: PALMERA_ZONA_ESPECIAL }, select: { id: true } });
  if (exists) return false;
  await createShippingZone(brandId, {
    name: PALMERA_ZONA_ESPECIAL,
    regions: ["San Andrés y Providencia", "Amazonas", "Guainía", "Vaupés", "Vichada", "Putumayo"],
    rates: [{ name: "Envío a destinos especiales", price: 30000, condition: "NONE" }],
  });
  return true;
}

/// 2026-12-29: envío nacional de $15.000 a $18.000 (Envia cobra unos $16.200 por 1 kg; el resto cubre empaque y
/// margen). Solo se cambia la tarifa estándar que todavía vale $15.000 de la zona «Resto de Colombia»: lo que la
/// marca ya hubiera editado a mano no se pisa, y el envío gratis por monto no se toca.
export async function applyPalmeraEnvioNacional(brandId: string): Promise<number> {
  const result = await prisma.shippingZoneRate.updateMany({
    where: { price: 15000, condition: "NONE", pendingPrice: false, zone: { brandId, regions: { has: "*" } } },
    data: { price: 18000 },
  });
  return result.count;
}

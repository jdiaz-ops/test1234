import { prisma } from "@/lib/prisma";
import { parseThemeConfig } from "@/lib/brand-theme";
import type { Prisma } from "@prisma/client";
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
    await createStorefrontMenuItem(brandId, { label: MENU_ROOTS.temas, url: "#" });
    await createStorefrontMenuItem(brandId, { label: "Todas las postales", url: "/coleccion/todas-las-postales" });
    await createStorefrontMenuItem(brandId, { label: "Kits de 6", url: "/coleccion/kits-de-6" });
    await createStorefrontMenuItem(brandId, { label: "Mayoristas", url: "/pagina/mayoristas" });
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

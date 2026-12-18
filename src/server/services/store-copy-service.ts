import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DEFAULT_THEME_CONFIG, parseThemeConfig, type ThemeConfig } from "@/lib/brand-theme";
import { DEFAULT_SECTION_CONFIG, SECTION_TYPES } from "@/lib/storefront-sections";

/// Una tienda nueva "como" otra (pedido del 2026-12-18: La Palmera Viajera
/// como H la Cosedora). Copia el DISEÑO y la ESTRUCTURA, no el contenido
/// ni nada que sea de la marca de origen:
///
/// - Se copia: colores, tipografía, encabezado, listado y ficha de producto,
///   carrito, navegación del celular y el orden y las secciones de la
///   página de inicio (con su contenido en blanco).
/// - No se copia: productos, colecciones, pedidos, clientes, logo, textos,
///   banners, menú, páginas y políticas, zonas y tarifas de envío, llaves
///   de pago, conexiones (Envia, Dataico) ni dominio. Todo eso es de cada
///   marca; la nueva lo llena en su panel.
///
/// Las funciones que se prenden por tienda (guías con Envia, Dataico,
/// inventario por archivo) viven en lib/features.ts, por el link de la
/// tienda, no acá.

export class StoreCopyError extends Error {}

/// El tema de origen sin lo que es propio de esa marca: textos y links de
/// la barra de anuncios, del pie y de la ficha, sellos, pop-up y CSS libre.
export function neutralTheme(source: ThemeConfig): ThemeConfig {
  return parseThemeConfig({
    ...source,
    announcementBar: { ...source.announcementBar, enabled: false, messages: [] },
    footer: { ...source.footer, aboutUs: DEFAULT_THEME_CONFIG.footer.aboutUs, seals: [] },
    productDetail: { ...source.productDetail, purchaseInfo: DEFAULT_THEME_CONFIG.productDetail.purchaseInfo },
    popup: DEFAULT_THEME_CONFIG.popup,
    customCss: "",
  });
}

export async function copyStoreSetup(sourceBrandId: string, targetBrandId: string) {
  if (sourceBrandId === targetBrandId) throw new StoreCopyError("La tienda de origen y la nueva son la misma.");

  const [source, theme, sections] = await Promise.all([
    prisma.brandProfile.findUnique({ where: { id: sourceBrandId }, select: { id: true, photoShape: true } }),
    prisma.brandTheme.findUnique({ where: { brandId: sourceBrandId } }),
    prisma.storefrontSection.findMany({ where: { brandId: sourceBrandId }, orderBy: { position: "asc" } }),
  ]);
  if (!source) throw new StoreCopyError("No se encontró la tienda que se quiere copiar.");

  // Lo que ve el comprador en la tienda de origen: lo publicado, si lo hay.
  const copied = neutralTheme(parseThemeConfig(theme?.publishedConfig ?? theme?.draftConfig ?? {}));
  const config = copied as unknown as Prisma.InputJsonValue;

  await prisma.$transaction([
    prisma.brandTheme.upsert({
      where: { brandId: targetBrandId },
      create: { brandId: targetBrandId, draftConfig: config, publishedConfig: config, publishedAt: new Date() },
      update: { draftConfig: config, publishedConfig: config, publishedAt: new Date() },
    }),
    // La página de inicio con las mismas secciones, en el mismo orden y
    // con su contenido en blanco (los productos y colecciones que
    // mostraban eran de la otra marca).
    prisma.storefrontSection.deleteMany({ where: { brandId: targetBrandId } }),
    prisma.storefrontSection.createMany({
      data: sections
        .filter((s) => (SECTION_TYPES as readonly string[]).includes(s.type))
        .map((s, position) => ({
          brandId: targetBrandId,
          type: s.type,
          enabled: s.enabled,
          position,
          config: DEFAULT_SECTION_CONFIG[s.type as (typeof SECTION_TYPES)[number]] as Prisma.InputJsonValue,
        })),
    }),
  ]);

  return { sections: sections.length };
}

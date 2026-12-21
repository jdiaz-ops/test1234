import { prisma } from "@/lib/prisma";
import { DESTINOS } from "@/lib/palmera-destinos";
import { createManualProduct } from "@/server/services/brand-store-product-service";
import { isExternalImageUrl } from "@/server/services/image-rehost-service";
import { syncBundleStock } from "@/server/services/bundle-service";
import { postalExternalId, seriesCollection, collectionBySlug } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { NEW_COLLECTIONS } from "@/server/services/store-presets/lapalmeraviajera-colecciones";

/// Series por destino (pedido del 2026-12-21): una serie de 6 postales de Cartagena y otra de Bogotá,
/// con un diseño de cada colección del lugar. Solo en los estilos A Óleo, B Serigrafía y C Minimal de
/// línea, que son iguales en todas las colecciones (D y E cambian de una colección a otra y no se
/// pueden mezclar). Cada serie lleva las 6 postales como componentes: el inventario sale de ellas.
export const DESTINATION_SERIES = [
  {
    slug: "cartagena",
    picks: [["CTG", 1], ["CTG", 2], ["SAC", 1], ["PTA", 1], ["CTG", 5], ["SAC", 6]],
  },
  {
    slug: "bogota",
    picks: [["BOG", 1], ["BOG", 3], ["BOG", 5], ["SAO", 3], ["PTB", 6], ["BOG", 6]],
  },
] as const;

export const DESTINATION_SERIES_STYLES = [
  { letter: "A", name: "Óleo", look: "pintadas al óleo, con colores profundos y mucha luz" },
  { letter: "B", name: "Serigrafía", look: "en serigrafía, con colores planos y mucho carácter" },
  { letter: "C", name: "Minimal de línea", look: "en línea fina, limpias y minimalistas" },
] as const;

const slugify = (text: string) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export const destinationSeriesExternalId = (slug: string, letter: string) => `lpv-destino-${slug}-${letter}-KIT`;

const designName = (prefix: string, n: number) => NEW_COLLECTIONS.find((c) => c.prefix === prefix)?.designs[n - 1] ?? `${prefix}-${n}`;

/// Crea las series de un destino cuando sus 18 postales (6 por estilo) ya están a la venta y con sus
/// fotos en nuestro almacenamiento. Devuelve cuántas creó, o null si todavía falta alguna postal.
export async function publishDestinationSeries(brandId: string, slug: (typeof DESTINATION_SERIES)[number]["slug"]): Promise<number | null> {
  const dest = DESTINATION_SERIES.find((d) => d.slug === slug)!;
  const destName = DESTINOS[slug].nombre;
  const series = await seriesCollection(brandId);
  const all = await collectionBySlug(brandId, "todas-las-postales", "Todas las postales", "");

  // Las 18 postales: a la venta y con la foto ya copiada.
  const postals = new Map<string, { id: string; imageUrl: string | null }>();
  for (const style of DESTINATION_SERIES_STYLES) {
    for (const [prefix, n] of dest.picks) {
      const externalId = postalExternalId(prefix, style.letter, n);
      const found = await prisma.product.findFirst({ where: { brandId, externalId, status: "ACTIVE", available: true }, select: { id: true, imageUrl: true } });
      if (!found || !found.imageUrl || isExternalImageUrl(found.imageUrl)) return null;
      postals.set(externalId, found);
    }
  }

  let created = 0;
  for (const style of DESTINATION_SERIES_STYLES) {
    const externalId = destinationSeriesExternalId(slug, style.letter);
    if (await prisma.product.findFirst({ where: { brandId, externalId }, select: { id: true } })) continue;
    const parts = dest.picks.map(([prefix, n]) => ({ prefix, n, design: designName(prefix, n), postal: postals.get(postalExternalId(prefix, style.letter, n))! }));
    const name = `Serie de 6 postales · ${destName} · ${style.name}`;
    const designs = parts.map((p) => p.design);
    await createManualProduct(brandId, {
      externalId,
      name,
      slug: slugify(name),
      description: [
        `<p><strong>${destName} en seis postales.</strong> Una postal de cada lugar, ${style.look}: ${designs.slice(0, 5).join(", ")} y ${designs[5]}. Una postal de cada diseño, por $30.000 en vez de $36.000.</p>`,
        `<p>Postales de 10 × 15 cm en cartulina opalina mate, sueltas y sin fajilla ni marco, para guardar, enmarcar o regalar. Estilo ${style.name}.</p>`,
      ].join(""),
      largeDescription: true,
      price: 30000,
      compareAtPrice: 36000,
      sku: `${slug.toUpperCase().slice(0, 4)}-${style.letter}-KIT`,
      status: "ACTIVE",
      collectionIds: [series.id, all.id],
      images: parts.map((p) => p.postal.imageUrl!),
      attributes: { Tipo: "Serie", Estilo: style.name, Colección: destName, Destino: destName },
    });
    const product = await prisma.product.findFirstOrThrow({ where: { brandId, externalId }, select: { id: true } });
    await prisma.productBundleItem.createMany({
      data: parts.map((p) => ({ bundleProductId: product.id, bundleVariantId: null, componentProductId: p.postal.id, componentVariantId: null, quantity: 1 })),
    });
    await prisma.productDestination.createMany({ data: [{ brandId, productId: product.id, slug, name: destName, kind: DESTINOS[slug].tipo }], skipDuplicates: true });
    // Arriba en «Todas las postales», con las demás series.
    await prisma.productBrandCollection.createMany({ data: [{ productId: product.id, collectionId: all.id, position: 0 }], skipDuplicates: true });
    created++;
  }
  await syncBundleStock(prisma);
  return created;
}

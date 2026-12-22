import { isRetiredProduct } from "@/server/services/store-presets/lapalmeraviajera-retirar";
import { prisma } from "@/lib/prisma";
import { optimizeImageUpload } from "@/lib/image-optimize";
import { uploadFile } from "@/lib/file-upload";
import { downloadImage } from "@/server/services/shopify-design-import-service";
import { rehostImages } from "@/server/services/image-rehost-service";
import { listingPhotoIds } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { NEW_COLLECTIONS } from "@/server/services/store-presets/lapalmeraviajera-colecciones";
import {
  COLLECTION_WALL_PHOTO,
  LISTING_PHOTOS,
  LOGO_PHOTO,
  POSTAL_PHOTOS,
  driveImageUrl,
} from "@/server/services/store-presets/lapalmeraviajera-fotos";

/// Las fotos y el logo de La Palmera Viajera, desde las carpetas de Drive
/// (pedido del 2026-12-18). Se llama varias veces seguidas (el navegador
/// repite hasta que `remaining` sea 0): la primera deja las fotos
/// enlazadas a Drive y el logo subido; cada llamada copia unas pocas a
/// Marcolini (ver rehostImages), así cabe en el tiempo de una función.
/// Las carpetas de Drive tienen que estar compartidas «con el link».

const SLUG = "lapalmeraviajera";

/// El logo (palmera con círculo), también como ícono de la pestaña del
/// navegador (pedido del 2026-12-18: «cambia el favicon por el logo»).
async function ownLogo(brandId: string) {
  const brand = await prisma.brandProfile.findUniqueOrThrow({ where: { id: brandId }, select: { logoUrl: true, faviconUrl: true } });
  let logoUrl = brand.logoUrl;
  if (!logoUrl) {
    const file = await downloadImage(driveImageUrl(LOGO_PHOTO), "logo");
    logoUrl = await uploadFile(await optimizeImageUpload(file), `marcas/${brandId}/logo`);
  }
  await prisma.brandProfile.update({ where: { id: brandId }, data: { logoUrl, faviconUrl: brand.faviconUrl ?? logoUrl } });
}

/// Las fotos (ids de Drive) de un producto de la tienda, por su externalId:
/// la Colección 1 («lpv-A1») o una colección nueva («lpv-TYE-A1»); los kits y
/// packs llevan la pared de postales de su colección.
export function photosFor(externalId: string): string[] {
  const code = externalId.replace("lpv-", "");
  if (POSTAL_PHOTOS[code]) return POSTAL_PHOTOS[code];
  const listing = /^lpv-([A-Z]{2,4})-([A-E])-(KIT|P36|P72|P144)$/.exec(externalId);
  if (listing) {
    const [, prefix, letter, kind] = listing;
    if (prefix === "SMC") return LISTING_PHOTOS[`SMC-${letter}-${kind}`] ?? [];
    const spec = NEW_COLLECTIONS.find((c) => c.prefix === prefix);
    return spec ? listingPhotoIds(spec, letter, kind) : [];
  }
  if (externalId === "lpv-kit-6" || externalId === "lpv-pack-mayorista") return [COLLECTION_WALL_PHOTO];
  for (const spec of NEW_COLLECTIONS) {
    const prefix = `lpv-${spec.prefix}-`;
    if (!externalId.startsWith(prefix)) continue;
    const rest = externalId.slice(prefix.length);
    if (spec.photos?.[rest]) return spec.photos[rest];
    if ((rest === "kit" || rest === "pack") && spec.wall) return [spec.wall];
  }
  return [];
}

export async function importLaPalmeraPhotos(brandId: string, options: { skip?: string[]; limit?: number; concurrency?: number } = {}) {
  const brand = await prisma.brandProfile.findUniqueOrThrow({ where: { id: brandId }, select: { storefrontSlug: true } });
  if (brand.storefrontSlug !== SLUG) throw new Error("Esta plantilla es solo para la tienda lapalmeraviajera.");

  // 1) Las fotos de cada postal, en el orden de la ficha, enlazadas a Drive.
  const products = await prisma.product.findMany({
    where: { brandId, externalId: { startsWith: "lpv-" } },
    select: { id: true, externalId: true, imageUrl: true, _count: { select: { images: true } } },
  });
  for (const product of products) {
    if (product._count.images > 0) continue;
    const ids = photosFor(product.externalId);
    if (ids.length === 0) continue;
    const urls = ids.map(driveImageUrl);
    await prisma.$transaction([
      prisma.productImage.createMany({ data: urls.map((url, position) => ({ productId: product.id, url, position })) }),
      prisma.product.update({ where: { id: product.id }, data: { imageUrl: urls[0] } }),
    ]);
  }

  // 2) La colección con la pared de postales como imagen.
  await prisma.brandCollection.updateMany({
    where: { brandId, slug: "santa-marta-clasica", imageUrl: null },
    data: { imageUrl: driveImageUrl(COLLECTION_WALL_PHOTO) },
  });

  // 3) El logo, que también es el ícono de la pestaña.
  await ownLogo(brandId);

  // 4) Copiar unas pocas fotos a Marcolini.
  const result = await rehostImages(brandId, { limit: options.limit ?? 4, skip: options.skip, concurrency: options.concurrency });
  return { saved: result.saved.length, failed: result.failed.map((f) => f.url), remaining: result.remaining, storageDown: Boolean(result.storageDown) };
}

/// Publica las postales, el kit y los packs: los pone Activos con esa
/// cantidad en cada uno (inventario por diseño). Solo los que ya tienen sus
/// fotos copiadas a Marcolini: con una foto todavía en Drive (carpeta sin
/// compartir) la tienda mostraría la imagen rota.
export async function publishLaPalmeraProducts(brandId: string, stock: number | null) {
  const brand = await prisma.brandProfile.findUniqueOrThrow({ where: { id: brandId }, select: { storefrontSlug: true } });
  if (brand.storefrontSlug !== SLUG) throw new Error("Esta plantilla es solo para la tienda lapalmeraviajera.");
  // stock null: se publica sin tocar el inventario que ya tengan.
  if (stock != null && (!Number.isInteger(stock) || stock < 0 || stock > 100000)) throw new Error("Escribe una cantidad entre 0 y 100000.");

  const products = await prisma.product.findMany({
    where: {
      brandId,
      externalId: { startsWith: "lpv-" },
      // Los kits y packs de un solo producto con estilos (el sistema anterior) quedan ocultos.
      NOT: [{ externalId: { in: ["lpv-kit-6", "lpv-pack-mayorista"] } }, { externalId: { endsWith: "-kit" } }, { externalId: { endsWith: "-pack" } }],
      images: { some: {}, none: { url: { contains: "drive.google.com" } } },
    },
    select: { id: true, hasVariants: true, externalId: true, attributes: true },
  });
  // Lo retirado del catálogo (Navidad, estilo Grabado antiguo) no se vuelve a activar.
  const toPublish = products.filter((p) => !isRetiredProduct(p.externalId, p.attributes));
  const total = await prisma.product.count({
    where: { brandId, externalId: { startsWith: "lpv-" }, NOT: [{ externalId: { in: ["lpv-kit-6", "lpv-pack-mayorista"] } }, { externalId: { endsWith: "-kit" } }, { externalId: { endsWith: "-pack" } }] },
  });
  await prisma.$transaction(
    toPublish.flatMap((p) => [
      prisma.product.update({
        where: { id: p.id },
        data: { status: "ACTIVE", available: true, ...(p.hasVariants || stock == null ? {} : { stock }) },
      }),
      ...(p.hasVariants && stock != null ? [prisma.productVariant.updateMany({ where: { productId: p.id }, data: { stock } })] : []),
    ]),
  );
  return { published: toPublish.length, waitingForPhotos: total - toPublish.length };
}

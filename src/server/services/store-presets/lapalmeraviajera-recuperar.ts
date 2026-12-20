import { prisma } from "@/lib/prisma";
import { setPackPhotos, stylesOf } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { NEW_COLLECTIONS } from "@/server/services/store-presets/lapalmeraviajera-colecciones";
import { SMC_COLLECTION } from "@/server/services/store-presets/lapalmeraviajera-listings";
import { COLLECTION_WALL_PHOTO, driveImageUrl } from "@/server/services/store-presets/lapalmeraviajera-fotos";
import { applyPalmeraBanners, applyPalmeraImagenesVocabulario } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { photosFor } from "@/server/services/store-presets/lapalmeraviajera-photos";

/// 2026-12-20: Vercel Blob llegó al límite gratis y pausó el almacenamiento:
/// las fotos que ya estaban copiadas allí no se ven. Las fotos de origen
/// (GitHub y Drive) siguen intactas, así que se vuelven a enlazar a su origen
/// y el copiado normal las sube a Cloudflare R2.

export const isBlobUrl = (url: string | null | undefined) => Boolean(url && /\.blob\.vercel-storage\.com/i.test(url));

/// Cuántas imágenes de la tienda siguen apuntando a Vercel Blob.
export async function countBlobPhotos(brandId: string): Promise<number> {
  const [images, products, variants, collections] = await Promise.all([
    prisma.productImage.count({ where: { product: { brandId }, url: { contains: "blob.vercel-storage.com" } } }),
    prisma.product.count({ where: { brandId, imageUrl: { contains: "blob.vercel-storage.com" } } }),
    prisma.productVariant.count({ where: { product: { brandId }, imageUrl: { contains: "blob.vercel-storage.com" } } }),
    prisma.brandCollection.count({ where: { brandId, OR: [{ imageUrl: { contains: "blob.vercel-storage.com" } }, { bannerUrl: { contains: "blob.vercel-storage.com" } }] } }),
  ]);
  return images + products + variants + collections;
}

export async function recoverBlobPhotos(brandId: string) {
  // 1) Postales y series: la galería vuelve a sus fotos de origen.
  const products = await prisma.product.findMany({
    where: { brandId, externalId: { startsWith: "lpv-" } },
    select: { id: true, externalId: true, images: { select: { url: true } }, imageUrl: true },
  });
  for (const product of products) {
    const broken = product.images.some((i) => isBlobUrl(i.url)) || isBlobUrl(product.imageUrl);
    if (!broken) continue;
    const urls = photosFor(product.externalId).map(driveImageUrl);
    await prisma.$transaction([
      prisma.productImage.deleteMany({ where: { productId: product.id } }),
      ...(urls.length > 0 ? [prisma.productImage.createMany({ data: urls.map((url, position) => ({ productId: product.id, url, position })) })] : []),
      prisma.product.update({ where: { id: product.id }, data: { imageUrl: urls[0] ?? null } }),
    ]);
  }

  // 2) Surtidos: las fotos de cada opción se rehacen con setPackPhotos.
  const variants = await prisma.productVariant.findMany({
    where: { product: { brandId, externalId: { endsWith: "-PACK" } } },
    select: { id: true, imageUrl: true, images: true },
  });
  for (const v of variants) {
    if (isBlobUrl(v.imageUrl) || v.images.some(isBlobUrl)) {
      await prisma.productVariant.update({ where: { id: v.id }, data: { images: [], imageUrl: null } });
    }
  }
  for (const spec of [SMC_COLLECTION, ...NEW_COLLECTIONS]) {
    for (const style of stylesOf(spec)) await setPackPhotos(brandId, spec, style.letter);
  }

  // 3) Colecciones: la pared de postales; si no hay una, queda sin imagen.
  const collections = await prisma.brandCollection.findMany({ where: { brandId }, select: { id: true, slug: true, imageUrl: true, bannerUrl: true, bannerMobileUrl: true } });
  for (const c of collections) {
    if (!isBlobUrl(c.imageUrl) && !isBlobUrl(c.bannerUrl) && !isBlobUrl(c.bannerMobileUrl)) continue;
    const wall = c.slug === SMC_COLLECTION.slug ? COLLECTION_WALL_PHOTO : NEW_COLLECTIONS.find((s) => s.slug === c.slug)?.wall;
    await prisma.brandCollection.update({
      where: { id: c.id },
      data: {
        imageUrl: isBlobUrl(c.imageUrl) ? (wall ? driveImageUrl(wall) : null) : undefined,
        bannerUrl: isBlobUrl(c.bannerUrl) ? null : undefined,
        bannerMobileUrl: isBlobUrl(c.bannerMobileUrl) ? null : undefined,
      },
    });
  }

  // 4) Logo: se vuelve a bajar de Drive (importLaPalmeraPhotos lo hace si no hay logo).
  const brand = await prisma.brandProfile.findUniqueOrThrow({ where: { id: brandId }, select: { logoUrl: true, faviconUrl: true } });
  if (isBlobUrl(brand.logoUrl) || isBlobUrl(brand.faviconUrl)) {
    await prisma.brandProfile.update({
      where: { id: brandId },
      data: { logoUrl: isBlobUrl(brand.logoUrl) ? null : undefined, faviconUrl: isBlobUrl(brand.faviconUrl) ? null : undefined },
    });
  }

  // 5) Portada: banners y fotos del vocabulario, de nuevo desde GitHub.
  await applyPalmeraBanners(brandId);
  await applyPalmeraImagenesVocabulario(brandId);
}

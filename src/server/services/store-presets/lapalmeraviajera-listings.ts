import { prisma } from "@/lib/prisma";
import { orderCollection, publishStyleListings, setPackPhotos, type ListingCollection } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { LISTING_PHOTOS, SMC_WALL_PHOTO, driveImageUrl } from "@/server/services/store-presets/lapalmeraviajera-fotos";

/// Los kits y packs de la Colección 1, uno por estilo (pedido del 2026-12-18):
/// SMC-A-KIT, SMC-A-P36, SMC-A-P72 y SMC-A-P144 para el óleo, con sus 4 fotos
/// cada uno. Serigrafía (B) y minimal (C) se agregan cuando lleguen sus fotos.
export const SMC_COLLECTION: ListingCollection = {
  prefix: "SMC",
  name: "Santa Marta Clásica",
  slug: "santa-marta-clasica",
  wall: SMC_WALL_PHOTO,
  designs: ["El Morro", "Catedral Basílica de Santa Marta", "Centro Histórico de Santa Marta", "Quinta de San Pedro Alejandrino", "Bahía de Taganga", "Playa Blanca"],
  listingPhotos: Object.fromEntries(Object.entries(LISTING_PHOTOS).map(([key, ids]) => [key.replace("SMC-", ""), ids])),
};

/// Los estilos de la Colección 1 que ya tienen sus kits y packs con fotos.
const STYLES_WITH_LISTINGS = ["A", "B", "C"];

export async function applyPalmeraListings(brandId: string, options: { wall?: boolean } = {}) {
  let created = 0;
  for (const letter of STYLES_WITH_LISTINGS) created += await publishStyleListings(brandId, SMC_COLLECTION, letter);

  // El kit y el pack de un solo producto con estilos pasan a borrador: los
  // reemplazan los listados por estilo. No se borran (pueden tener pedidos).
  await prisma.product.updateMany({
    where: { brandId, externalId: { in: ["lpv-kit-6", "lpv-pack-mayorista"] } },
    data: { status: "DRAFT", available: false },
  });

  await orderCollection(brandId, "santa-marta-clasica");
  await orderCollection(brandId, "kits-de-6");
  await orderCollection(brandId, "mayoristas");
  await orderCollection(brandId, "todas-las-postales");
  // La pared de postales de la colección, versión nueva.
  // (solo una vez: después de copiada a Marcolini no se vuelve a enlazar a Drive)
  if (options.wall) await prisma.brandCollection.updateMany({ where: { brandId, slug: "santa-marta-clasica" }, data: { imageUrl: driveImageUrl(SMC_WALL_PHOTO) } });
  return created;
}



/// Las fotos exactas de cada opción de pack de la Colección 1 (paso 013).
export async function applyPalmeraPackFotos(brandId: string) {
  let changed = 0;
  for (const letter of STYLES_WITH_LISTINGS) if (await setPackPhotos(brandId, SMC_COLLECTION, letter)) changed++;
  return changed;
}

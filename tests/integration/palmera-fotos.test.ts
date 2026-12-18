import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/services/image-rehost-service", () => ({ rehostImages: vi.fn(async () => ({ saved: [], failed: [], remaining: 0 })) }));
vi.mock("@/server/services/shopify-design-import-service", () => ({ downloadImage: vi.fn(async () => new File([new Uint8Array([1])], "logo.png", { type: "image/png" })) }));
vi.mock("@/lib/image-optimize", () => ({ optimizeImageUpload: vi.fn(async (f: File) => f) }));
vi.mock("@/lib/file-upload", () => ({ uploadFile: vi.fn(async () => "https://blob.test/marcas/logo.png") }));

import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { applyLaPalmeraViajeraPreset, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { importLaPalmeraPhotos, publishLaPalmeraProducts } from "@/server/services/store-presets/lapalmeraviajera-photos";
import { POSTAL_PHOTOS } from "@/server/services/store-presets/lapalmeraviajera-fotos";
import { hasDb } from "./helpers";

describe("fotos de La Palmera Viajera", () => {
  it("el manifiesto tiene las 18 postales con 6 fotos cada una", () => {
    expect(Object.keys(POSTAL_PHOTOS)).toHaveLength(18);
    for (const ids of Object.values(POSTAL_PHOTOS)) {
      expect(ids).toHaveLength(6);
      expect(new Set(ids).size).toBe(6);
    }
  });

  it.skipIf(!hasDb)("enlaza las fotos en orden, sube el logo y publica con el inventario", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);

    const result = await importLaPalmeraPhotos(brandId);
    expect(result.remaining).toBe(0);
    const morro = await prisma.product.findFirstOrThrow({ where: { brandId, sku: "A1" }, include: { images: { orderBy: { position: "asc" } } } });
    expect(morro.images).toHaveLength(6);
    expect(morro.images[0].url).toContain(POSTAL_PHOTOS.A1[0]);
    expect(morro.imageUrl).toBe(morro.images[0].url);
    const profile = await prisma.brandProfile.findUniqueOrThrow({ where: { id: brandId } });
    expect(profile.logoUrl).toBe("https://blob.test/marcas/logo.png");
    expect(profile.faviconUrl).toBe(profile.logoUrl);
    expect((await prisma.brandCollection.findFirstOrThrow({ where: { brandId } })).imageUrl).toContain("drive.google.com");

    // Repetir no duplica las fotos.
    await importLaPalmeraPhotos(brandId);
    expect(await prisma.productImage.count({ where: { productId: morro.id } })).toBe(6);

    // Con las fotos todavía en Drive no se publica nada (saldrían rotas).
    expect(await publishLaPalmeraProducts(brandId, 25)).toEqual({ published: 0, waitingForPhotos: 20 });
    await prisma.productImage.updateMany({ where: { product: { brandId } }, data: { url: "https://blob.test/foto.jpg" } });

    // Publicar: activos y con inventario, también las variantes.
    const { published } = await publishLaPalmeraProducts(brandId, 25);
    expect(published).toBe(20);
    const after = await prisma.product.findFirstOrThrow({ where: { brandId, sku: "A1" } });
    expect([after.status, after.available, after.stock]).toEqual(["ACTIVE", true, 25]);
    const kit = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-kit-6" }, include: { variants: true } });
    expect(kit.status).toBe("ACTIVE");
    expect(kit.variants.every((v) => v.stock === 25)).toBe(true);
    await expect(publishLaPalmeraProducts(brandId, -1)).rejects.toThrow(/cantidad/);
  });
});

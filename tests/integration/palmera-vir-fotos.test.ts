import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/services/image-rehost-service", () => ({ rehostImages: vi.fn(async () => ({ saved: [], failed: [], remaining: 0 })) }));
vi.mock("@/server/services/shopify-design-import-service", () => ({ downloadImage: vi.fn(async () => new File([new Uint8Array([1])], "logo.png", { type: "image/png" })) }));
vi.mock("@/lib/image-optimize", () => ({ optimizeImageUpload: vi.fn(async (f: File) => f) }));
vi.mock("@/lib/file-upload", () => ({ uploadFile: vi.fn(async () => "https://blob.test/marcas/logo.png") }));

import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { applyLaPalmeraViajeraPreset, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { applyPalmeraAjustes } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { publishCollectionSpec, setPackPhotos, stylesOf } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { NEW_COLLECTIONS } from "@/server/services/store-presets/lapalmeraviajera-colecciones";
import { importLaPalmeraPhotos, publishLaPalmeraProducts } from "@/server/services/store-presets/lapalmeraviajera-photos";
import { hasDb } from "./helpers";

const vir = NEW_COLLECTIONS.find((c) => c.prefix === "VIR")!;
const fileOf = (url: string) => url.split("/fotos-vir/")[1];

describe("fotos de la Colección 12 (VIR)", () => {
  it("el manifiesto trae las 65 fotos, cada una con el nombre de su código", () => {
    const postales = Object.entries(vir.photos!);
    expect(postales).toHaveLength(30);
    for (const [code, urls] of postales) expect(urls.map(fileOf)).toEqual([`postales/VIR-${code}.png`]);
    const listings = Object.entries(vir.listingPhotos!);
    expect(listings).toHaveLength(20); // 5 kits + 15 packs
    for (const [key, urls] of listings) {
      const [letter, kind] = key.split("-");
      expect(urls.map(fileOf)).toEqual(kind === "KIT" ? [1, 2, 3, 4].map((n) => `VIR-${letter}-KIT-${n}.png`) : [`VIR-${letter}-${kind}.png`]);
    }
  });

  it.skipIf(!hasDb)("cada postal, kit y opción de pack recibe las fotos de su código y sale a la venta", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);

    // Como en producción: primero se crea sin fotos (borrador) y después llegan.
    const withoutPhotos = { ...vir, photos: undefined, listingPhotos: undefined };
    await publishCollectionSpec(brandId, withoutPhotos);
    expect(await prisma.productImage.count({ where: { product: { brandId, externalId: { startsWith: "lpv-VIR-" } } } })).toBe(0);

    await publishCollectionSpec(brandId, vir);
    for (const style of stylesOf(vir)) await setPackPhotos(brandId, vir, style.letter);
    await importLaPalmeraPhotos(brandId);

    // Postales: una foto, la de su código.
    const postales = await prisma.product.findMany({ where: { brandId, sku: { in: Object.keys(vir.photos!).map((c) => `VIR-${c}`) } }, include: { images: { orderBy: { position: "asc" } } } });
    expect(postales).toHaveLength(30);
    for (const p of postales) {
      expect(p.images.map((i) => fileOf(i.url))).toEqual([`postales/${p.sku}.png`]);
      expect(p.imageUrl).toBe(p.images[0].url);
    }
    // Kits: las 4 fotos en orden, y la portada es la primera.
    const kits = await prisma.product.findMany({ where: { brandId, sku: { endsWith: "-KIT" }, externalId: { startsWith: "lpv-VIR-" } }, include: { images: { orderBy: { position: "asc" } } } });
    expect(kits).toHaveLength(5);
    for (const k of kits) {
      expect(k.images.map((i) => fileOf(i.url))).toEqual([1, 2, 3, 4].map((n) => `${k.sku}-${n}.png`));
      expect(k.imageUrl).toBe(k.images[0].url);
    }
    // Packs: cada opción con su foto (la del Starter es también la del producto).
    const packs = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-VIR-", endsWith: "-PACK" } }, include: { images: true, variants: { orderBy: { position: "asc" } } } });
    expect(packs).toHaveLength(5);
    for (const pack of packs) {
      expect(pack.variants).toHaveLength(3);
      for (const v of pack.variants) {
        expect(v.images.map(fileOf)).toEqual([`${v.sku}.png`]);
        expect(fileOf(v.imageUrl!)).toBe(`${v.sku}.png`);
      }
      expect(pack.images.map((i) => fileOf(i.url))).toEqual([`${pack.variants[0].sku}.png`]);
    }
    // Ningún producto de la colección sin foto.
    expect(await prisma.product.count({ where: { brandId, externalId: { startsWith: "lpv-VIR-" }, images: { none: {} } } })).toBe(0);

    // Con las fotos ya copiadas a Marcolini, sale a la venta (todo: 30 + 5 + 5).
    await prisma.productImage.updateMany({ where: { product: { brandId } }, data: { url: "https://blob.test/foto.png" } });
    const { published } = await publishLaPalmeraProducts(brandId, null);
    expect(published).toBeGreaterThanOrEqual(40);
    expect(await prisma.product.count({ where: { brandId, externalId: { startsWith: "lpv-VIR-" }, status: "ACTIVE" } })).toBe(40);
  });
});

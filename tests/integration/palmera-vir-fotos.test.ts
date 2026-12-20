import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/services/image-rehost-service", () => ({ rehostImages: vi.fn(async () => ({ saved: [], failed: [], remaining: 0 })) }));
vi.mock("@/server/services/shopify-design-import-service", () => ({ downloadImage: vi.fn(async () => new File([new Uint8Array([1])], "logo.png", { type: "image/png" })) }));
vi.mock("@/lib/image-optimize", () => ({ optimizeImageUpload: vi.fn(async (f: File) => f) }));
vi.mock("@/lib/file-upload", () => ({ uploadFile: vi.fn(async () => "https://blob.test/marcas/logo.png") }));

import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { applyLaPalmeraViajeraPreset, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { applyPalmeraAjustes, applyPalmeraFotosApoyoVirgenes } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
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
    for (const [code, urls] of postales) {
      expect(urls).toHaveLength(6); // la postal + 5 fotos de apoyo (sin «Regalo»)
      expect(fileOf(urls[0])).toBe(`postales/VIR-${code}.png`);
      expect(decodeURIComponent(fileOf(urls[5]))).toBe(`1 Postales sueltas/VIR-${code}/VIR-${code} foto 5 Repisa.jpg`);
      expect(urls.join(" ")).not.toMatch(/Regalo/);
    }
    const listings = Object.entries(vir.listingPhotos!);
    expect(listings).toHaveLength(20); // 5 kits + 15 packs
    for (const [key, urls] of listings) {
      const [letter, kind] = key.split("-");
      const files = urls.map((u) => decodeURIComponent(fileOf(u)));
      // Serie: 4 fotos + pared + 6 portadas. Surtido: su imagen + frente y reverso y escritorio de la serie + pared + 6 portadas.
      expect(files.slice(0, kind === "KIT" ? 4 : 1)).toEqual(kind === "KIT" ? [1, 2, 3, 4].map((n) => `VIR-${letter}-SERIE-${n}.png`) : [`VIR-${letter}-${kind.replace("P", "S")}.png`]);
      // La pared de postales es del estilo Óleo (A): solo ahí va.
      expect(files).toHaveLength((kind === "KIT" ? 10 : 9) + (letter === "A" ? 1 : 0));
      expect(files.filter((f) => f.endsWith("pared de postales.jpg"))).toEqual(letter === "A" ? ["4 Pared de la coleccion/VIR-A pared de postales.jpg"] : []);
      expect(files.filter((f) => f.endsWith(" portada.jpg"))).toHaveLength(6);
    }
  });

  it.skipIf(!hasDb)("cada postal, kit y opción de pack recibe las fotos de su código y sale a la venta", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);

    // Como en producción: primero se crea sin fotos (borrador) y después llegan.
    const withoutPhotos = { ...vir, photos: undefined, listingPhotos: undefined, wall: undefined };
    await publishCollectionSpec(brandId, withoutPhotos);
    expect(await prisma.productImage.count({ where: { product: { brandId, externalId: { startsWith: "lpv-VIR-" } } } })).toBe(0);

    await publishCollectionSpec(brandId, vir);
    for (const style of stylesOf(vir)) await setPackPhotos(brandId, vir, style.letter);
    await importLaPalmeraPhotos(brandId);

    // Postales: la de su código y sus 5 fotos de apoyo.
    const postales = await prisma.product.findMany({ where: { brandId, sku: { in: Object.keys(vir.photos!).map((c) => `VIR-${c}`) } }, include: { images: { orderBy: { position: "asc" } } } });
    expect(postales).toHaveLength(30);
    for (const p of postales) {
      expect(p.images).toHaveLength(6);
      expect(fileOf(p.images[0].url)).toBe(`postales/${p.sku}.png`);
      expect(p.imageUrl).toBe(p.images[0].url);
    }
    // Kits: las 4 fotos en orden, y la portada es la primera.
    const kits = await prisma.product.findMany({ where: { brandId, sku: { endsWith: "-KIT" }, externalId: { startsWith: "lpv-VIR-" } }, include: { images: { orderBy: { position: "asc" } } } });
    expect(kits).toHaveLength(5);
    for (const k of kits) {
      expect(k.images).toHaveLength(k.sku === "VIR-A-KIT" ? 11 : 10);
      expect(k.images.slice(0, 4).map((i) => fileOf(i.url))).toEqual([1, 2, 3, 4].map((n) => `${k.sku!.replace("-KIT", "-SERIE")}-${n}.png`));
      expect(k.imageUrl).toBe(k.images[0].url);
    }
    // Packs: cada opción con su foto (la del Starter es también la del producto).
    const packs = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-VIR-", endsWith: "-PACK" } }, include: { images: { orderBy: { position: "asc" } }, variants: { orderBy: { position: "asc" } } } });
    expect(packs).toHaveLength(5);
    for (const pack of packs) {
      expect(pack.variants).toHaveLength(3);
      for (const v of pack.variants) {
        expect(v.images).toHaveLength(pack.externalId === "lpv-VIR-A-PACK" ? 10 : 9);
        expect(fileOf(v.images[0])).toBe(`${v.sku!.replace("-P", "-S")}.png`);
        expect(fileOf(v.imageUrl!)).toBe(`${v.sku!.replace("-P", "-S")}.png`);
      }
      expect(pack.images).toHaveLength(pack.externalId === "lpv-VIR-A-PACK" ? 10 : 9);
      expect(fileOf(pack.images[0].url)).toBe(`${pack.variants[0].sku!.replace("-P", "-S")}.png`);
    }
    // Ningún producto de la colección sin foto.
    expect(await prisma.product.count({ where: { brandId, externalId: { startsWith: "lpv-VIR-" }, images: { none: {} } } })).toBe(0);

    // Con las fotos ya copiadas a Marcolini, sale a la venta (todo: 30 + 5 + 5).
    await prisma.productImage.updateMany({ where: { product: { brandId } }, data: { url: "https://blob.test/foto.png" } });
    const { published } = await publishLaPalmeraProducts(brandId, null);
    expect(published).toBeGreaterThanOrEqual(40);
    expect(await prisma.product.count({ where: { brandId, externalId: { startsWith: "lpv-VIR-" }, status: "ACTIVE" } })).toBe(40);
  });

  it.skipIf(!hasDb)("las fotos de apoyo se agregan a lo que ya estaba publicado (postal 1→6, serie 4→10, surtido 1→9) sin duplicar", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    // Como estaba en producción antes de llegar las fotos de apoyo.
    const antes = {
      ...vir,
      photos: Object.fromEntries(Object.entries(vir.photos!).map(([c, u]) => [c, u.slice(0, 1)])),
      listingPhotos: Object.fromEntries(Object.entries(vir.listingPhotos!).map(([k, u]) => [k, u.slice(0, k.endsWith("KIT") ? 4 : 1)])),
    };
    await publishCollectionSpec(brandId, antes);
    for (const p of await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-VIR-" }, sku: { in: Object.keys(vir.photos!).map((c) => `VIR-${c}`) } } })) {
      await prisma.productImage.create({ data: { productId: p.id, url: antes.photos[p.sku!.replace("VIR-", "")][0], position: 0 } });
    }
    await applyPalmeraFotosApoyoVirgenes(brandId, vir);
    await applyPalmeraFotosApoyoVirgenes(brandId, vir);
    const count = (where: object) => prisma.productImage.count({ where: { product: { brandId, ...where } } });
    expect(await count({ sku: "VIR-C4" })).toBe(6);
    expect(await count({ externalId: "lpv-VIR-C-KIT" })).toBe(10);
    expect(await count({ externalId: "lpv-VIR-C-PACK" })).toBe(9);
    const pack = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-VIR-C-PACK" }, include: { variants: { orderBy: { position: "asc" } } } });
    expect(pack.variants.map((v) => v.images.length)).toEqual([9, 9, 9]);
    expect(decodeURIComponent(pack.variants[2].images[0])).toContain("VIR-C-S144.png");
    const orden = (await prisma.productImage.findMany({ where: { product: { brandId, sku: "VIR-C4" } }, orderBy: { position: "asc" } })).map((i) => decodeURIComponent(i.url));
    expect(orden[0]).toContain("postales/VIR-C4.png");
    expect(orden[5]).toContain("foto 5 Repisa.jpg");
  });
});

import { describe, expect, it } from "vitest";
import path from "node:path";
import { rm } from "node:fs/promises";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { createManualProduct, updateManualProduct } from "@/server/services/brand-store-product-service";
import { hasDb } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

describe.skipIf(!hasDb)("fotos propias de cada variante", () => {
  it("se guardan, se conservan al editar el producto y se copian a Marcolini", async () => {
    const { rehostImages } = await import("@/server/services/image-rehost-service");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "galeria-variantes" } });
    const user = await createBrandManually({ companyName: "Galería de variantes", storefrontSlug: "galeria-variantes" });
    const brandId = user.brandProfile!.id;
    const variants = [
      { option1Value: "Starter · 36 postales", option2Value: null, option3Value: null, price: 90000, sku: "X-P36", stock: 5, images: ["https://fotos.test/a1.png", "https://fotos.test/a2.png"] },
      { option1Value: "Tienda · 72 postales", option2Value: null, option3Value: null, price: 165600, sku: "X-P72", stock: 5, images: ["https://fotos.test/b1.png"] },
    ];
    const created = await createManualProduct(brandId, { name: "Pack", slug: "pack-x", price: 90000, hasVariants: true, optionNames: ["Pack"], variants });
    const read = () => prisma.productVariant.findMany({ where: { productId: created.id }, orderBy: { position: "asc" } });
    expect((await read()).map((v) => v.images.length)).toEqual([2, 1]);

    // Editar el producto sin mandar las fotos de las variantes no las borra.
    await updateManualProduct(brandId, created.id, { name: "Pack", slug: "pack-x", price: 90000, hasVariants: true, optionNames: ["Pack"], variants: variants.map(({ images, ...v }) => (void images, v)) });
    expect((await read()).map((v) => v.images.length)).toEqual([2, 1]);

    const fakeFetch = async () => new Response(PNG, { status: 200, headers: { "content-type": "image/png" } });
    const result = await rehostImages(brandId, { limit: 10, concurrency: 3 }, fakeFetch);
    expect(result.saved).toHaveLength(3);
    const after = await read();
    expect(after.flatMap((v) => v.images).every((u) => u.startsWith("/uploads/marcas/"))).toBe(true);
    for (const s of result.saved) await rm(path.join(process.cwd(), "public", s.newUrl), { force: true });
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "galeria-variantes" } });
  });
});

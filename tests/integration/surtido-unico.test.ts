import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { createManualProduct } from "@/server/services/brand-store-product-service";
import { applyPalmeraSurtidoUnico } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { hasDb } from "./helpers";

describe.skipIf(!hasDb)("surtido mayorista único", () => {
  it("deja solo el tamaño de 36 y no se repite", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "surtido-unico-test" } });
    const user = await createBrandManually({ companyName: "Surtido Test", storefrontSlug: "surtido-unico-test" });
    const brandId = user.brandProfile!.id;
    await createManualProduct(brandId, {
      externalId: "lpv-VIR-A-PACK", name: "Vírgenes · Óleo", slug: "pack-vir", price: 90000, status: "ACTIVE", images: ["https://pub-x.r2.dev/p.webp"], hasVariants: true, optionNames: ["Tamaño"],
      variants: [
        { option1Value: "Surtido de 36 (6 de cada diseño)", option2Value: null, option3Value: null, sku: "VIR-A-P36", price: 90000, stock: 5 },
        { option1Value: "Surtido de 72 (12 de cada diseño)", option2Value: null, option3Value: null, sku: "VIR-A-P72", price: 165600, stock: 5 },
        { option1Value: "Surtido de 144 (24 de cada diseño)", option2Value: null, option3Value: null, sku: "VIR-A-P144", price: 302400, stock: 5 },
      ],
    });
    const pack = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-VIR-A-PACK" } });
    expect(await applyPalmeraSurtidoUnico(brandId)).toBe(2);
    const left = await prisma.productVariant.findMany({ where: { productId: pack.id } });
    expect(left.map((v) => v.sku)).toEqual(["VIR-A-P36"]);
    expect(await applyPalmeraSurtidoUnico(brandId)).toBe(0);
  });
});

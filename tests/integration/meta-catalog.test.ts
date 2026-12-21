import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { createManualProduct } from "@/server/services/brand-store-product-service";
import { createBrandCollection } from "@/server/services/brand-collection-service";
import { getMetaCatalog } from "@/server/services/meta-catalog-service";
import { buildMetaCatalogXml, plainText } from "@/lib/meta-catalog";
import { hasDb } from "./helpers";

describe("catálogo de Meta", () => {
  it("el texto de la descripción sale sin HTML", () => {
    expect(plainText("<p>Hola &amp; <strong>chao</strong></p><ul><li>uno</li><li>dos</li></ul>")).toBe("Hola & chao uno dos");
  });

  it.skipIf(!hasDb)("un artículo por postal y por opción, con precio tachado, sin los mayoristas ni los productos sin foto", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "meta-catalogo" } });
    const user = await createBrandManually({ companyName: "Tienda & Meta", storefrontSlug: "meta-catalogo" });
    const brandId = user.brandProfile!.id;
    const mayoristas = await createBrandCollection(brandId, { name: "Mayoristas", description: "" });
    const base = { status: "ACTIVE" as const, images: ["https://fotos.test/a.png", "https://fotos.test/b.png"] };

    await createManualProduct(brandId, { ...base, name: "Postal El Morro", slug: "postal-el-morro", price: 6000, sku: "SMC-A1", stock: 100 });
    await createManualProduct(brandId, { ...base, name: "Kit de 6", slug: "kit", price: 30000, compareAtPrice: 36000, sku: "SMC-A-KIT", stock: 0 });
    await createManualProduct(brandId, { name: "Sin foto", slug: "sin-foto", price: 1000, status: "ACTIVE" });
    await createManualProduct(brandId, { ...base, name: "Borrador", slug: "borrador", price: 1000, status: "DRAFT" });
    await createManualProduct(brandId, { ...base, name: "Pack", slug: "pack", price: 90000, hasVariants: true, optionNames: ["Pack"], collectionIds: [mayoristas.id], sku: "SMC-A-PACK", variants: [{ option1Value: "Starter · 36 postales", option2Value: null, option3Value: null, price: 90000, sku: "SMC-A-P36", stock: 5 }] });
    await createManualProduct(brandId, {
      ...base,
      name: "Estampas",
      slug: "estampas",
      price: 10000,
      hasVariants: true,
      optionNames: ["Tamaño"],
      sku: "EST",
      variants: [
        { option1Value: "Chica", option2Value: null, option3Value: null, price: 10000, sku: "EST-S", stock: 3, images: ["https://fotos.test/chica.png"] },
        { option1Value: "Grande", option2Value: null, option3Value: null, price: 15000, sku: "EST-L", stock: 0 },
      ],
    });

    const catalog = (await getMetaCatalog("meta-catalogo"))!;
    expect(catalog.items.map((i) => i.mpn)).toEqual(["SMC-A1", "SMC-A-KIT", "EST-S", "EST-L"]);
    // El id es el que manda el píxel: el del producto, o el de la opción.
    const sale = await prisma.product.findFirstOrThrow({ where: { brandId, sku: "SMC-A1" } });
    expect(catalog.items[0].id).toBe(sale.id);
    const optionIds = (await prisma.productVariant.findMany({ where: { product: { brandId }, sku: { in: ["EST-S", "EST-L"] } } })).map((v) => v.id).sort();
    expect(catalog.items.slice(2).map((i) => i.id).sort()).toEqual(optionIds);
    const kit = catalog.items.find((i) => i.mpn === "SMC-A-KIT")!;
    expect([kit.price, kit.salePrice, kit.stock]).toEqual([36000, 30000, 0]);
    const small = catalog.items.find((i) => i.mpn === "EST-S")!;
    expect([small.imageLink, small.option?.value]).toEqual(["https://fotos.test/chica.png", "Chica"]);
    expect(small.groupId).toBeTruthy();
    expect(small.groupId).toBe(catalog.items.find((i) => i.mpn === "EST-L")!.groupId);
    expect(catalog.items.find((i) => i.mpn === "EST-L")!.price).toBe(15000);
    expect((await getMetaCatalog("meta-catalogo", { includeWholesale: true }))!.items.map((i) => i.mpn)).toContain("SMC-A-P36");
    expect(await getMetaCatalog("no-existe")).toBeNull();

    const xml = buildMetaCatalogXml(catalog);
    expect(xml).toContain("<g:price>36000 COP</g:price><g:sale_price>30000 COP</g:sale_price>");
    expect(xml).toContain(`<g:item_group_id>${small.groupId}</g:item_group_id>`);
    expect(xml).toContain("<g:availability>out of stock</g:availability>");
    expect(xml).toContain("Tienda &amp; Meta");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "meta-catalogo" } });
  });
});

describe("etiquetas del catálogo para sets", () => {
  it("manda tema, destino, estilo, tipo y colección como custom_label_0 a 4", async () => {
    const { buildMetaCatalogXml } = await import("@/lib/meta-catalog");
    const xml = buildMetaCatalogXml({
      storeName: "La Palmera Viajera",
      storeUrl: "https://x.test",
      items: [{ id: "1", groupId: null, title: "Postal", description: "d", link: "https://x.test/p", imageLink: "https://x.test/i.jpg", additionalImages: [], price: 6000, salePrice: null, stock: 5, brand: "B", productType: "Religiosas > Vírgenes de Colombia", labels: ["Religiosas", "Cartagena", "Óleo", "Postal", "Vírgenes de Colombia"], option: null }],
    });
    expect(xml).toContain("<g:custom_label_0>Religiosas</g:custom_label_0>");
    expect(xml).toContain("<g:custom_label_3>Postal</g:custom_label_3>");
    expect(xml).toContain("<g:custom_label_4>Vírgenes de Colombia</g:custom_label_4>");
    expect(xml).toContain("<g:product_type>Religiosas &gt; Vírgenes de Colombia</g:product_type>");
  });
});

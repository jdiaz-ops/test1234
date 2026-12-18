import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { applyWompiTransactionStatus, createStoreOrder, refundStoreOrder } from "@/server/services/store-order-service";
import { bundleCapacity, syncBundleStock } from "@/server/services/bundle-service";
import { deleteManualProduct, quickUpdateManualProduct } from "@/server/services/brand-store-product-service";
import { BUYER, createProduct, createSellingBrand, hasDb } from "./helpers";

const email = (n: string) => `${n}-${Math.random().toString(36).slice(2, 8)}@prueba.test`;

describe("cuántos packs alcanzan", () => {
  it("es el menor de inventario ÷ unidades, hacia abajo", () => {
    expect(bundleCapacity([{ quantity: 6, stock: 40 }, { quantity: 6, stock: 5 }, { quantity: 6, stock: 100 }])).toBe(0);
    expect(bundleCapacity([{ quantity: 6, stock: 40 }, { quantity: 6, stock: 13 }])).toBe(2);
    expect(bundleCapacity([{ quantity: 12, stock: 24 }])).toBe(2);
  });
  it("lo que no controla inventario no limita; si nada lo controla, sin límite", () => {
    expect(bundleCapacity([{ quantity: 6, stock: null }, { quantity: 6, stock: 13 }])).toBe(2);
    expect(bundleCapacity([{ quantity: 6, stock: null }])).toBeNull();
  });
});

/// 6 postales de un estilo y un pack con dos variantes: Starter (6 de cada una) y Tienda (12 de cada una).
async function setup(stocks: number[]) {
  const brand = await createSellingBrand();
  const postales = [];
  for (const [i, stock] of stocks.entries()) postales.push(await createProduct(brand.id, { name: `Postal ${i + 1}`, price: 6000, stock }));
  const pack = await prisma.product.create({
    data: {
      brandId: brand.id, externalId: `manual-pack-${brand.id}`, manual: true, name: "Pack mayorista", price: 90000, url: "/t/x/pack", slug: "pack",
      status: "ACTIVE", available: true, hasVariants: true, optionNames: ["Pack"],
      variants: { create: [{ option1Value: "Starter", price: 90000, stock: 0, position: 0 }, { option1Value: "Tienda", price: 165600, stock: 0, position: 1 }] },
    },
    include: { variants: { orderBy: { position: "asc" } } },
  });
  const [starter, tienda] = pack.variants;
  await prisma.productBundleItem.createMany({
    data: postales.flatMap((c) => [
      { bundleProductId: pack.id, bundleVariantId: starter.id, componentProductId: c.id, quantity: 6 },
      { bundleProductId: pack.id, bundleVariantId: tienda.id, componentProductId: c.id, quantity: 12 },
    ]),
  });
  await syncBundleStock(prisma);
  const stockOf = async (id: string) => (await prisma.productVariant.findUniqueOrThrow({ where: { id } })).stock;
  const postalStock = async (id: string) => (await prisma.product.findUniqueOrThrow({ where: { id } })).stock;
  return { brand, postales, pack, starter, tienda, stockOf, postalStock };
}

describe.skipIf(!hasDb)("packs con inventario de sus postales", () => {
  it("con una postal en 5, el Starter no se puede vender aunque las demás sobren", async () => {
    const { brand, pack, starter, tienda, stockOf } = await setup([30, 30, 5, 30, 30, 30]);
    expect(await stockOf(starter.id)).toBe(0);
    expect(await stockOf(tienda.id)).toBe(0);
    await expect(
      createStoreOrder(brand.storefrontSlug!, { ...BUYER, buyerEmail: email("a"), items: [{ productId: pack.id, variantId: starter.id, quantity: 1 }] }),
    ).rejects.toThrow(/Postal 3/);
  });

  it("al pagar un Starter se descuentan 6 de cada postal y el pack se recalcula", async () => {
    const { brand, postales, pack, starter, tienda, stockOf, postalStock } = await setup([30, 30, 30, 30, 30, 14]);
    expect(await stockOf(starter.id)).toBe(2); // 14 ÷ 6
    expect(await stockOf(tienda.id)).toBe(1); // 14 ÷ 12

    const { order } = await createStoreOrder(brand.storefrontSlug!, { ...BUYER, buyerEmail: email("a"), items: [{ productId: pack.id, variantId: starter.id, quantity: 1 }] });
    // Sin pagar: aparta las postales (otro comprador ve menos) pero no las descuenta todavía.
    expect(await postalStock(postales[0].id)).toBe(30);
    await expect(
      createStoreOrder(brand.storefrontSlug!, { ...BUYER, buyerEmail: email("b"), items: [{ productId: pack.id, variantId: tienda.id, quantity: 1 }] }),
    ).rejects.toThrow(/No alcanzan/);

    await applyWompiTransactionStatus({ reference: order.reference, wompiTransactionId: "p1", wompiStatus: "APPROVED" });
    expect(await Promise.all(postales.map((p) => postalStock(p.id)))).toEqual([24, 24, 24, 24, 24, 8]);
    expect(await stockOf(starter.id)).toBe(1); // 8 ÷ 6
    expect(await stockOf(tienda.id)).toBe(0); // 8 ÷ 12

    // La devolución con reposición vuelve las unidades.
    await refundStoreOrder(brand.id, { orderId: order.id, restock: true });
    expect(await Promise.all(postales.map((p) => postalStock(p.id)))).toEqual([30, 30, 30, 30, 30, 14]);
    expect(await stockOf(starter.id)).toBe(2);
  });

  it("una postal suelta y un pack en el mismo carrito suman sobre la misma postal", async () => {
    const { brand, postales, pack, starter } = await setup([7, 7, 7, 7, 7, 7]);
    await expect(
      createStoreOrder(brand.storefrontSlug!, {
        ...BUYER,
        buyerEmail: email("a"),
        items: [{ productId: pack.id, variantId: starter.id, quantity: 1 }, { productId: postales[0].id, quantity: 2 }],
      }),
    ).rejects.toThrow(/Solo quedan 7|Postal 1|quedan 1/);
    // Con una sola suelta sí alcanza (6 + 1 = 7).
    await expect(
      createStoreOrder(brand.storefrontSlug!, {
        ...BUYER,
        buyerEmail: email("b"),
        items: [{ productId: pack.id, variantId: starter.id, quantity: 1 }, { productId: postales[0].id, quantity: 1 }],
      }),
    ).resolves.toBeTruthy();
  });

  it("al cambiar el inventario de una postal, los packs se recalculan solos", async () => {
    const { brand, postales, starter, stockOf } = await setup([12, 12, 12, 12, 12, 12]);
    expect(await stockOf(starter.id)).toBe(2);
    await quickUpdateManualProduct(brand.id, postales[5].id, { stock: 3 });
    expect(await stockOf(starter.id)).toBe(0);
    await quickUpdateManualProduct(brand.id, postales[5].id, { stock: 60 });
    expect(await stockOf(starter.id)).toBe(2);
  });

  it("una postal que arma un pack no se puede borrar", async () => {
    const { brand, postales } = await setup([12, 12, 12, 12, 12, 12]);
    await expect(deleteManualProduct(brand.id, postales[0].id)).rejects.toThrow(/parte de «Pack mayorista»/);
  });
});

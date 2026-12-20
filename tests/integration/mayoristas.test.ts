import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { wholesaleNextTier, wholesaleQuote, wholesaleUnitPrice } from "@/lib/wholesale-pricing";
import { applyWompiTransactionStatus, createStoreOrder } from "@/server/services/store-order-service";
import { syncBundleStock } from "@/server/services/bundle-service";
import { postalSalesReport } from "@/server/services/postal-sales-service";
import { BUYER, createSellingBrand, hasDb } from "./helpers";

describe("precio mayorista por total de postales", () => {
  it("escalones: 36-71 a $2.500, 72-143 a $2.300, 144 o más a $2.100; menos de 36 no llega", () => {
    expect([35, 36, 71, 72, 143, 144, 500].map(wholesaleUnitPrice)).toEqual([null, 2500, 2500, 2300, 2300, 2100, 2100]);
    expect(wholesaleNextTier(54)).toEqual({ missing: 18, unit: 2300 });
    expect(wholesaleNextTier(100)).toEqual({ missing: 44, unit: 2100 });
    expect(wholesaleNextTier(144)).toBeNull();
  });

  it("un surtido de 36 y 36 postales sueltas cuestan igual; los surtidos grandes salen a su precio de lista", () => {
    expect(wholesaleQuote([{ units: 36, quantity: 1 }]).subtotal).toBe(90000);
    expect(wholesaleQuote([6, 6, 6, 6, 6, 6].map(() => ({ units: 1, quantity: 6 }))).subtotal).toBe(90000);
    expect(wholesaleQuote([{ units: 72, quantity: 1 }]).subtotal).toBe(165600);
    expect(wholesaleQuote([{ units: 144, quantity: 1 }]).subtotal).toBe(302400);
  });

  it("el pedido mixto: S36 + 12 + 6 = 54 postales a $2.500 = $135.000", () => {
    const quote = wholesaleQuote([{ units: 36, quantity: 1 }, { units: 1, quantity: 12 }, { units: 1, quantity: 6 }]);
    expect(quote).toMatchObject({ totalPostales: 54, unit: 2500, meetsMinimum: true, subtotal: 135000 });
    expect(quote.next).toEqual({ missing: 18, unit: 2300 });
    // Con 18 más sube de escalón y todo el carrito se recalcula.
    expect(wholesaleQuote([{ units: 36, quantity: 1 }, { units: 1, quantity: 36 }]).subtotal).toBe(72 * 2300);
  });
});

async function postal(brandId: string, externalId: string, name: string, stock = 100) {
  return prisma.product.create({
    data: { brandId, externalId, manual: true, name, sku: externalId.replace("lpv-", ""), price: 6000, stock, url: `/t/x/${externalId}`, slug: externalId.toLowerCase(), status: "ACTIVE", available: true },
  });
}

describe.skipIf(!hasDb)("pedido mayorista", () => {
  async function setup() {
    const brand = await createSellingBrand();
    const smc = [];
    for (let n = 1; n <= 6; n++) smc.push(await postal(brand.id, `lpv-A${n}`, `Postal ${n} · Óleo`));
    const ave = await postal(brand.id, "lpv-AVE-B1", "Postal Colibrí · Serigrafía");
    const vir = await postal(brand.id, "lpv-VIR-D3", "Postal Virgen · Vitral");
    const pack = await prisma.product.create({
      data: {
        brandId: brand.id, externalId: "lpv-SMC-A-PACK", manual: true, name: "Santa Marta Clásica · Óleo", price: 90000, url: "/t/x/s", slug: "surtido-smc-a", status: "ACTIVE", available: true,
        hasVariants: true, optionNames: ["Tamaño"],
        variants: { create: [{ option1Value: "Surtido de 36 (6 de cada diseño)", price: 90000, stock: 0, position: 0 }, { option1Value: "Surtido de 72 (12 de cada diseño)", price: 165600, stock: 0, position: 1 }] },
      },
      include: { variants: { orderBy: { position: "asc" } } },
    });
    await prisma.productBundleItem.createMany({
      data: smc.flatMap((c) => [
        { bundleProductId: pack.id, bundleVariantId: pack.variants[0].id, componentProductId: c.id, quantity: 6 },
        { bundleProductId: pack.id, bundleVariantId: pack.variants[1].id, componentProductId: c.id, quantity: 12 },
      ]),
    });
    await syncBundleStock(prisma);
    const serie = await postal(brand.id, "lpv-SMC-A-KIT", "Serie de 6 postales · Santa Marta Clásica · Óleo");
    return { brand, smc, ave, vir, pack, serie };
  }
  const buyer = () => ({ ...BUYER, buyerEmail: `m-${randomUUID().slice(0, 8)}@prueba.test` });

  it("S36 de SMC-A + 12 de AVE-B1 + 6 de VIR-D3: 54 postales a $2.500 = $135.000, se descuenta el inventario y queda marcado mayorista", async () => {
    const { brand, smc, ave, vir, pack } = await setup();
    const { order } = await createStoreOrder(brand.storefrontSlug!, {
      ...buyer(),
      channel: "WHOLESALE",
      items: [
        { productId: pack.id, variantId: pack.variants[0].id, quantity: 1 },
        { productId: ave.id, quantity: 12 },
        { productId: vir.id, quantity: 6 },
      ],
    });
    expect(order.subtotalCents).toBe(13_500_000);
    expect(order.wholesale).toBe(true);
    const items = await prisma.storeOrderItem.findMany({ where: { orderId: order.id }, orderBy: { quantity: "asc" } });
    expect(items.map((i) => [i.quantity, i.unitPriceCents])).toEqual([[1, 9_000_000], [6, 250_000], [12, 250_000]]);

    await applyWompiTransactionStatus({ reference: order.reference, wompiTransactionId: "m1", wompiStatus: "APPROVED" });
    const stock = async (id: string) => (await prisma.product.findUniqueOrThrow({ where: { id } })).stock;
    expect(await Promise.all(smc.map((p) => stock(p.id)))).toEqual([94, 94, 94, 94, 94, 94]);
    expect(await stock(ave.id)).toBe(88);
    expect(await stock(vir.id)).toBe(94);

    // Datos de venta: el surtido y las sueltas se suman por código de diseño; una venta al público también cuenta.
    const publico = await createStoreOrder(brand.storefrontSlug!, { ...buyer(), items: [{ productId: smc[0].id, quantity: 2 }] });
    await applyWompiTransactionStatus({ reference: publico.order.reference, wompiTransactionId: "p2", wompiStatus: "APPROVED" });
    const report = await postalSalesReport(brand.id, { onlyProduction: false });
    expect(report.orders).toBe(2);
    expect(report.totalPostales).toBe(56);
    const by = Object.fromEntries(report.rows.map((r) => [r.code, [r.retail, r.wholesale, r.total]]));
    expect(by["SMC-A1"]).toEqual([2, 6, 8]); // 6 del S36 + 2 sueltas al público
    expect(by["SMC-A2"]).toEqual([0, 6, 6]);
    expect(by["AVE-B1"]).toEqual([0, 12, 12]);
    expect(by["VIR-D3"]).toEqual([0, 6, 6]);
    expect(report.rows[0].code).toBe("AVE-B1"); // el más vendido primero
    expect(report.byStyle[0]).toEqual({ style: expect.any(String), total: expect.any(Number) });
  });

  it("36 postales escogidas a mano cuestan lo mismo que el S36, y al pasar de 72 todo el carrito baja a $2.300", async () => {
    const { brand, smc, ave, vir, pack } = await setup();
    const slug = brand.storefrontSlug!;
    const six = (n: number) => smc.slice(0, n).map((p) => ({ productId: p.id, quantity: 6 }));
    expect((await createStoreOrder(slug, { ...buyer(), channel: "WHOLESALE", items: six(6) })).order.subtotalCents).toBe(9_000_000);
    // 72 postales: 12 de cada uno de 6 diseños = $165.600, igual que el S72.
    const l72 = await createStoreOrder(slug, { ...buyer(), channel: "WHOLESALE", items: smc.map((p) => ({ productId: p.id, quantity: 12 })) });
    expect(l72.order.subtotalCents).toBe(16_560_000);
    // S36 + 36 sueltas = 72 postales: el S36 también pasa a $2.300 por postal ($82.800).
    const mixed = await createStoreOrder(slug, { ...buyer(), channel: "WHOLESALE", items: [{ productId: pack.id, variantId: pack.variants[0].id, quantity: 1 }, { productId: ave.id, quantity: 18 }, { productId: vir.id, quantity: 18 }] });
    expect(mixed.order.subtotalCents).toBe(16_560_000);
  });

  it("rechaza menos de 36, cantidades que no son de a 6, series y surtidos fuera del carrito mayorista", async () => {
    const { brand, smc, pack, serie } = await setup();
    const slug = brand.storefrontSlug!;
    await expect(createStoreOrder(slug, { ...buyer(), channel: "WHOLESALE", items: [{ productId: smc[0].id, quantity: 30 }] })).rejects.toThrow(/mínimo 36 postales: te faltan 6/);
    await expect(createStoreOrder(slug, { ...buyer(), channel: "WHOLESALE", items: [{ productId: smc[0].id, quantity: 40 }] })).rejects.toThrow(/paquetes de 6/);
    await expect(createStoreOrder(slug, { ...buyer(), channel: "WHOLESALE", items: [{ productId: serie.id, quantity: 6 }] })).rejects.toThrow(/no se vende al por mayor/);
    await expect(createStoreOrder(slug, { ...buyer(), items: [{ productId: pack.id, variantId: pack.variants[0].id, quantity: 1 }] })).rejects.toThrow(/carrito mayorista/);
  });

  it("los códigos de descuento no aplican a pedidos mayoristas", async () => {
    const { brand, smc } = await setup();
    await expect(
      createStoreOrder(brand.storefrontSlug!, { ...buyer(), channel: "WHOLESALE", discountCode: "PRIMERA10", items: smc.map((p) => ({ productId: p.id, quantity: 6 })) }),
    ).rejects.toThrow(/no aplican a pedidos mayoristas/);
  });

  it("la tienda al público no cambia: postal suelta a su precio y el pedido no es mayorista", async () => {
    const { brand, smc } = await setup();
    const { order } = await createStoreOrder(brand.storefrontSlug!, { ...buyer(), items: [{ productId: smc[0].id, quantity: 2 }] });
    expect(order.subtotalCents).toBe(1_200_000);
    expect(order.wholesale).toBe(false);
  });
});

describe.skipIf(!hasDb)("copiado de fotos a nuestro almacenamiento", () => {
  it("ve las fotos externas aunque haya miles de fotos propias antes (antes solo miraba las primeras 2000)", async () => {
    const { countExternalImages } = await import("@/server/services/image-rehost-service");
    process.env.R2_PUBLIC_URL = "https://pub-prueba.r2.dev";
    try {
      const brand = await createSellingBrand();
      const product = await prisma.product.create({ data: { brandId: brand.id, externalId: "lpv-A1", manual: true, name: "Postal", price: 6000, url: "/t/x", slug: "p", status: "ACTIVE", available: true } });
      await prisma.productImage.createMany({ data: Array.from({ length: 2100 }, (_, i) => ({ productId: product.id, url: `https://pub-prueba.r2.dev/marcas/x/${i}.webp`, position: i })) });
      await prisma.productImage.createMany({
        data: [
          { productId: product.id, url: "https://drive.google.com/uc?export=download&id=abc", position: 2100 },
          { productId: product.id, url: "https://raw.githubusercontent.com/a/b/c.png", position: 2101 },
        ],
      });
      expect((await countExternalImages(brand.id)).total).toBe(2);
    } finally {
      delete process.env.R2_PUBLIC_URL;
    }
  }, 60_000);
});

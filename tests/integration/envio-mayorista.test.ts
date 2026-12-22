import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createShippingZone } from "@/server/services/shipping-zone-service";
import { quoteShipping } from "@/server/services/store-order-service";
import { createSellingBrand, hasDb } from "./helpers";

describe.skipIf(!hasDb)("envío gratis mayorista", () => {
  it("el mayorista tiene envío gratis desde $150.000 y no el de $120.000 de la tienda", async () => {
    const brand = await createSellingBrand();
    await prisma.shippingZone.deleteMany({ where: { brandId: brand.id } });
    await createShippingZone(brand.id, {
      name: "Todo el país",
      regions: ["Antioquia"],
      rates: [
        { name: "Envío nacional", price: 12000, condition: "NONE" },
        { name: "Envío gratis", price: 0, condition: "MIN_ORDER_AMOUNT", conditionValue: 120000 },
      ],
    });
    const quote = (amount: number, wholesale?: boolean) => quoteShipping(brand.id, { region: "Antioquia", orderAmountCents: amount * 100, weightKg: 0, wholesale });
    // Tienda: gratis desde $120.000.
    expect(await quote(130000)).toMatchObject({ ok: true, shippingCents: 0 });
    expect(await quote(100000)).toMatchObject({ ok: true, shippingCents: 1200000 });
    // Mayorista: $130.000 todavía paga; desde $150.000, gratis.
    expect(await quote(130000, true)).toMatchObject({ ok: true, shippingCents: 1200000 });
    expect(await quote(150000, true)).toMatchObject({ ok: true, shippingCents: 0 });
    expect(await quote(300000, true)).toMatchObject({ ok: true, shippingCents: 0 });
  });
});

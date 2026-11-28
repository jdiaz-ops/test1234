import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

// La marca que entra al portal (las rutas la piden a la sesión).
const session = vi.hoisted(() => ({ profile: null as null | { id: string } }));
vi.mock("@/lib/current-brand", () => ({ requireBrandProfile: async () => session.profile }));

import { prisma } from "@/lib/prisma";
import { RESERVATION_MINUTES } from "@/lib/order-math";
import { applyWompiTransactionStatus, previewDiscountCode } from "@/server/services/store-order-service";
import { DiscountError, createStoreDiscount, listStoreDiscounts } from "@/server/services/discount-service";
import { isDiscountCodeTakenInBrand } from "@/server/services/marketplace-service";
import { POST as createOrderRoute } from "@/app/api/tienda/[slug]/ordenes/route";
import { POST as createDiscountRoute } from "@/app/api/marca/tienda/descuentos/route";
import { DELETE as deleteDiscountRoute, PATCH as patchDiscountRoute } from "@/app/api/marca/tienda/descuentos/[id]/route";
import { BUYER, createProduct, createSellingBrand, hasDb } from "./helpers";

afterEach(() => {
  session.profile = null;
});

const post = (slug: string, body: unknown) =>
  createOrderRoute(
    new Request(`http://localhost/api/tienda/${slug}/ordenes`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.8.${Math.floor(Math.random() * 250)}.1` },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug }) },
  );

const email = () => `compradora-${randomUUID().slice(0, 8)}@prueba.test`;

/// Tienda que vende una placa de $15.000 y envía a Antioquia por $10.000.
async function shop() {
  const brand = await createSellingBrand();
  const placa = await createProduct(brand.id, { name: "Placa", price: 15000, stock: 50 });
  const buy = async (discountCode: string, quantity = 1) =>
    post(brand.storefrontSlug!, {
      ...BUYER,
      buyerEmail: email(),
      items: [{ productId: placa.id, quantity }],
      billingIdType: "CC",
      billingIdNumber: "1020304050",
      discountCode,
    });
  return { brand, placa, buy };
}

const day = (offsetDays: number) => new Date(Date.now() + offsetDays * 24 * 60 * 60_000);

describe.skipIf(!hasDb)("descuentos de la tienda", () => {
  it("porcentaje, monto fijo y envío gratis se aplican al crear el pedido", async () => {
    const { brand, buy } = await shop();
    await createStoreDiscount(brand.id, { code: "verano20", kind: "PERCENT", percent: 20, active: true });
    await createStoreDiscount(brand.id, { code: "MENOS5", kind: "AMOUNT", amount: 5000, active: true });
    await createStoreDiscount(brand.id, { code: "MENOS50", kind: "AMOUNT", amount: 50000, active: true });
    await createStoreDiscount(brand.id, { code: "ENVIOGRATIS", kind: "FREE_SHIPPING", active: true });

    // En vivo, en el checkout.
    expect(await previewDiscountCode(brand.id, " verano20 ")).toEqual({ kind: "PERCENT", discountPercent: 20 });
    expect(await previewDiscountCode(brand.id, "menos5")).toEqual({ kind: "AMOUNT", discountAmount: 5000 });
    expect(await previewDiscountCode(brand.id, "enviogratis")).toEqual({ kind: "FREE_SHIPPING", freeShipping: true });

    const orderOf = async (res: Response) => {
      expect(res.status).toBe(200);
      return prisma.storeOrder.findUniqueOrThrow({ where: { id: (await res.json()).orderId } });
    };
    // 2 placas = $30.000 + envío $10.000.
    expect(await orderOf(await buy("VERANO20", 2))).toMatchObject({
      discountCode: "VERANO20",
      discountCents: 600_000,
      shippingCents: 1_000_000,
      totalCents: 3_400_000,
    });
    expect(await orderOf(await buy("menos5", 2))).toMatchObject({ discountCents: 500_000, totalCents: 3_500_000 });
    // Un monto mayor que los productos los deja en cero, nunca en negativo: queda el envío.
    expect(await orderOf(await buy("MENOS50", 2))).toMatchObject({ discountCents: 3_000_000, totalCents: 1_000_000 });
    const free = await orderOf(await buy("ENVIOGRATIS", 2));
    expect(free).toMatchObject({ discountCents: 0, shippingCents: 0, totalCents: 3_000_000, shippingMethod: "Estándar" });
    expect(free.storeDiscountId).not.toBeNull();
  });

  it("fuera de fechas o pausado no sirve, y se le dice a la compradora por qué", async () => {
    const { brand, buy } = await shop();
    await createStoreDiscount(brand.id, { code: "NAVIDAD", kind: "PERCENT", percent: 10, startsAt: day(3), active: true });
    await createStoreDiscount(brand.id, { code: "BLACKFRIDAY", kind: "PERCENT", percent: 30, endsAt: day(-1), active: true });
    await createStoreDiscount(brand.id, { code: "PAUSADO", kind: "PERCENT", percent: 10, active: false });

    await expect(previewDiscountCode(brand.id, "NAVIDAD")).rejects.toThrow("Este código se puede usar desde el");
    await expect(previewDiscountCode(brand.id, "BLACKFRIDAY")).rejects.toThrow("Este código ya venció.");
    await expect(previewDiscountCode(brand.id, "PAUSADO")).rejects.toThrow("Ese código no aplica para esta tienda.");
    const res = await buy("BLACKFRIDAY");
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Este código ya venció.");
    expect(await prisma.storeOrder.count({ where: { brandId: brand.id } })).toBe(0);
  });

  it("el límite de usos cuenta lo pagado y lo que se está pagando", async () => {
    const { brand, buy } = await shop();
    await createStoreDiscount(brand.id, { code: "PRIMERA", kind: "PERCENT", percent: 15, maxUses: 1, active: true });

    const first = await buy("PRIMERA");
    expect(first.status).toBe(200);
    const order = await prisma.storeOrder.findUniqueOrThrow({ where: { id: (await first.json()).orderId } });
    // Mientras la primera paga, el último uso está apartado.
    const second = await buy("PRIMERA");
    expect(second.status).toBe(400);
    expect((await second.json()).error).toContain("alguien más lo está usando");

    // Si la primera no paga a tiempo, el uso vuelve a estar libre.
    await prisma.storeOrder.update({
      where: { id: order.id },
      data: { createdAt: new Date(Date.now() - (RESERVATION_MINUTES + 1) * 60_000) },
    });
    expect(await previewDiscountCode(brand.id, "PRIMERA")).toMatchObject({ discountPercent: 15 });

    // Pagada, ya se usó.
    await prisma.storeOrder.update({ where: { id: order.id }, data: { createdAt: new Date() } });
    await applyWompiTransactionStatus({ reference: order.reference, wompiTransactionId: "tx-desc", wompiStatus: "APPROVED" });
    const third = await buy("PRIMERA");
    expect((await third.json()).error).toBe("Este código ya se usó el máximo de veces.");
    expect((await listStoreDiscounts(brand.id))[0]).toMatchObject({ code: "PRIMERA", uses: 1, status: "EXHAUSTED" });
  });

  it("dos compradoras a la vez por el último uso: solo una se lo lleva", async () => {
    const { brand, buy } = await shop();
    await createStoreDiscount(brand.id, { code: "ULTIMO", kind: "PERCENT", percent: 50, maxUses: 1, active: true });
    const results = await Promise.all([buy("ULTIMO"), buy("ULTIMO"), buy("ULTIMO")]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400, 400]);
    expect(await prisma.storeOrder.count({ where: { brandId: brand.id, discountCode: "ULTIMO" } })).toBe(1);
  });

  it("una venta con un código de la marca no tiene creadora: paga la tarifa sobre lo descontado", async () => {
    // La tarifa sale de la configuración general (en una base nueva todavía no existe).
    await prisma.platformConfig.upsert({ where: { id: "singleton" }, create: { id: "singleton" }, update: {} });
    const { brand, buy } = await shop();
    await createStoreDiscount(brand.id, { code: "MENOS5", kind: "AMOUNT", amount: 5000, active: true });
    const res = await buy("MENOS5", 2);
    const order = await prisma.storeOrder.findUniqueOrThrow({ where: { id: (await res.json()).orderId } });
    await prisma.storeOrder.update({ where: { id: order.id }, data: { paymentMode: "PRODUCTION" } });
    await applyWompiTransactionStatus({ reference: order.reference, wompiTransactionId: "tx-marca", wompiStatus: "APPROVED" });

    const paid = await prisma.storeOrder.findUniqueOrThrow({ where: { id: order.id }, include: { saleFee: true } });
    expect(paid.transactionId).toBeNull();
    // $30.000 - $5.000.
    expect(Number(paid.saleFee?.baseAmount)).toBe(25000);
  });

  it("el código no puede ser el de una creadora, ni repetirse", async () => {
    const { brand } = await shop();
    const suffix = randomUUID().slice(0, 6);
    const user = await prisma.user.create({ data: { email: `creadora-${suffix}@prueba.test`, role: "CREATOR" } });
    const creator = await prisma.creatorProfile.create({
      data: { userId: user.id, displayName: "Laura", baseCode: `LA${suffix}`, storefrontSlug: `la-${suffix}` },
    });
    const offer = await prisma.offer.create({
      data: { brandId: brand.id, name: "Programa", defaultCommissionPercent: 8, defaultDiscountPercent: 10 },
    });
    await prisma.creatorOfferEnrollment.create({ data: { creatorId: creator.id, offerId: offer.id, discountCode: "LAURA30" } });

    await expect(createStoreDiscount(brand.id, { code: "laura30", kind: "PERCENT", percent: 30, active: true })).rejects.toThrow(
      "Ese código ya lo usa una de tus creadoras",
    );
    await createStoreDiscount(brand.id, { code: "VIP", kind: "FREE_SHIPPING", active: true });
    await expect(createStoreDiscount(brand.id, { code: "vip", kind: "PERCENT", percent: 5, active: true })).rejects.toThrow(
      "Ya tienes un descuento con ese código",
    );
    // Y una creadora no puede quedarse con el código de un descuento de la marca.
    expect(await isDiscountCodeTakenInBrand(brand.id, "vip")).toBe(true);
    // El de la creadora sigue funcionando como siempre.
    expect(await previewDiscountCode(brand.id, "laura30")).toEqual({ kind: "PERCENT", discountPercent: 10 });

    for (const bad of [
      { code: "a b", kind: "PERCENT" as const, percent: 10 },
      { code: "OK10", kind: "PERCENT" as const, percent: 0 },
      { code: "OK10", kind: "PERCENT" as const, percent: 120 },
      { code: "OK10", kind: "AMOUNT" as const, amount: 0 },
      { code: "OK10", kind: "PERCENT" as const, percent: 10, maxUses: 0 },
      { code: "OK10", kind: "PERCENT" as const, percent: 10, startsAt: day(2), endsAt: day(1) },
    ]) {
      await expect(createStoreDiscount(brand.id, { ...bad, active: true }), JSON.stringify(bad)).rejects.toThrow(DiscountError);
    }
  });

  it("desde el portal: crear con fechas, pausar, editar y borrar solo lo que no se ha usado", async () => {
    const { brand, buy } = await shop();
    session.profile = { id: brand.id };
    const send = (handler: (req: Request, ctx: never) => Promise<Response>, method: string, body?: unknown, id = "") =>
      handler(
        new Request(`http://localhost/api/marca/tienda/descuentos/${id}`, {
          method,
          headers: { "Content-Type": "application/json" },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
        { params: Promise.resolve({ id }) } as never,
      );

    const created = await send(createDiscountRoute as never, "POST", {
      code: "lanzamiento",
      kind: "AMOUNT",
      amount: 10000,
      maxUses: 100,
      startsOn: "2026-12-01",
      endsOn: "2026-12-31",
      active: true,
    });
    expect(created.status).toBe(200);
    const { id } = await created.json();
    const saved = await prisma.storeDiscount.findUniqueOrThrow({ where: { id } });
    // Días de Colombia: desde las 00:00 del 1 hasta las 23:59 del 31 (UTC-5).
    expect(saved).toMatchObject({ code: "LANZAMIENTO", kind: "AMOUNT", amountCents: 1_000_000, maxUses: 100 });
    expect(saved.startsAt?.toISOString()).toBe("2026-12-01T05:00:00.000Z");
    expect(saved.endsAt?.toISOString()).toBe("2027-01-01T04:59:59.999Z");

    expect((await send(patchDiscountRoute as never, "PATCH", { active: false }, id)).status).toBe(200);
    expect((await prisma.storeDiscount.findUniqueOrThrow({ where: { id } })).active).toBe(false);
    const edited = await send(
      patchDiscountRoute as never,
      "PATCH",
      { code: "LANZAMIENTO", kind: "PERCENT", percent: 25, maxUses: null, startsOn: null, endsOn: null, active: true },
      id,
    );
    expect(edited.status).toBe(200);
    expect(await prisma.storeDiscount.findUniqueOrThrow({ where: { id } })).toMatchObject({ kind: "PERCENT", amountCents: null, maxUses: null, active: true });

    // Usado: no se borra, se pausa.
    expect((await buy("LANZAMIENTO")).status).toBe(200);
    const refused = await send(deleteDiscountRoute as never, "DELETE", undefined, id);
    expect(refused.status).toBe(400);
    expect((await refused.json()).error).toContain("páusalo");

    // Otra marca no toca los descuentos de esta.
    const other = await createSellingBrand();
    session.profile = { id: other.id };
    expect((await send(patchDiscountRoute as never, "PATCH", { active: false }, id)).status).toBe(400);

    session.profile = { id: brand.id };
    const unused = await createStoreDiscount(brand.id, { code: "SINUSAR", kind: "FREE_SHIPPING", active: true });
    expect((await send(deleteDiscountRoute as never, "DELETE", undefined, unused.id)).status).toBe(200);
    expect(await prisma.storeDiscount.findUnique({ where: { id: unused.id } })).toBeNull();
  });
});

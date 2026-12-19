import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { checkFirstPurchase, createStoreDiscount, DiscountError } from "@/server/services/discount-service";
import { previewDiscountCode, StoreOrderError } from "@/server/services/store-order-service";
import { hasDb } from "./helpers";

describe.skipIf(!hasDb)("código de primera compra", () => {
  it("solo sirve a un correo que nunca ha comprado (ni pagado ni importado), y los demás códigos no cambian", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "primera-compra-test" } });
    const user = await createBrandManually({ companyName: "Primera compra", storefrontSlug: "primera-compra-test" });
    const brandId = user.brandProfile!.id;
    const first = await createStoreDiscount(brandId, { code: "PRIMERA10", kind: "PERCENT", percent: 10, active: true, firstPurchaseOnly: true });
    const open = await createStoreDiscount(brandId, { code: "TODOS5", kind: "PERCENT", percent: 5, active: true });
    expect(first.firstPurchaseOnly).toBe(true);
    expect(open.firstPurchaseOnly).toBe(false);

    // Sin correo se pide; con un correo nuevo pasa.
    await expect(checkFirstPurchase(prisma, brandId, first, "")).rejects.toBeInstanceOf(DiscountError);
    await expect(checkFirstPurchase(prisma, brandId, first, "nueva@correo.com")).resolves.toBeUndefined();
    await expect(previewDiscountCode(brandId, "PRIMERA10", "nueva@correo.com")).resolves.toMatchObject({ kind: "PERCENT", discountPercent: 10 });
    // Sin correo, la vista previa deja pasar (se valida al crear el pedido).
    await expect(previewDiscountCode(brandId, "PRIMERA10")).resolves.toMatchObject({ kind: "PERCENT" });

    // Un pedido que se está pagando no la gasta; uno pagado sí (sin importar mayúsculas).
    let n = 0;
    const order = (status: "PENDING" | "PAID") =>
      prisma.storeOrder.create({
        data: { brandId, reference: `pc_${Date.now()}_${n++}`, buyerName: "Ana", buyerEmail: "ana@correo.com", buyerPhone: "3000000000", subtotalCents: 600000, totalCents: 600000, paymentMode: "TEST", status },
      });
    await order("PENDING");
    await expect(checkFirstPurchase(prisma, brandId, first, "ana@correo.com")).resolves.toBeUndefined();
    await order("PAID");
    await expect(checkFirstPurchase(prisma, brandId, first, "ANA@Correo.com")).rejects.toThrow("solo para tu primera compra");
    await expect(previewDiscountCode(brandId, "PRIMERA10", "ana@correo.com")).rejects.toBeInstanceOf(StoreOrderError);

    // Compras importadas de otra tienda también cuentan.
    await prisma.storeCustomer.create({ data: { brandId, email: "luis@correo.com", importedOrderCount: 2 } });
    await expect(checkFirstPurchase(prisma, brandId, first, "luis@correo.com")).rejects.toBeInstanceOf(DiscountError);

    // Un código normal no mira el historial.
    await expect(checkFirstPurchase(prisma, brandId, open, "ana@correo.com")).resolves.toBeUndefined();
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "primera-compra-test" } });
  });
});

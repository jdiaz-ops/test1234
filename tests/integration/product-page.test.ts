import { describe, expect, it } from "vitest";
import { createManualProduct, updateManualProduct } from "@/server/services/brand-store-product-service";
import { createBrand, hasDb } from "./helpers";

const base = { name: "Kit Naily Christmas", slug: "kit-naily-christmas", price: 19900, stock: 50, images: [] };

describe.skipIf(!hasDb)("página del producto", () => {
  it("guarda «Qué incluye», la cuenta regresiva en hora de Colombia y la letra grande", async () => {
    const brand = await createBrand();
    const created = await createManualProduct(brand.id, {
      ...base,
      includesTitle: "  Qué trae el kit ",
      includesItems: [" 1 Matificador", "", "4 esmaltes en colores sorpresa  "],
      countdownEndsAt: "2026-12-24T23:59",
      countdownText: "Disponible solo hasta Navidad",
      largeDescription: true,
    });
    expect(created.includesTitle).toBe("Qué trae el kit");
    expect(created.includesItems).toEqual(["1 Matificador", "4 esmaltes en colores sorpresa"]);
    expect(created.countdownEndsAt?.toISOString()).toBe("2026-12-25T04:59:00.000Z");
    expect(created.countdownText).toBe("Disponible solo hasta Navidad");
    expect(created.largeDescription).toBe(true);

    // La importación por CSV edita sin mandar estas opciones: quedan igual.
    const kept = await updateManualProduct(brand.id, created.id, { ...base, price: 21000 });
    expect(kept.includesItems).toEqual(["1 Matificador", "4 esmaltes en colores sorpresa"]);
    expect(kept.countdownEndsAt?.toISOString()).toBe("2026-12-25T04:59:00.000Z");
    expect(kept.largeDescription).toBe(true);

    const cleared = await updateManualProduct(brand.id, created.id, {
      ...base,
      includesTitle: "",
      includesItems: [],
      countdownEndsAt: "",
      countdownText: "",
      largeDescription: false,
    });
    expect(cleared.includesTitle).toBeNull();
    expect(cleared.includesItems).toEqual([]);
    expect(cleared.countdownEndsAt).toBeNull();
    expect(cleared.countdownText).toBeNull();
    expect(cleared.largeDescription).toBe(false);
  });

  it("un producto nuevo sin opciones no las tiene", async () => {
    const brand = await createBrand();
    const created = await createManualProduct(brand.id, { ...base, slug: "top-coat", name: "Top coat" });
    expect(created.includesItems).toEqual([]);
    expect(created.countdownEndsAt).toBeNull();
    expect(created.largeDescription).toBe(false);
  });
});

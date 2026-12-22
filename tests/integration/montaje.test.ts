import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { createManualProduct } from "@/server/services/brand-store-product-service";
import { applyPalmeraMontaje } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { hasDb } from "./helpers";

describe.skipIf(!hasDb)("montaje de postales", () => {
  it("arma las dos cintas encima de «¿Qué postal buscas hoy?», sin postales retiradas, y no se repite", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "montaje-test" } });
    const user = await createBrandManually({ companyName: "Montaje Test", storefrontSlug: "montaje-test" });
    const brandId = user.brandProfile!.id;
    // Todavía no existe la sección de abajo: espera.
    expect(await applyPalmeraMontaje(brandId)).toBe("later");
    await prisma.storefrontSection.create({ data: { brandId, position: 0, enabled: true, type: "CUSTOM_BLOCK", config: { name: "¿Qué postal buscas hoy?", layout: "postcards", items: [] } } });
    // Sin postales: espera.
    expect(await applyPalmeraMontaje(brandId)).toBe("later");
    let n = 0;
    for (const prefix of ["VIR", "AVE", "FLO", "CTG", "MAR", "PBA", "CAC", "FLT", "MED", "PAL"]) {
      n++;
      await createManualProduct(brandId, { name: `Postal ${prefix}`, slug: `postal-${prefix}`, price: 6000, stock: 10, status: "ACTIVE", images: [`https://pub-x.r2.dev/${prefix}.webp`], externalId: `lpv-${prefix}-A1`, attributes: { Estilo: "Óleo" } });
    }
    // Una en Grabado antiguo (retirada): no sale.
    await createManualProduct(brandId, { name: "Postal retirada", slug: "postal-retirada", price: 6000, stock: 10, status: "ACTIVE", images: ["https://pub-x.r2.dev/retirada.webp"], externalId: "lpv-SAT-A1", attributes: { Estilo: "Grabado antiguo" } });
    expect(n).toBe(10);
    expect(await applyPalmeraMontaje(brandId)).toBe("done");
    const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
    const names = sections.map((s) => (s.config as { name: string }).name);
    expect(names).toEqual(["Montaje de postales", "¿Qué postal buscas hoy?"]);
    const items = (sections[0].config as { items: { imageUrl: string }[] }).items;
    expect(items).toHaveLength(10);
    expect(items.some((i) => i.imageUrl.includes("retirada"))).toBe(false);
    expect(await applyPalmeraMontaje(brandId)).toBe("done");
    expect(await prisma.storefrontSection.count({ where: { brandId } })).toBe(2);
  });
});

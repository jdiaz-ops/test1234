import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { createManualProduct } from "@/server/services/brand-store-product-service";
import { getWholesalePaquetes } from "@/server/services/storefront-discovery-service";
import { hasDb } from "./helpers";

describe.skipIf(!hasDb)("paquetes de 6 para mayoristas", () => {
  it("lista las postales sueltas con stock para un paquete, sin series, surtidos ni retiradas", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "paquetes-test" } });
    const user = await createBrandManually({ companyName: "Paquetes Test", storefrontSlug: "paquetes-test" });
    const brandId = user.brandProfile!.id;
    const mk = (externalId: string, slug: string, stock: number, attributes: Record<string, string> = { Estilo: "Óleo" }) =>
      createManualProduct(brandId, { name: `Postal ${slug}`, slug, price: 6000, stock, status: "ACTIVE", images: [`https://pub-x.r2.dev/${slug}.webp`], externalId, attributes });
    await mk("lpv-VIR-A1", "virgen-1", 100);
    await mk("lpv-VIR-A2", "virgen-2", 4); // no alcanza para un paquete de 6
    await mk("lpv-VIR-A-KIT", "serie-vir", 10); // serie
    await mk("lpv-VIR-A-PACK", "surtido-vir", 10); // surtido
    await mk("lpv-CTG-D1", "ctg-grabado", 100, { Estilo: "Grabado antiguo" }); // retirada
    await mk("lpv-FNV-A1", "navidad-1", 100); // retirada
    const rows = await getWholesalePaquetes(brandId, 6);
    expect(rows.map((r) => r.slug)).toEqual(["virgen-1"]);
    expect(rows[0].attributes.Estilo).toBe("Óleo");
  });
});

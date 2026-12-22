import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { createStorefrontMenuItem } from "@/server/services/store-page-service";
import { applyPalmeraMayoristasEnlaces } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { hasDb } from "./helpers";

describe.skipIf(!hasDb)("enlaces de Mayoristas", () => {
  it("el menú y los botones de la portada llevan a /coleccion/mayoristas", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "mayo-enlaces-test" } });
    const user = await createBrandManually({ companyName: "Mayo Test", storefrontSlug: "mayo-enlaces-test" });
    const brandId = user.brandProfile!.id;
    await createStorefrontMenuItem(brandId, { label: "Mayoristas", url: "/pagina/mayoristas" });
    await prisma.storefrontSection.create({ data: { brandId, position: 0, enabled: true, type: "CUSTOM_BLOCK", config: { name: "x", buttonLink: "/pagina/mayoristas", items: [{ link: "/pagina/mayoristas" }] } } });
    expect(await applyPalmeraMayoristasEnlaces(brandId)).toBe(2);
    expect((await prisma.storefrontMenuItem.findFirstOrThrow({ where: { brandId } })).url).toBe("/coleccion/mayoristas");
    expect(JSON.stringify((await prisma.storefrontSection.findFirstOrThrow({ where: { brandId } })).config)).not.toContain("/pagina/mayoristas");
    expect(await applyPalmeraMayoristasEnlaces(brandId)).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { parseThemeConfig } from "@/lib/brand-theme";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { applyLaPalmeraViajeraPreset, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { pickShippingRate } from "@/server/services/shipping-zone-service";
import { createBrand, hasDb } from "./helpers";

describe.skipIf(!hasDb)("tienda de La Palmera Viajera", () => {
  it("arma colección, productos en borrador, envío, menú, inicio y diseño, y se puede repetir", async () => {
    // El link es único: si otra corrida lo dejó, se libera.
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;

    const steps = await applyLaPalmeraViajeraPreset(brandId);
    expect(steps.length).toBeGreaterThan(5);

    // 18 postales + kit + pack, todos en borrador y sin inventario.
    const products = await prisma.product.findMany({ where: { brandId }, include: { variants: true } });
    expect(products).toHaveLength(20);
    expect(products.every((p) => p.status === "DRAFT" && p.available === false)).toBe(true);
    const morro = products.find((p) => p.sku === "A1")!;
    expect(morro.name).toBe("El Morro · Óleo");
    expect(Number(morro.price)).toBe(6000);
    expect(morro.attributes).toEqual({ Estilo: "Óleo", Destino: "El Morro" });
    expect(products.filter((p) => /^[ABC][1-6]$/.test(p.sku ?? ""))).toHaveLength(18);
    const kit = products.find((p) => p.externalId === "lpv-kit-6")!;
    expect(Number(kit.price)).toBe(30000);
    expect(kit.variants).toHaveLength(3);
    const pack = products.find((p) => p.externalId === "lpv-pack-mayorista")!;
    expect(pack.variants).toHaveLength(9);
    expect(pack.variants.map((v) => Number(v.price)).sort((a, b) => a - b)).toEqual([90000, 90000, 90000, 165600, 165600, 165600, 302400, 302400, 302400]);
    expect(JSON.stringify([products.map((p) => p.name), products.map((p) => p.description)])).not.toMatch(/mini p[óo]ster/i);

    // Envío: $15.000, gratis desde $120.000.
    const zone = await prisma.shippingZone.findFirstOrThrow({ where: { brandId }, include: { rates: true } });
    expect(Number(pickShippingRate(zone.rates, { orderAmountCents: 6000 * 100, weightKg: 0 })!.price)).toBe(15000);
    expect(Number(pickShippingRate(zone.rates, { orderAmountCents: 120000 * 100, weightKg: 0 })!.price)).toBe(0);

    // Diseño, menú, página de inicio.
    const theme = parseThemeConfig((await prisma.brandTheme.findUniqueOrThrow({ where: { brandId } })).publishedConfig);
    expect(theme.colors.fondo).toBe("#F6EEDC");
    expect(theme.typography.headingFont).toBe("Playfair Display");
    expect((await prisma.storefrontMenuItem.findMany({ where: { brandId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] })).map((m) => m.label)).toEqual(["Postales", "Mayoristas"]);
    expect(await prisma.storefrontSection.count({ where: { brandId } })).toBe(3);
    expect(await prisma.storePage.count({ where: { brandId, slug: "mayoristas" } })).toBe(1);

    // Repetir no duplica nada.
    await applyLaPalmeraViajeraPreset(brandId);
    expect(await prisma.product.count({ where: { brandId } })).toBe(20);
    expect(await prisma.shippingZone.count({ where: { brandId } })).toBe(1);
    expect(await prisma.brandCollection.count({ where: { brandId } })).toBe(1);
    expect(await prisma.storefrontSection.count({ where: { brandId } })).toBe(3);
  });

  it("reemplaza las secciones en blanco que deja copiar otra tienda, pero no las editadas", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const source = await createBrand();
    await prisma.storefrontSection.createMany({
      data: [{ brandId: source.id, type: "BANNER", position: 0, config: { title: "Hola H", slides: [] } }],
    });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG, copyFromBrandId: source.id });
    const brandId = user.brandProfile!.id;
    expect(await prisma.storefrontSection.count({ where: { brandId } })).toBe(1);

    await applyLaPalmeraViajeraPreset(brandId);
    expect((await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } })).map((x) => x.type)).toEqual(["TEXT", "FEATURED_COLLECTION", "TEXT"]);

    // Si la marca edita una, repetir la plantilla no la pisa.
    const first = await prisma.storefrontSection.findFirstOrThrow({ where: { brandId }, orderBy: { position: "asc" } });
    await prisma.storefrontSection.update({ where: { id: first.id }, data: { config: { heading: "Mi título", body: "" } } });
    await applyLaPalmeraViajeraPreset(brandId);
    expect((await prisma.storefrontSection.findUniqueOrThrow({ where: { id: first.id } })).config).toEqual({ heading: "Mi título", body: "" });
  });

  it("no se aplica a otra tienda", async () => {
    const other = await createBrand();
    await expect(applyLaPalmeraViajeraPreset(other.id)).rejects.toThrow(/solo para la tienda/);
  });
});

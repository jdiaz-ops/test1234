import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { createManualProduct } from "@/server/services/brand-store-product-service";
import { applyPalmeraMenuColeccionesEnteras, applyPalmeraPostalesSueltas, applyPalmeraSurtidosSantaMarta } from "@/server/services/store-presets/lapalmeraviajera-postales";
import { hasDb } from "./helpers";

describe.skipIf(!hasDb)("postales sueltas en la portada", () => {
  it("va justo encima de «Una colección, una pared», una postal por colección, y no se repite", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "postales-sueltas-test" } });
    const user = await createBrandManually({ companyName: "Postales Sueltas Test", storefrontSlug: "postales-sueltas-test" });
    const brandId = user.brandProfile!.id;
    expect(await applyPalmeraPostalesSueltas(brandId)).toBe("later");
    await prisma.storefrontSection.create({ data: { brandId, position: 0, enabled: true, type: "CUSTOM_BLOCK", config: { name: "¿Qué postal buscas hoy?", layout: "postcards", items: [] } } });
    await prisma.storefrontSection.create({ data: { brandId, position: 1, enabled: true, type: "CUSTOM_BLOCK", config: { name: "Una colección, una pared", layout: "postcards", items: [] } } });
    expect(await applyPalmeraPostalesSueltas(brandId)).toBe("later"); // sin postales
    for (const prefix of ["VIR", "AVE", "FLO", "CTG", "MAR", "PBA"]) {
      await createManualProduct(brandId, { name: `Postal ${prefix} · Serigrafía`, slug: `serigrafia-${prefix}`, price: 6000, stock: 10, status: "ACTIVE", images: [`https://pub-x.r2.dev/s-${prefix}.webp`], externalId: `lpv-${prefix}-A1`, attributes: { Estilo: "Serigrafía", Colección: prefix } });
      await createManualProduct(brandId, { name: `Postal ${prefix} · Óleo`, slug: `oleo-${prefix}`, price: 6000, stock: 10, status: "ACTIVE", images: [`https://pub-x.r2.dev/o-${prefix}.webp`], externalId: `lpv-${prefix}-A2`, attributes: { Estilo: "Óleo", Colección: prefix } });
    }
    // Una colección con muchas óleo: en la reserva entran a lo sumo 4 de ella.
    for (const n of [3, 4, 5, 6]) {
      await createManualProduct(brandId, { name: `Postal VIR${n} · Óleo`, slug: `oleo-VIR${n}`, price: 6000, stock: 10, status: "ACTIVE", images: [`https://pub-x.r2.dev/o-VIR${n}.webp`], externalId: `lpv-VIR-A${n + 1}`, attributes: { Estilo: "Óleo", Colección: "VIR" } });
    }
    expect(await applyPalmeraPostalesSueltas(brandId)).toBe("done");
    expect(await applyPalmeraPostalesSueltas(brandId)).toBe("done");
    const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
    expect(sections.map((s) => (s.config as { name: string }).name)).toEqual(["¿Qué postal buscas hoy?", "Postales sueltas", "Una colección, una pared"]);
    const items = (sections[1].config as { items: { imageUrl: string; link: string; text: string; title: string }[] }).items;
    const config = sections[1].config as { pool: unknown[]; sample: number; items: unknown[] };
    expect(config.sample).toBe(12);
    expect(config.pool).toHaveLength(9); // 4 de VIR + 1 de cada una de las otras 5
    expect(items).toHaveLength(9);
    expect(items.every((i) => i.imageUrl.includes("/o-"))).toBe(true);
    expect(items[0].link).toMatch(/^\/products\/oleo-/);
    expect(items[0].text).toBe("");
    expect((items[0] as { buttonText?: string }).buttonText).toBe("Estilo: Óleo");
    expect(items.some((i) => /\$/.test(i.text))).toBe(false);
  });

  it("el menú «Series de 6 postales» pasa a «Colecciones enteras» y no se repite", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "menu-enteras-test" } });
    const user = await createBrandManually({ companyName: "Menu Enteras Test", storefrontSlug: "menu-enteras-test" });
    const brandId = user.brandProfile!.id;
    expect(await applyPalmeraMenuColeccionesEnteras(brandId)).toBe("later");
    const item = await prisma.storefrontMenuItem.create({ data: { brandId, label: "Series de 6 postales", url: "/coleccion/series-de-6", position: 0 } });
    expect(await applyPalmeraMenuColeccionesEnteras(brandId)).toBe("done");
    expect(await applyPalmeraMenuColeccionesEnteras(brandId)).toBe("done");
    expect(await prisma.storefrontMenuItem.findUniqueOrThrow({ where: { id: item.id } })).toMatchObject({ label: "Colecciones enteras", url: "/coleccion/series-de-6" });
  });

  it("los surtidos de Santa Marta Clásica se etiquetan con el lugar, una sola vez", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "surtidos-sm-test" } });
    const user = await createBrandManually({ companyName: "Surtidos SM Test", storefrontSlug: "surtidos-sm-test" });
    const brandId = user.brandProfile!.id;
    for (const style of ["Óleo", "Serigrafía"]) {
      await createManualProduct(brandId, { name: `Santa Marta Clásica · ${style}`, slug: `surtido-sm-${style}`.replace("í", "i").replace("Ó", "O").toLowerCase(), price: 90000, stock: 5, status: "ACTIVE", images: ["https://pub-x.r2.dev/sm.webp"], externalId: `lpv-${style === "Óleo" ? "A" : "B"}-PACK`, attributes: { Tipo: "Mayoristas", Estilo: style } });
    }
    await createManualProduct(brandId, { name: "Aves · Óleo", slug: "surtido-aves-oleo", price: 90000, stock: 5, status: "ACTIVE", images: ["https://pub-x.r2.dev/a.webp"], externalId: "lpv-AVE-PACK", attributes: { Tipo: "Mayoristas" } });
    expect(await applyPalmeraSurtidosSantaMarta(brandId)).toBe(2);
    expect(await applyPalmeraSurtidosSantaMarta(brandId)).toBe(0);
    expect(await prisma.productDestination.count({ where: { brandId, slug: "santa-marta" } })).toBe(2);
  });
});

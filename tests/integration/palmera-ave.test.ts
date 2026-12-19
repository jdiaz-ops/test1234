import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { applyLaPalmeraViajeraPreset, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { applyPalmeraAjustes } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { publishCollectionSpec, stylesOf } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { NEW_COLLECTIONS } from "@/server/services/store-presets/lapalmeraviajera-colecciones";
import { listStorefrontMenuTree } from "@/server/services/store-page-service";
import { hasDb } from "./helpers";

const ave = NEW_COLLECTIONS.find((c) => c.prefix === "AVE")!;
const vir = NEW_COLLECTIONS.find((c) => c.prefix === "VIR")!;

describe("colección 21: Aves de la Sierra Nevada (AVE)", () => {
  it("cada colección puede llamar distinto a las letras D y E, sin cambiar Vírgenes de Colombia", () => {
    expect(stylesOf(ave).map((s) => s.name)).toEqual(["Óleo", "Serigrafía", "Minimal de línea", "Lámina de naturalista", "Papel recortado"]);
    expect(stylesOf(vir).map((s) => s.name)).toEqual(["Óleo", "Serigrafía", "Minimal de línea", "Vitral", "Retablo popular"]);
  });

  it("el manifiesto trae las fotos de cada postal, serie y surtido", () => {
    expect(Object.keys(ave.photos!)).toHaveLength(30);
    expect(ave.photos!.D4).toHaveLength(7); // la postal limpia + 6 fotos
    expect(ave.photos!.D4[0]).toContain("/fotos-ave/postales/AVE-D4.png");
    expect(ave.photos!.A1[1]).toContain("/1%20Postales%20sueltas/AVE-A1/AVE-A1%20foto%201%20Portada.jpg");
    const listings = Object.entries(ave.listingPhotos!);
    expect(listings).toHaveLength(20);
    expect(ave.listingPhotos!["A-KIT"]).toHaveLength(11); // 4 de la serie + pared + 6 portadas
    expect(ave.listingPhotos!["A-KIT"][1]).toContain("Qu%C3%A9%20incluye");
    expect(ave.listingPhotos!["D-P72"]).toHaveLength(10);
    expect(ave.listingPhotos!["D-P72"][0]).toContain("L%C3%A1mina%20de%20naturalista/AVE-D-S72%20Surtido%20Tienda%2072%20postales.jpg");
    expect(JSON.stringify(ave)).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b/);
  });

  it.skipIf(!hasDb)("publica 30 postales, 5 series y 5 surtidos con fotos, menú Temas → Aves y sin las palabras viejas", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);

    expect((await publishCollectionSpec(brandId, ave)).products).toBe(40);
    expect((await publishCollectionSpec(brandId, ave)).products).toBe(0);
    const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-AVE-" } }, include: { images: { orderBy: { position: "asc" } }, variants: { orderBy: { position: "asc" } } } });
    const postales = products.filter((p) => /^lpv-AVE-[A-E][1-6]$/.test(p.externalId!));
    expect(postales).toHaveLength(30);
    expect(postales.find((p) => p.sku === "AVE-D1")).toMatchObject({ name: "Postal Colibrí ala de sable · Lámina de naturalista", stock: 100 });
    expect(postales.find((p) => p.sku === "AVE-E6")!.name).toBe("Postal Cóndor andino · Papel recortado");
    expect(postales.find((p) => p.sku === "AVE-E6")!.attributes).toMatchObject({ Estilo: "Papel recortado", Tema: "Aves", Colección: "Aves de la Sierra Nevada" });
    expect(Number(postales[0].price)).toBe(6000);
    expect(postales.every((p) => p.images.length === 0)).toBe(true); // las fotos las enlaza el paso de fotos, como en VIR

    const series = products.filter((p) => /-KIT$/.test(p.externalId!));
    expect(series.map((p) => p.sku).sort()).toEqual(["AVE-A-KIT", "AVE-B-KIT", "AVE-C-KIT", "AVE-D-KIT", "AVE-E-KIT"]);
    const serieD = series.find((p) => p.sku === "AVE-D-KIT")!;
    expect(serieD.name).toBe("Serie de 6 postales · Aves de la Sierra Nevada · Lámina de naturalista");
    expect([Number(serieD.price), Number(serieD.compareAtPrice)]).toEqual([30000, 36000]);
    expect(serieD.images).toHaveLength(11);
    expect(serieD.description).toContain("como láminas de naturalista");
    expect(serieD.stock).toBe(100);

    const surtidos = products.filter((p) => /-PACK$/.test(p.externalId!));
    expect(surtidos).toHaveLength(5);
    const surtidoE = surtidos.find((p) => p.externalId === "lpv-AVE-E-PACK")!;
    expect(surtidoE.name).toBe("Aves de la Sierra Nevada · Papel recortado");
    expect(surtidoE.optionNames).toEqual(["Tamaño"]);
    expect(surtidoE.variants.map((v) => [v.option1Value, Number(v.price), v.images.length])).toEqual([
      ["Surtido de 36 (6 de cada diseño)", 90000, 10],
      ["Surtido de 72 (12 de cada diseño)", 165600, 10],
      ["Surtido de 144 (24 de cada diseño)", 302400, 10],
    ]);
    expect(surtidoE.variants[1].images[0]).toContain("S72%20Surtido%20Tienda");
    expect(surtidoE.images[0].url).toContain("S36%20Surtido%20Starter");

    const coleccion = await prisma.brandCollection.findFirstOrThrow({ where: { brandId, slug: "aves-de-la-sierra-nevada" } });
    expect(coleccion.imageUrl).toContain("pared%20de%20postales");
    // Las series van en la colección de series que ya existe (series-de-6 o, antes del paso 029, kits-de-6): no se crea otra.
    expect((await prisma.brandCollection.findMany({ where: { brandId, slug: { in: ["series-de-6", "kits-de-6"] } } })).length).toBe(1);

    const temas = (await listStorefrontMenuTree(brandId)).find((n) => n.label === "Temas")!;
    const aves = temas.children.find((n) => n.label === "Aves")!;
    expect(aves.children.map((n) => n.label)).toEqual(["Aves de la Sierra Nevada"]);

    const visible = JSON.stringify(products.map((p) => [p.name, p.description, p.optionNames, p.attributes, p.variants.map((v) => v.option1Value), p.slug]));
    expect(visible).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b|ilustr/);
  });
});

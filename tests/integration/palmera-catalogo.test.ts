import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { parseThemeConfig } from "@/lib/brand-theme";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { applyLaPalmeraViajeraPreset, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { applyPalmeraAjustes } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { publishCollectionSpec, type CollectionSpec } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { getKitOption } from "@/server/services/product-sibling-service";
import { listStorefrontMenuTree } from "@/server/services/store-page-service";
import { hasDb } from "./helpers";

const TAYRONA: CollectionSpec = {
  prefix: "TYE",
  name: "Tayrona Esencial",
  slug: "tayrona-esencial",
  kind: "destino",
  group: "Tayrona",
  description: "Seis rincones del Tayrona.",
  designs: ["Cabo San Juan", "Playa con palmas", "Bahía Concha", "Arrecifes", "Pueblito Chairama", "Hamacas al amanecer"],
  initialStock: 40,
};

async function freshBrand() {
  await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
  const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
  return user.brandProfile!.id;
}

describe.skipIf(!hasDb)("catálogo por colecciones de La Palmera Viajera", () => {
  it("los ajustes: sin la frase del código, sin «N disponibles», códigos con prefijo y el menú por destinos", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    // Como estaba publicada antes: con la frase del código en la descripción.
    await prisma.product.updateMany({ where: { brandId, externalId: "lpv-A1" }, data: { description: "<p>Postal ilustrada de El Morro.</p><p>Código A1. Hecha en Santa Marta, con una palmera rosada escondida en la ilustración: encuéntrala.</p>" } });
    await applyPalmeraAjustes(brandId);

    const a1 = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-A1" } });
    expect(a1.description).toBe("<p>Postal ilustrada de El Morro.</p>");
    expect(a1.sku).toBe("SMC-A1");
    expect(await prisma.product.count({ where: { brandId, sku: { in: ["A1", "B2", "C6"] } } })).toBe(0);
    expect((await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-pack-mayorista" } })).name).toBe("Pack mayorista · Santa Marta Clásica");

    const theme = parseThemeConfig((await prisma.brandTheme.findUniqueOrThrow({ where: { brandId } })).publishedConfig);
    expect(theme.productDetail.showStock).toBe(false);

    const tree = await listStorefrontMenuTree(brandId);
    expect(tree.map((n) => n.label)).toEqual(["Destinos", "Temas", "Todas las postales", "Kits de 6", "Mayoristas"]);
    expect(tree[0].children.map((n) => n.label)).toEqual(["Santa Marta"]);
    expect(tree[0].children[0].children.map((n) => n.url)).toEqual(["/coleccion/santa-marta-clasica"]);

    // Kits y packs en sus colecciones; repetir no duplica nada.
    const kits = await prisma.brandCollection.findFirstOrThrow({ where: { brandId, slug: "kits-de-6" }, include: { products: true } });
    expect(kits.products).toHaveLength(1);
    await applyPalmeraAjustes(brandId);
    expect(await prisma.productBrandCollection.count({ where: { collection: { brandId, slug: "todas-las-postales" } } })).toBe(18);
    expect((await listStorefrontMenuTree(brandId)).map((n) => n.label)).toHaveLength(5);
  });

  it("una colección nueva trae sus 18 postales, su kit, su pack, su inventario compartido y su lugar en el menú", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);

    const first = await publishCollectionSpec(brandId, TAYRONA);
    expect(first.products).toBe(20);
    expect((await publishCollectionSpec(brandId, TAYRONA)).products).toBe(0);

    const postales = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-TYE-" }, sku: { startsWith: "TYE-" }, hasVariants: false } });
    expect(postales).toHaveLength(18);
    const a1 = postales.find((p) => p.sku === "TYE-A1")!;
    expect(a1.name).toBe("Cabo San Juan · Óleo");
    expect(a1.attributes).toEqual({ Estilo: "Óleo", Destino: "Tayrona", Colección: "Tayrona Esencial" });
    expect(a1.stock).toBe(40);

    // Kit: 40 de cada postal → 40 kits; pack Starter (6): 6 packs; Mayorista (24): 1.
    const kit = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-TYE-kit" }, include: { variants: true } });
    expect(Number(kit.price)).toBe(30000);
    expect(kit.variants.map((v) => v.stock)).toEqual([40, 40, 40]);
    const pack = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-TYE-pack" }, include: { variants: true } });
    const stockOf = (label: string, style: string) => pack.variants.find((v) => v.option1Value?.startsWith(label) && v.option2Value === style)!.stock;
    expect([stockOf("Starter", "Óleo"), stockOf("Tienda", "Óleo"), stockOf("Mayorista", "Óleo")]).toEqual([6, 3, 1]);

    // El menú: Destinos → Tayrona → Tayrona Esencial.
    const tree = await listStorefrontMenuTree(brandId);
    const destinos = tree.find((n) => n.label === "Destinos")!;
    expect(destinos.children.map((n) => n.label)).toEqual(["Santa Marta", "Tayrona"]);
    expect(destinos.children[1].children.map((n) => n.label)).toEqual(["Tayrona Esencial"]);

    // Un tema con familia: Temas → Aves → la colección; sin familia, directo en Temas.
    await publishCollectionSpec(brandId, { ...TAYRONA, prefix: "AVS", name: "Aves de la Sierra Nevada", slug: "aves-de-la-sierra-nevada", kind: "tema", group: "Aves", designs: ["Cotorra", "Estrellita", "Ala de sable", "Tucán", "Guacamaya", "Cóndor"] });
    await publishCollectionSpec(brandId, { ...TAYRONA, prefix: "HAB", name: "Hablar costeño", slug: "hablar-costeno", kind: "tema", group: undefined, designs: ["Ajá", "Mi llave", "Qué hubo", "Eche", "Ve", "Sabroso"] });
    const temas = (await listStorefrontMenuTree(brandId)).find((n) => n.label === "Temas")!;
    expect(temas.children.map((n) => n.label)).toEqual(["Aves", "Hablar costeño"]);
    expect(temas.children[0].children.map((n) => n.label)).toEqual(["Aves de la Sierra Nevada"]);

    // La postal ofrece el kit de su colección, en su estilo.
    await prisma.product.updateMany({ where: { brandId, externalId: "lpv-TYE-kit" }, data: { status: "ACTIVE", available: true } });
    const option = await getKitOption(brandId, a1.id);
    expect(option).toMatchObject({ name: "Kit de 6 postales · Tayrona Esencial", price: 30000, soldOut: false });
    expect(decodeURIComponent(option!.query)).toBe("Estilo=Óleo");
  });
});

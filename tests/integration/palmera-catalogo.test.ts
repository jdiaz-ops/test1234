import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { parseThemeConfig } from "@/lib/brand-theme";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { applyLaPalmeraViajeraPreset, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { applyPalmeraAjustes, applyPalmeraOrden, applyPalmeraInventarioYTextos } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { publishCollectionSpec, type CollectionSpec } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { getKitOption } from "@/server/services/product-sibling-service";
import { getPublicBrandCollection } from "@/server/services/brand-collection-service";
import { getRelatedProducts, searchStorefrontProducts } from "@/server/services/store-order-service";
import { listStorefrontMenuTree } from "@/server/services/store-page-service";
import { applyPalmeraListings } from "@/server/services/store-presets/lapalmeraviajera-listings";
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

  it("el orden: kit arriba, luego óleo 1 a 6, serigrafía 1 a 6, minimal 1 a 6, y los packs solo en Mayoristas", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    // Como quedó publicada antes: la colección de packs con el link equivocado.
    await prisma.brandCollection.updateMany({ where: { brandId, slug: "mayoristas" }, data: { slug: "packs-mayoristas", name: "Packs mayoristas" } });
    await applyPalmeraOrden(brandId);
    await prisma.product.updateMany({ where: { brandId }, data: { status: "ACTIVE", available: true, stock: 50 } });
    await prisma.productVariant.updateMany({ where: { product: { brandId } }, data: { stock: 5 } });

    const clasica = await getPublicBrandCollection(brandId, "santa-marta-clasica", { showSoldOut: true });
    const names = clasica!.products.map((p) => p.product.name);
    expect(names[0]).toBe("Kit de 6 postales · Santa Marta Clásica");
    const styleOf = (name: string) => name.split(" · ").pop();
    expect(names.slice(1).map(styleOf)).toEqual([
      ...Array(6).fill("Óleo"),
      ...Array(6).fill("Serigrafía"),
      ...Array(6).fill("Minimal de línea"),
    ]);
    // Dentro de cada estilo, los diseños van en el mismo orden (1 a 6).
    const designs = (from: number) => names.slice(from, from + 6).map((n) => n.split(" · ")[0]);
    expect(designs(7)).toEqual(designs(1));
    expect(designs(13)).toEqual(designs(1));
    expect(designs(1)[0]).toBe("El Morro");
    const mayoristas = await getPublicBrandCollection(brandId, "mayoristas", { showSoldOut: true });
    expect(mayoristas!.products.map((p) => p.product.name)).toEqual(["Pack mayorista · Santa Marta Clásica"]);

    // Los packs no salen en el buscador ni en «productos similares».
    expect((await searchStorefrontProducts(brandId, "Pack", { showSoldOut: true })).map((p) => p.name)).toEqual([]);
    const morro = await prisma.product.findFirstOrThrow({ where: { brandId, sku: "SMC-A1" } });
    const related = await getRelatedProducts(brandId, morro.id, 50, { showSoldOut: true });
    expect(related.some((p) => p.name.startsWith("Pack"))).toBe(false);
  });

  it("inventario: 100 por postal, sin la frase «sin IVA», y el pack sale del inventario de las postales", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await prisma.product.updateMany({ where: { brandId, externalId: "lpv-pack-mayorista" }, data: { description: "<p>Hola.</p><p>Precios sin IVA.</p>" } });
    await applyPalmeraInventarioYTextos(brandId);
    const postales = await prisma.product.findMany({ where: { brandId, externalId: { in: ["lpv-A1", "lpv-B3", "lpv-C6"] } } });
    expect(postales.map((p) => p.stock)).toEqual([100, 100, 100]);
    const all = await prisma.product.findMany({ where: { brandId }, select: { description: true } });
    expect(all.some((p) => (p.description ?? "").includes("sin IVA"))).toBe(false);
    const cols = await prisma.brandCollection.findMany({ where: { brandId }, select: { description: true } });
    expect(cols.some((c) => (c.description ?? "").includes("sin IVA"))).toBe(false);
    const pack = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-pack-mayorista" }, include: { variants: true } });
    expect(pack.variants.every((v) => (v.stock ?? 0) > 0)).toBe(true);
  });

  it("una colección nueva trae sus 18 postales, su kit, su pack, su inventario compartido y su lugar en el menú", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);

    const first = await publishCollectionSpec(brandId, TAYRONA);
    expect(first.products).toBe(30); // 18 postales + 3 estilos × (kit + 3 packs)
    expect((await publishCollectionSpec(brandId, TAYRONA)).products).toBe(0);

    const postales = (await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-TYE-" }, sku: { startsWith: "TYE-" }, hasVariants: false } })).filter((p) => /^lpv-TYE-[ABC][1-6]$/.test(p.externalId ?? ""));
    expect(postales).toHaveLength(18);
    const a1 = postales.find((p) => p.sku === "TYE-A1")!;
    expect(a1.name).toBe("Cabo San Juan · Óleo");
    expect(a1.attributes).toEqual({ Estilo: "Óleo", Destino: "Tayrona", Colección: "Tayrona Esencial" });
    expect(a1.stock).toBe(40);

    // Un kit y tres packs por estilo, con sus códigos y su inventario compartido:
    // 40 de cada postal → 40 kits; Starter (6 de cada una): 6; Tienda (12): 3; Mayorista (24): 1.
    const listing = (letter: string, code: string) => prisma.product.findFirstOrThrow({ where: { brandId, externalId: `lpv-TYE-${letter}-${code}` } });
    const kit = await listing("A", "KIT");
    expect(kit).toMatchObject({ sku: "TYE-A-KIT", name: "Kit de 6 postales · Tayrona Esencial · Óleo", status: "DRAFT", hasVariants: false });
    expect(Number(kit.price)).toBe(30000);
    const stocks = await Promise.all(["KIT", "P36", "P72", "P144"].map(async (code) => (await listing("A", code)).stock));
    expect(stocks).toEqual([40, 6, 3, 1]);
    expect((await listing("B", "P36")).sku).toBe("TYE-B-P36");
    expect(Number((await listing("A", "P36")).price)).toBe(90000);
    expect(Number((await listing("A", "P72")).price)).toBe(165600);
    expect(Number((await listing("A", "P144")).price)).toBe(302400);
    // El kit va en la colección y en Kits de 6; los packs solo en Mayoristas.
    const slugsOf = async (code: string) => (await prisma.productBrandCollection.findMany({ where: { productId: (await listing("A", code)).id }, include: { collection: true } })).map((r) => r.collection.slug).sort();
    expect(await slugsOf("KIT")).toEqual(["kits-de-6", "tayrona-esencial", "todas-las-postales"]);
    expect(await slugsOf("P72")).toEqual(["mayoristas"]);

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
    await prisma.product.updateMany({ where: { brandId, externalId: { in: ["lpv-TYE-A-KIT", "lpv-TYE-B-KIT"] } }, data: { status: "ACTIVE", available: true } });
    const option = await getKitOption(brandId, a1.id);
    expect(option).toMatchObject({ name: "Kit de 6 postales · Tayrona Esencial · Óleo", price: 30000, soldOut: false, query: "" });
  });
});

describe.skipIf(!hasDb)("kits y packs de la Colección 1 por estilo", () => {
  it("el óleo trae SMC-A-KIT, P36, P72 y P144 con sus 4 fotos, el kit viejo pasa a borrador y el kit va primero", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await applyPalmeraOrden(brandId);
    await applyPalmeraInventarioYTextos(brandId);

    expect(await applyPalmeraListings(brandId)).toBe(12);
    expect(await applyPalmeraListings(brandId)).toBe(0);
    const skus = (await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-SMC-" } }, orderBy: { sku: "asc" } })).map((p) => p.sku);
    expect(skus).toHaveLength(12);
    expect(skus).toEqual(expect.arrayContaining(["SMC-A-KIT", "SMC-B-KIT", "SMC-C-KIT", "SMC-C-P144", "SMC-B-P36", "SMC-A-P72"]));
    const p36 = await prisma.product.findFirstOrThrow({ where: { brandId, sku: "SMC-A-P36" }, include: { images: { orderBy: { position: "asc" } } } });
    expect(p36.images).toHaveLength(11); // 4 + pared de postales + 6 portadas
    expect(p36.images[4].url).toContain("166Bf3_h80wAytLt2PM0imDwFDr_B34PR");
    expect(p36.images[5].url).toContain("1Ecyrhp7zl_HLS-qbxEExTaR76Ze53inh");
    // Un listado que ya tenía solo 4 fotos recibe las demás al final.
    const kitA = await prisma.product.findFirstOrThrow({ where: { brandId, sku: "SMC-A-KIT" } });
    await prisma.productImage.deleteMany({ where: { productId: kitA.id, position: { gte: 4 } } });
    await applyPalmeraListings(brandId);
    expect(await prisma.productImage.count({ where: { productId: kitA.id } })).toBe(11);
    expect(p36.images[0].url).toContain("1OUdfa4CksgcyLC9ZxzwWaWi2aRvMek1F");
    expect(Number(p36.price)).toBe(90000);
    expect(p36.stock).toBe(16); // 100 de cada postal ÷ 6
    expect((await prisma.product.findFirstOrThrow({ where: { brandId, sku: "SMC-A-P144" } })).stock).toBe(4);
    expect((await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-kit-6" } })).status).toBe("DRAFT");

    await prisma.product.updateMany({ where: { brandId }, data: { status: "ACTIVE", available: true } });
    await prisma.product.updateMany({ where: { brandId, externalId: { in: ["lpv-kit-6", "lpv-pack-mayorista"] } }, data: { status: "DRAFT", available: false } });
    const clasica = await getPublicBrandCollection(brandId, "santa-marta-clasica", { showSoldOut: true });
    const names = clasica!.products.map((p) => p.product.name);
    expect(names.slice(0, 3)).toEqual(["Kit de 6 postales · Santa Marta Clásica · Óleo", "Kit de 6 postales · Santa Marta Clásica · Serigrafía", "Kit de 6 postales · Santa Marta Clásica · Minimal de línea"]);
    expect(names).toHaveLength(21); // 3 kits + 18 postales
    expect((await getPublicBrandCollection(brandId, "mayoristas", { showSoldOut: true }))!.products.map((p) => p.product.name)).toHaveLength(9);
    // «Todas las postales»: arriba los 3 kits, luego las 18 postales por estilo.
    const todas = (await getPublicBrandCollection(brandId, "todas-las-postales", { showSoldOut: true }))!.products.map((p) => p.product.name);
    expect(todas).toHaveLength(21);
    expect(todas.slice(0, 3).every((n) => n.startsWith("Kit de 6"))).toBe(true);
    expect(todas[3].endsWith("Óleo")).toBe(true);
    expect(todas[20].endsWith("Minimal de línea")).toBe(true);
    const a1 = await prisma.product.findFirstOrThrow({ where: { brandId, sku: "SMC-A1" } });
    expect((await getKitOption(brandId, a1.id))?.name).toBe("Kit de 6 postales · Santa Marta Clásica · Óleo");
  });
});

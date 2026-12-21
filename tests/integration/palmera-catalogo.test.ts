import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { parseThemeConfig } from "@/lib/brand-theme";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { applyLaPalmeraViajeraPreset, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { applyPalmeraAjustes, applyPalmeraOrden, applyPalmeraInventarioYTextos, applyPalmeraNombresDePack, applyPalmeraDescripciones, applyPalmeraSinCuadroQueIncluye, applyPalmeraPrecioTachadoKits, applyPalmeraTitulosConPostal, applyPalmeraWhatsapp, applyPalmeraPortada, applyPalmeraAjustesPortada, applyPalmeraNombreEnEncabezado, applyPalmeraOcultarWhatsapp, applyPalmeraBanners, applyPalmeraValores, applyPalmeraFraseDeMarca, applyPalmeraSerieYSurtido, applyPalmeraSinTextoEnColecciones, applyPalmeraSlugsYPaginas, applyPalmeraImagenesVocabulario, applyPalmeraSurtidosPorNumero } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { publishCollectionSpec, type CollectionSpec } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { getKitOption } from "@/server/services/product-sibling-service";
import { getPublicBrandCollection } from "@/server/services/brand-collection-service";
import { getRelatedProducts, searchStorefrontProducts } from "@/server/services/store-order-service";
import { listStorefrontMenuTree } from "@/server/services/store-page-service";
import { applyPalmeraListings, applyPalmeraPackFotos, SMC_COLLECTION } from "@/server/services/store-presets/lapalmeraviajera-listings";
import { NEW_COLLECTIONS } from "@/server/services/store-presets/lapalmeraviajera-colecciones";
import { resolveRedirect } from "@/server/services/storefront-redirect-service";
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
    // «Destinos» va dentro de «Temas»; arriba de todo, «Ver todas las postales» y las series de 6.
    expect(tree.map((n) => n.label)).toEqual(["Temas", "Mayoristas"]);
    expect(tree[0].children.map((n) => n.label)).toEqual(["Ver todas las postales", "Series de 6 postales", "Destinos"]);
    expect(tree[0].children.map((n) => n.url)).toEqual(["/coleccion/todas-las-postales", "/coleccion/kits-de-6", "#"]);
    expect(tree[0].children[2].children.map((n) => n.url)).toEqual(["/coleccion/santa-marta-clasica"]);

    // Kits y packs en sus colecciones; repetir no duplica nada.
    const kits = await prisma.brandCollection.findFirstOrThrow({ where: { brandId, slug: "kits-de-6" }, include: { products: true } });
    expect(kits.products).toHaveLength(1);
    await applyPalmeraAjustes(brandId);
    expect(await prisma.productBrandCollection.count({ where: { collection: { brandId, slug: "todas-las-postales" } } })).toBe(18);
    expect((await listStorefrontMenuTree(brandId)).map((n) => n.label)).toHaveLength(2); // Temas y Mayoristas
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
    expect(first.products).toBe(24); // 18 postales + 3 estilos × (kit + producto de packs)
    expect((await publishCollectionSpec(brandId, TAYRONA)).products).toBe(0);

    const postales = (await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-TYE-" }, sku: { startsWith: "TYE-" }, hasVariants: false } })).filter((p) => /^lpv-TYE-[ABC][1-6]$/.test(p.externalId ?? ""));
    expect(postales).toHaveLength(18);
    const a1 = postales.find((p) => p.sku === "TYE-A1")!;
    expect(a1.name).toBe("Postal Cabo San Juan · Óleo");
    expect(a1.attributes).toEqual({ Estilo: "Óleo", Destino: "Tayrona", Colección: "Tayrona Esencial" });
    expect(a1.stock).toBe(40);

    // Un kit y tres packs por estilo, con sus códigos y su inventario compartido:
    // 40 de cada postal → 40 kits; Starter (6 de cada una): 6; Tienda (12): 3; Mayorista (24): 1.
    const listing = (letter: string, code: string) => prisma.product.findFirstOrThrow({ where: { brandId, externalId: `lpv-TYE-${letter}-${code}` }, include: { variants: { orderBy: { position: "asc" } } } });
    const kit = await listing("A", "KIT");
    expect(kit).toMatchObject({ sku: "TYE-A-KIT", name: "Serie de 6 postales · Tayrona Esencial · Óleo", status: "DRAFT", hasVariants: false });
    expect(Number(kit.price)).toBe(30000);
    expect(kit.stock).toBe(40);
    // Un solo producto de packs por estilo, con 3 opciones: Starter, Tienda y Mayorista.
    const pack = await listing("A", "PACK");
    expect(pack).toMatchObject({ name: "Tayrona Esencial · Óleo", hasVariants: true });
    expect(pack.variants.map((v) => [v.sku, Number(v.price), v.stock])).toEqual([["TYE-A-P36", 90000, 6], ["TYE-A-P72", 165600, 3], ["TYE-A-P144", 302400, 1]]);
    expect((await listing("B", "PACK")).variants[0].sku).toBe("TYE-B-P36");
    expect(await prisma.product.count({ where: { brandId, externalId: { in: ["lpv-TYE-A-P36", "lpv-TYE-A-P72"] } } })).toBe(0);
    // El kit va en la colección y en Kits de 6 (no en Todas, que es solo de postales sueltas); los packs solo en Mayoristas.
    const slugsOf = async (letter: string, code: string) => (await prisma.productBrandCollection.findMany({ where: { productId: (await listing(letter, code)).id }, include: { collection: true } })).map((r) => r.collection.slug).sort();
    expect(await slugsOf("A", "KIT")).toEqual(["kits-de-6", "tayrona-esencial"]);
    expect(await slugsOf("A", "PACK")).toEqual(["mayoristas"]);

    // El menú: Temas → Destinos → Tayrona Esencial (los lugares cuelgan directo de Destinos).
    const tree = await listStorefrontMenuTree(brandId);
    const destinos = tree.find((n) => n.label === "Temas")!.children.find((n) => n.label === "Destinos")!;
    expect(destinos.children.map((n) => n.label)).toEqual(["Santa Marta Clásica", "Tayrona Esencial"]);

    // Un tema con familia: Temas → Aves → la colección; sin familia, directo en Temas.
    await publishCollectionSpec(brandId, { ...TAYRONA, prefix: "AVS", name: "Aves de la Sierra Nevada", slug: "aves-de-la-sierra-nevada", kind: "tema", group: "Aves", designs: ["Cotorra", "Estrellita", "Ala de sable", "Tucán", "Guacamaya", "Cóndor"] });
    await publishCollectionSpec(brandId, { ...TAYRONA, prefix: "HAB", name: "Hablar costeño", slug: "hablar-costeno", kind: "tema", group: undefined, designs: ["Ajá", "Mi llave", "Qué hubo", "Eche", "Ve", "Sabroso"] });
    const temas = (await listStorefrontMenuTree(brandId)).find((n) => n.label === "Temas")!;
    expect(temas.children.map((n) => n.label)).toEqual(["Ver todas las postales", "Series de 6 postales", "Destinos", "Aves", "Hablar costeño"]);
    expect(temas.children[3].children.map((n) => n.label)).toEqual(["Aves de la Sierra Nevada"]);

    // La postal ofrece el kit de su colección, en su estilo.
    await prisma.product.updateMany({ where: { brandId, externalId: { in: ["lpv-TYE-A-KIT", "lpv-TYE-B-KIT"] } }, data: { status: "ACTIVE", available: true } });
    const option = await getKitOption(brandId, a1.id);
    expect(option).toMatchObject({ name: "Serie de 6 postales · Tayrona Esencial · Óleo", price: 30000, soldOut: false, query: "" });
  });
});

describe.skipIf(!hasDb)("kits y packs de la Colección 1 por estilo", () => {
  it("los 3 estilos traen su kit y un producto de packs con 3 opciones, el kit viejo pasa a borrador y los kits van primero", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await applyPalmeraOrden(brandId);
    await applyPalmeraInventarioYTextos(brandId);

    // Un kit y un producto de packs por estilo (3 opciones), no un producto por pack.
    expect(await applyPalmeraListings(brandId)).toBe(6);
    expect(await applyPalmeraListings(brandId)).toBe(0);
    const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-SMC-" } }, orderBy: { externalId: "asc" } });
    expect(products.map((p) => p.externalId)).toEqual(["lpv-SMC-A-KIT", "lpv-SMC-A-PACK", "lpv-SMC-B-KIT", "lpv-SMC-B-PACK", "lpv-SMC-C-KIT", "lpv-SMC-C-PACK"]);
    const pack = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-SMC-A-PACK" }, include: { images: { orderBy: { position: "asc" } }, variants: { orderBy: { position: "asc" } } } });
    expect(pack.variants[0].option1Value).toBe("Surtido de 36 (6 de cada diseño)");
    expect(pack.variants.map((v) => [v.sku, Number(v.price), v.stock])).toEqual([["SMC-A-P36", 90000, 16], ["SMC-A-P72", 165600, 8], ["SMC-A-P144", 302400, 4]]);
    expect(pack.variants[2].imageUrl).toContain("1Sn9YkjnwaeymAVvzrJs_81SRH_0tHE85"); // portada del pack Mayorista
    // Un pack con el texto anterior de la opción lo recibe nuevo.
    await prisma.productVariant.update({ where: { id: pack.variants[1].id }, data: { option1Value: "Tienda · 72 postales" } });
    await applyPalmeraNombresDePack(brandId);
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: pack.variants[1].id } })).option1Value).toBe("Surtido de 72 (12 de cada diseño)");
    // Descripciones nuevas, con las unidades por referencia y el bloque «Qué incluye».
    await applyPalmeraDescripciones(brandId, [SMC_COLLECTION]);
    const described = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-SMC-A-PACK" } });
    expect(described.description).not.toMatch(/pintadas|fajilla|c\/u|Puedes combinar/);
    expect(described.description).toContain("Playa Blanca");
    // El cuadro «Qué incluye cada pack» ya no existe (y se quita de los que lo tenían).
    expect(described.includesItems).toHaveLength(0);
    await prisma.product.update({ where: { id: described.id }, data: { includesTitle: "Qué incluye cada pack", includesItems: ["a"] } });
    await applyPalmeraSinCuadroQueIncluye(brandId);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: described.id } })).includesTitle).toBeNull();
    // La galería del producto es la del Starter (11 fotos) y cada opción trae las suyas, exactas.
    expect(pack.images).toHaveLength(11);
    expect(pack.images[0].url).toContain("1OUdfa4CksgcyLC9ZxzwWaWi2aRvMek1F");
    expect(pack.images[4].url).toContain("166Bf3_h80wAytLt2PM0imDwFDr_B34PR");
    expect(pack.variants.map((v) => v.images.length)).toEqual([11, 11, 11]);
    expect(pack.variants[0].images[1]).toContain("1RH6Sh4R1gcOSTwgeyq7hpha4ffBc_hTe"); // «qué incluye» del Starter
    expect(pack.variants[1].images[1]).toContain("1HelTcK63ov4GCCCAkcAlkPHu_EbVAk1P"); // el del Tienda
    expect(pack.variants[2].images[3]).toContain("1ThEmH4-2qqsu4yYsNRyrY4OyfQK9Ha_f"); // el escritorio del Mayorista
    expect(pack.variants[1].images.some((u) => u.includes("1RH6Sh4R1gcOSTwgeyq7hpha4ffBc_hTe"))).toBe(false);
    // Un pack con la galería anterior (13 fotos mezcladas, ya copiadas) se reparte sin volver a Drive salvo los escritorios.
    const old = ["https://blob.test/s0.jpg", "https://blob.test/s1.jpg", "https://blob.test/t1.jpg", "https://blob.test/m1.jpg", "https://blob.test/frente.jpg", "https://blob.test/s3.jpg", "https://blob.test/pared.jpg", ...[1, 2, 3, 4, 5, 6].map((n) => `https://blob.test/p${n}.jpg`)];
    await prisma.productImage.deleteMany({ where: { productId: pack.id } });
    await prisma.productImage.createMany({ data: old.map((url, position) => ({ productId: pack.id, url, position })) });
    await prisma.productVariant.updateMany({ where: { productId: pack.id }, data: { images: [] } });
    await applyPalmeraPackFotos(brandId);
    const fixed = await prisma.product.findFirstOrThrow({ where: { id: pack.id }, include: { images: { orderBy: { position: "asc" } }, variants: { orderBy: { position: "asc" } } } });
    expect(fixed.images.map((i) => i.url).slice(0, 4)).toEqual(["https://blob.test/s0.jpg", "https://blob.test/s1.jpg", "https://blob.test/frente.jpg", "https://blob.test/s3.jpg"]);
    expect(fixed.variants[1].images.slice(0, 3)).toContain("https://blob.test/t1.jpg");
    expect(fixed.variants[1].images[3]).toContain("drive.google.com"); // el escritorio del Tienda
    expect(fixed.variants[2].images).not.toContain("https://blob.test/t1.jpg");
    expect(fixed.variants.map((v) => v.images.length)).toEqual([11, 11, 11]);
    expect(Number(pack.price)).toBe(90000);
    // El kit que ya tenía solo 4 fotos recibe las demás al final.
    const kitA = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-SMC-A-KIT" } });
    await prisma.productImage.deleteMany({ where: { productId: kitA.id, position: { gte: 4 } } });
    await applyPalmeraListings(brandId);
    expect(await prisma.productImage.count({ where: { productId: kitA.id } })).toBe(11);
    // SEO: «Postal» en el título de las postales y los packs (el link no cambia).
    const a1Before = await prisma.product.findFirstOrThrow({ where: { brandId, sku: "SMC-A1" } });
    await applyPalmeraTitulosConPostal(brandId);
    await applyPalmeraTitulosConPostal(brandId);
    const a1After = await prisma.product.findFirstOrThrow({ where: { brandId, sku: "SMC-A1" } });
    expect(a1After.name).toBe(`Postal ${a1Before.name}`);
    expect(a1After.slug).toBe(a1Before.slug);
    expect((await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-SMC-A-PACK" } })).name).toBe("Santa Marta Clásica · Óleo");
    expect((await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-kit-6" } })).status).toBe("DRAFT");
    // Los kits: $30.000 con los $36.000 tachados (también los que ya existían sin precio tachado).
    expect(Number(kitA.price)).toBe(30000);
    expect(Number((await prisma.product.findUniqueOrThrow({ where: { id: kitA.id } })).compareAtPrice)).toBe(36000);
    await prisma.product.update({ where: { id: kitA.id }, data: { compareAtPrice: null } });
    await applyPalmeraPrecioTachadoKits(brandId);
    expect(Number((await prisma.product.findUniqueOrThrow({ where: { id: kitA.id } })).compareAtPrice)).toBe(36000);

    await prisma.product.updateMany({ where: { brandId }, data: { status: "ACTIVE", available: true } });
    await prisma.product.updateMany({ where: { brandId, externalId: { in: ["lpv-kit-6", "lpv-pack-mayorista"] } }, data: { status: "DRAFT", available: false } });
    const clasica = await getPublicBrandCollection(brandId, "santa-marta-clasica", { showSoldOut: true });
    const names = clasica!.products.map((p) => p.product.name);
    expect(names.slice(0, 3)).toEqual(["Serie de 6 postales · Santa Marta Clásica · Óleo", "Serie de 6 postales · Santa Marta Clásica · Serigrafía", "Serie de 6 postales · Santa Marta Clásica · Minimal de línea"]);
    expect(names).toHaveLength(21); // 3 kits + 18 postales
    expect((await getPublicBrandCollection(brandId, "mayoristas", { showSoldOut: true }))!.products.map((p) => p.product.name)).toHaveLength(3);
    // «Todas las postales»: solo las 18 postales sueltas, por estilo (sin series).
    const todas = (await getPublicBrandCollection(brandId, "todas-las-postales", { showSoldOut: true }))!.products.map((p) => p.product.name);
    expect(todas).toHaveLength(18);
    expect(todas.some((n) => n.startsWith("Serie de 6"))).toBe(false);
    expect(todas[0].endsWith("Óleo")).toBe(true);
    expect(todas[17].endsWith("Minimal de línea")).toBe(true);
    const a1 = await prisma.product.findFirstOrThrow({ where: { brandId, sku: "SMC-A1" } });
    expect((await getKitOption(brandId, a1.id))?.name).toBe("Serie de 6 postales · Santa Marta Clásica · Óleo");
  });
});

describe.skipIf(!hasDb)("Colección 12: Vírgenes de Colombia (5 estilos)", () => {
  it("trae 30 postales, 5 kits y 5 productos de packs con 3 opciones, y queda en borrador hasta tener fotos", async () => {
    const vir = NEW_COLLECTIONS.find((c) => c.prefix === "VIR")!;
    expect(vir.styles).toEqual(["A", "B", "C", "D", "E"]);
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);

    expect((await publishCollectionSpec(brandId, vir)).products).toBe(40);
    expect((await publishCollectionSpec(brandId, vir)).products).toBe(0);
    const postales = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-VIR-" }, sku: { not: null } }, orderBy: { sku: "asc" } });
    const skus = postales.map((p) => p.sku!).filter((s) => /^VIR-[A-E][1-6]$/.test(s));
    expect(skus).toHaveLength(30);
    expect(skus[0]).toBe("VIR-A1");
    expect(skus[29]).toBe("VIR-E6");
    expect(postales.find((p) => p.sku === "VIR-D2")).toMatchObject({ name: "Postal Virgen de Las Lajas · Vitral", status: "DRAFT" });
    expect(postales.find((p) => p.sku === "VIR-E6")!.attributes).toMatchObject({ Estilo: "Retablo popular", Tema: "Religiosas", Colección: "Vírgenes de Colombia" });
    expect(postales.find((p) => p.sku === "VIR-A1")!.stock).toBe(100);
    expect(postales.filter((p) => /^VIR-[A-E]-KIT$/.test(p.sku!)).map((p) => p.sku)).toEqual(["VIR-A-KIT", "VIR-B-KIT", "VIR-C-KIT", "VIR-D-KIT", "VIR-E-KIT"]);

    const pack = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-VIR-E-PACK" }, include: { variants: { orderBy: { position: "asc" } } } });
    expect(pack.name).toBe("Vírgenes de Colombia · Retablo popular");
    expect(pack.variants.map((v) => [v.sku, Number(v.price), v.stock])).toEqual([["VIR-E-P36", 90000, 16], ["VIR-E-P72", 165600, 8], ["VIR-E-P144", 302400, 4]]);
    const kit = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-VIR-D-KIT" } });
    expect([Number(kit.price), Number(kit.compareAtPrice), kit.stock]).toEqual([30000, 36000, 100]);

    // Menú: Temas → Religiosas → Vírgenes de Colombia.
    const temas = (await listStorefrontMenuTree(brandId)).find((n) => n.label === "Temas")!;
    const religiosas = temas.children.find((n) => n.label === "Religiosas")!;
    expect(religiosas.children.map((n) => n.label)).toEqual(["Vírgenes de Colombia"]);

    // Orden: los 5 kits primero y luego las postales por estilo.
    await prisma.product.updateMany({ where: { brandId }, data: { status: "ACTIVE", available: true } });
    const names = (await getPublicBrandCollection(brandId, "virgenes-de-colombia", { showSoldOut: true }))!.products.map((p) => p.product.name);
    expect(names).toHaveLength(35);
    expect(names.slice(0, 5).every((n) => n.startsWith("Serie de 6"))).toBe(true);
    expect(names[5]).toBe("Postal Virgen de Chiquinquirá · Óleo");
    expect(names[34]).toBe("Postal Virgen del Milagro · Retablo popular");
  });
});

describe.skipIf(!hasDb)("WhatsApp de la tienda", () => {
  it("activa el botón flotante y agrega el mensaje a la barra de arriba, sin repetirlo", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraWhatsapp(brandId);
    await applyPalmeraWhatsapp(brandId);
    const theme = await prisma.brandTheme.findUniqueOrThrow({ where: { brandId } });
    for (const key of ["draftConfig", "publishedConfig"] as const) {
      const config = parseThemeConfig(theme[key]);
      expect(config.whatsapp).toMatchObject({ enabled: true, number: "573134058607" });
      expect(config.announcementBar.messages.filter((m) => m.link?.includes("wa.me/573134058607"))).toHaveLength(1);
      expect(config.announcementBar.messages.length).toBeLessThanOrEqual(4);
    }
  });
});

describe.skipIf(!hasDb)("Banners de portada", () => {
  it("deja 3 banners 16:9 sin texto ni botón, con su link, y no se duplica", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await applyPalmeraPortada(brandId);
    await applyPalmeraBanners(brandId);
    await applyPalmeraBanners(brandId);
    const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } });
    const heroes = sections.filter((s) => (s.config as { layout?: string }).layout === "hero");
    expect(heroes).toHaveLength(1);
    const items = (heroes[0].config as { items: { imageUrl: string; title: string; text: string; buttonText: string; link: string }[] }).items;
    expect(items.map((i) => i.link)).toEqual(["/coleccion/virgenes-de-colombia", "/coleccion/santa-marta-clasica", "/coleccion/kits-de-6"]);
    expect(items.every((i) => i.imageUrl.includes("banner-") && !i.text && !i.buttonText)).toBe(true);
    expect(items.some((i) => i.imageUrl.includes("portada-"))).toBe(false);
  });
});

describe.skipIf(!hasDb)("Frase de marca", () => {
  it("se inserta justo después del carrusel, sin repetirse y sin perder el orden", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await applyPalmeraPortada(brandId);
    const before = await prisma.storefrontSection.count({ where: { brandId } });
    await applyPalmeraValores(brandId);
    await applyPalmeraValores(brandId);
    const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
    expect(sections).toHaveLength(before + 1);
    expect((sections[0].config as { layout: string }).layout).toBe("hero");
    expect((sections[1].config as { layout: string; items: unknown[] }).layout).toBe("values");
    expect((sections[1].config as { items: unknown[] }).items).toHaveLength(4);
    expect(new Set(sections.map((s) => s.position)).size).toBe(sections.length);
  });
});

describe.skipIf(!hasDb)("Texto de la frase de marca", () => {
  it("pone la voz de la palmera, sin dibujar ni esconderse, y no se duplica", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await applyPalmeraPortada(brandId);
    await applyPalmeraValores(brandId);
    await applyPalmeraFraseDeMarca(brandId);
    await applyPalmeraFraseDeMarca(brandId);
    const sections = await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } });
    const sec = sections.find((x) => (x.config as { name?: string }).name === "Frase de marca");
    const config = sec!.config as { title: string; text: string; imageUrl: string; items: { title: string; text: string }[] };
    expect(config.title).toBe("Lo que encontré en el camino");
    expect(config.text).toBe("Viajo, miro, encuentro. Lo que me hace sentir algo en el camino te lo traigo en postales para decorar, guardar y regalar. Me llaman la Palmera Viajera.");
    expect(config.imageUrl).toBe("palmera");
    expect(config.items.map((i) => i.title)).toEqual(["Envío gratis", "Pago seguro", "Número de guía", "Colecciones que crecen"]);
    expect(JSON.stringify(config)).not.toMatch(/creadoras|dibuj|ilustr|escond|búscame/i);
    const { applyPalmeraValorOpciones } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    await applyPalmeraValorOpciones(brandId);
    await applyPalmeraValorOpciones(brandId);
    const after = (await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } })).find((x) => (x.config as { name?: string }).name === "Frase de marca");
    expect((after!.config as { items: { title: string; text: string }[] }).items.map((i) => i.title)).toEqual(["Envío gratis", "Pago seguro", "Número de guía", "Cientos de opciones"]);
  });
});

describe.skipIf(!hasDb)("Serie y surtido", () => {
  it("cambia kit por serie y pack por surtido en productos, colecciones, menú y portada, sin tocar enlaces ni SKUs, y no se repite", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await applyPalmeraPortada(brandId);
    await applyPalmeraBanners(brandId);
    await applyPalmeraSerieYSurtido(brandId);
    await applyPalmeraSerieYSurtido(brandId);
    const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-" } } });
    const todo = JSON.stringify(products.map((p) => [p.name, p.description, p.optionNames, p.attributes]));
    expect(todo).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b/);
    expect(products.some((p) => p.name.startsWith("Serie de 6 postales"))).toBe(true);
    expect(products.some((p) => p.name.startsWith("Surtido mayorista"))).toBe(true);
    const kits = await prisma.brandCollection.findUniqueOrThrow({ where: { brandId_slug: { brandId, slug: "kits-de-6" } } });
    expect(kits.name).toBe("Series de 6");
    const menu = await prisma.storefrontMenuItem.findMany({ where: { brandId } });
    expect(menu.some((m) => m.label.startsWith("Series de 6") && m.url === "/coleccion/kits-de-6")).toBe(true);
    const sections = JSON.stringify((await prisma.storefrontSection.findMany({ where: { brandId } })).map((x) => x.config));
    expect(sections).toContain("Series de 6 postales");
    expect(sections).not.toMatch(/"(title|subtitle|text|buttonText)":"[^"]*\b[Kk]its?\b/);
    expect(sections).toContain("/coleccion/kits-de-6");
    expect(products.map((p) => p.externalId)).toEqual(expect.arrayContaining(["lpv-kit-6", "lpv-pack-mayorista"]));
  });
});

describe.skipIf(!hasDb)("Colecciones sin texto bajo el título", () => {
  it("quita la descripción de todas las colecciones y las nuevas nacen sin ella", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await prisma.brandCollection.updateMany({ where: { brandId }, data: { description: "Texto viejo" } });
    await applyPalmeraSinTextoEnColecciones(brandId);
    await applyPalmeraSinTextoEnColecciones(brandId);
    const cols = await prisma.brandCollection.findMany({ where: { brandId } });
    expect(cols.length).toBeGreaterThan(0);
    expect(cols.every((c) => c.description === null)).toBe(true);
  });
});

describe.skipIf(!hasDb)("Direcciones y páginas con serie y surtido", () => {
  it("renombra slugs de productos y colecciones con redirección, actualiza enlaces y páginas, y no se repite", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await applyPalmeraPortada(brandId);
    await applyPalmeraBanners(brandId);
    await prisma.storePage.create({ data: { brandId, title: "Preguntas del pack", slug: "preguntas", body: "<p>El kit de 6 y el pack mayorista.</p>" } });
    const antes = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-" } }, select: { slug: true } });
    expect(antes.some((p) => /kit|pack/.test(p.slug ?? ""))).toBe(true);
    await applyPalmeraSlugsYPaginas(brandId);
    await applyPalmeraSlugsYPaginas(brandId);
    const productos = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-" } }, select: { slug: true } });
    expect(productos.some((p) => /(^|-)(kits?|packs?)(-|$)/.test(p.slug ?? ""))).toBe(false);
    const coleccion = await prisma.brandCollection.findFirst({ where: { brandId, slug: "series-de-6" } });
    expect(coleccion).not.toBeNull();
    expect(await prisma.brandCollection.findFirst({ where: { brandId, slug: "kits-de-6" } })).toBeNull();
    expect(await resolveRedirect(brandId, "/collections/kits-de-6")).toBe("/coleccion/series-de-6");
    const vieja = antes.find((p) => p.slug === "kit-de-6-postales-santa-marta-clasica");
    if (vieja) expect(await resolveRedirect(brandId, "/kit-de-6-postales-santa-marta-clasica")).toBe("/serie-de-6-postales-santa-marta-clasica");
    const menu = await prisma.storefrontMenuItem.findMany({ where: { brandId } });
    expect(menu.some((m) => m.url === "/coleccion/series-de-6")).toBe(true);
    expect(menu.some((m) => m.url.includes("kits-de-6"))).toBe(false);
    const secciones = JSON.stringify((await prisma.storefrontSection.findMany({ where: { brandId } })).map((x) => x.config));
    expect(secciones).toContain("/coleccion/series-de-6");
    expect(secciones).not.toContain("kits-de-6");
    const pagina = await prisma.storePage.findFirstOrThrow({ where: { brandId, slug: "preguntas" } });
    expect(pagina.title).toBe("Preguntas del surtido");
    expect(pagina.body).toBe("<p>La serie de 6 y el surtido mayorista.</p>");
  });
});

describe.skipIf(!hasDb)("Surtidos por número", () => {
  it("pasa los niveles viejos a «Surtido de N», acorta el título y no se repite", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await applyPalmeraListings(brandId);
    const pack = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-SMC-A-PACK" }, include: { variants: { orderBy: { position: "asc" } } } });
    const viejos = ["Starter · 36 postales (6 unidades de cada una de las 6 referencias)", "Tienda · 72 postales (12 unidades de cada una de las 6 referencias)", "Mayorista · 144 postales (24 unidades de cada una de las 6 referencias)"];
    for (const [i, v] of pack.variants.entries()) await prisma.productVariant.update({ where: { id: v.id }, data: { option1Value: viejos[i] } });
    await prisma.product.update({ where: { id: pack.id }, data: { name: "Surtido mayorista de postales · Santa Marta Clásica · Óleo", optionNames: ["Surtido"] } });
    await applyPalmeraSurtidosPorNumero(brandId, [SMC_COLLECTION]);
    await applyPalmeraSurtidosPorNumero(brandId, [SMC_COLLECTION]);
    const nuevo = await prisma.product.findFirstOrThrow({ where: { id: pack.id }, include: { variants: { orderBy: { position: "asc" } } } });
    expect(nuevo.name).toBe("Santa Marta Clásica · Óleo");
    expect(nuevo.optionNames).toEqual(["Tamaño"]);
    expect(nuevo.variants.map((v) => v.option1Value)).toEqual(["Surtido de 36 (6 de cada diseño)", "Surtido de 72 (12 de cada diseño)", "Surtido de 144 (24 de cada diseño)"]);
    expect(nuevo.description).not.toMatch(/pintadas|fajilla|c\/u|Puedes combinar/);
    expect(JSON.stringify([nuevo.name, nuevo.description, nuevo.variants.map((v) => v.option1Value)])).not.toMatch(/Starter|unidades de cada una|\b[Pp]acks?\b|\b[Kk]its?\b/);
  });
});

describe.skipIf(!hasDb)("Imágenes nuevas del vocabulario", () => {
  it("reemplaza por posición el banner 3, las fotos de VIR y las de SMC, y no se repite", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await applyPalmeraPortada(brandId);
    await applyPalmeraBanners(brandId);
    const vir = NEW_COLLECTIONS.find((c) => c.prefix === "VIR")!;
    await publishCollectionSpec(brandId, vir);
    await applyPalmeraListings(brandId);
    await applyPalmeraPackFotos(brandId);
    await applyPalmeraImagenesVocabulario(brandId);
    await applyPalmeraImagenesVocabulario(brandId);

    const hero = (await prisma.storefrontSection.findMany({ where: { brandId, type: "CUSTOM_BLOCK" } })).find((x) => (x.config as { layout?: string }).layout === "hero")!;
    const items = (hero.config as { items: { imageUrl: string; title: string; link: string; text: string; buttonText: string }[] }).items;
    expect(items).toHaveLength(3);
    expect(items[2]).toMatchObject({ imageUrl: "https://raw.githubusercontent.com/jdiaz-ops/test1234/fotos-vir-canva/imagenes-vocabulario/banner-3-series.jpg", title: "Series de 6 postales", link: "/coleccion/series-de-6", text: "", buttonText: "" });
    expect(items[0].imageUrl).toContain("banner-1");

    const kit = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-VIR-C-KIT" }, include: { images: { orderBy: { position: "asc" } } } });
    expect(kit.images).toHaveLength(10);
    expect(kit.images[1].url).toContain("imagenes-vocabulario/vir/VIR-C-SERIE-2.png");
    expect(kit.images[0].url).toContain("fotos-vir/VIR-C-SERIE-1.png");
    const pack = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-VIR-E-PACK" }, include: { variants: { orderBy: { position: "asc" } }, images: { orderBy: { position: "asc" } } } });
    expect(pack.variants.map((v) => v.images[0])).toEqual(["P36", "P72", "P144"].map((t) => expect.stringContaining(`imagenes-vocabulario/vir/VIR-E-${t.replace("P", "S")}.png`)));
    expect(pack.images[0].url).toContain("VIR-E-S36.png");
    expect(pack.imageUrl).toContain("imagenes-vocabulario/vir/VIR-E-S36.png");

    const smc = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-SMC-B-PACK" }, include: { variants: { orderBy: { position: "asc" } }, images: { orderBy: { position: "asc" } } } });
    expect(smc.variants).toHaveLength(3);
    const quienes = ["starter", "tienda", "mayorista"];
    smc.variants.forEach((v, i) => {
      expect(v.images[1]).toContain(`imagenes-vocabulario/smc/${encodeURIComponent(`La Palmera Viajera - SMC-B pack ${quienes[i]} foto 2 Qué incluye.jpg`)}`);
      expect(v.images).toHaveLength(11);
      expect(v.images[0]).not.toContain("imagenes-vocabulario");
    });
    expect(smc.images[1].url).toContain("pack%20starter%20foto%202");
  });
});

describe.skipIf(!hasDb)("Ocultar WhatsApp", () => {
  it("apaga el botón y quita el mensaje de la barra, guardando el número", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraWhatsapp(brandId);
    await applyPalmeraOcultarWhatsapp(brandId);
    await applyPalmeraOcultarWhatsapp(brandId);
    const theme = await prisma.brandTheme.findUniqueOrThrow({ where: { brandId } });
    for (const key of ["draftConfig", "publishedConfig"] as const) {
      const config = parseThemeConfig(theme[key]);
      expect(config.whatsapp).toMatchObject({ enabled: false, number: "573134058607" });
      expect(config.announcementBar.messages.some((m) => /whatsapp|wa\.me/i.test(`${m.text} ${m.link ?? ""}`))).toBe(false);
    }
  });
});

describe.skipIf(!hasDb)("Portada nueva", () => {
  it("arma el carrusel, las franjas, los bloques y mayoristas, la ventana de bienvenida con código y no se repite", async () => {
    const brandId = await freshBrand();
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await publishCollectionSpec(brandId, NEW_COLLECTIONS.find((c) => c.prefix === "VIR")!);
    await applyPalmeraPortada(brandId);

    const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
    const summary = sections.map((s) => [s.type, (s.config as { layout?: string; title?: string }).layout ?? (s.config as { title?: string }).title]);
    expect(summary).toEqual([["CUSTOM_BLOCK", "hero"], ["FEATURED_COLLECTION", "Kits de 6 postales"], ["FEATURED_COLLECTION", "Postales"], ["CUSTOM_BLOCK", "tiles"], ["CUSTOM_BLOCK", "text"]]);
    const hero = sections[0].config as { items: { imageUrl: string; link: string }[] };
    expect(hero.items).toHaveLength(3);
    expect(hero.items.map((i) => i.link)).toEqual(["/coleccion/virgenes-de-colombia", "/coleccion/santa-marta-clasica", "/coleccion/kits-de-6"]);
    expect((sections[2].config as { hideKits: boolean }).hideKits).toBe(true);
    const mayoristas = sections[4].config as { buttonLink: string; buttonText: string };
    expect([mayoristas.buttonText, mayoristas.buttonLink]).toEqual(["Ver la colección Mayoristas", "/coleccion/mayoristas"]);

    const theme = parseThemeConfig((await prisma.brandTheme.findUniqueOrThrow({ where: { brandId } })).publishedConfig);
    expect(theme.popup).toMatchObject({ enabled: true, emailCapture: true, discountCode: "PRIMERA10" });
    expect(theme.header.desktop.logoPosition).toBe("center");
    expect(theme.announcementBar.messages.map((m) => m.text)).toContain("Envíos a todo el país");
    const code = await prisma.storeDiscount.findUniqueOrThrow({ where: { brandId_code: { brandId, code: "PRIMERA10" } } });
    expect([code.kind, Number(code.percent), code.active, code.firstPurchaseOnly]).toEqual(["PERCENT", 10, true, true]);

    // Ajustes tras verla en el celular: título «Postales» (sin «sueltas») y fotos automáticas.
    await prisma.storefrontSection.update({ where: { id: sections[2].id }, data: { config: { ...(sections[2].config as object), title: "Postales sueltas" } } });
    await applyPalmeraAjustesPortada(brandId);
    expect(((await prisma.storefrontSection.findUniqueOrThrow({ where: { id: sections[2].id } })).config as { title: string }).title).toBe("Postales");
    expect(parseThemeConfig((await prisma.brandTheme.findUniqueOrThrow({ where: { brandId } })).publishedConfig).productListing.imageFit).toBe("auto");

    await applyPalmeraNombreEnEncabezado(brandId);
    expect(parseThemeConfig((await prisma.brandTheme.findUniqueOrThrow({ where: { brandId } })).publishedConfig).header.showNameBesideLogo).toBe(true);

    // Con las fotos ya copiadas a Marcolini, repetir el paso no las vuelve a enlazar a GitHub.
    await prisma.storefrontSection.updateMany({ where: { brandId, type: "CUSTOM_BLOCK" }, data: { config: { ...(sections[0].config as object), items: [{ imageUrl: "https://blob.test/a.webp", title: "x", text: "", buttonText: "", link: "" }] } } });
    await applyPalmeraPortada(brandId);
    expect(JSON.stringify((await prisma.storefrontSection.findMany({ where: { brandId } })).map((s) => s.config))).not.toContain("raw.githubusercontent");
  });
});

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
    expect(ave.listingPhotos!["D-P72"]).toHaveLength(9); // sin la pared: es solo del estilo Óleo
    expect(ave.listingPhotos!["A-P72"]).toHaveLength(10);
    expect(JSON.stringify(ave.listingPhotos!["B-KIT"])).not.toMatch(/pared/);
    expect(JSON.stringify(ave.listingPhotos!["A-KIT"])).toMatch(/pared/);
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
    expect(serieD.images).toHaveLength(10);
    expect(serieD.description).toContain("como láminas de naturalista");
    expect(serieD.stock).toBe(100);

    const surtidos = products.filter((p) => /-PACK$/.test(p.externalId!));
    expect(surtidos).toHaveLength(5);
    const surtidoE = surtidos.find((p) => p.externalId === "lpv-AVE-E-PACK")!;
    expect(surtidoE.name).toBe("Aves de la Sierra Nevada · Papel recortado");
    expect(surtidoE.optionNames).toEqual(["Tamaño"]);
    expect(surtidoE.variants.map((v) => [v.option1Value, Number(v.price), v.images.length])).toEqual([
      ["Surtido de 36 (6 de cada diseño)", 90000, 9],
      ["Surtido de 72 (12 de cada diseño)", 165600, 9],
      ["Surtido de 144 (24 de cada diseño)", 302400, 9],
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

const avc = NEW_COLLECTIONS.find((c) => c.prefix === "AVC")!;

describe("colección 22: Aves emblemáticas de Colombia (AVC)", () => {
  it("D y E con nombre propio y el manifiesto trae las fotos de cada postal, serie y surtido", () => {
    expect(stylesOf(avc).map((s) => s.name)).toEqual(["Óleo", "Serigrafía", "Minimal de línea", "Lámina de naturalista", "Papel recortado"]);
    expect(avc.designs).toEqual(["Loro orejiamarillo", "Gallito de roca", "Colibrí pico de espada", "Quetzal cabecidorado", "Águila arpía", "Flamenco rosado"]);
    expect(Object.keys(avc.photos!)).toHaveLength(30);
    expect(avc.photos!.C3[0]).toContain("/fotos-avc/postales/AVC-C3.png");
    expect(avc.photos!.C3).toHaveLength(7);
    expect(avc.listingPhotos!["E-KIT"]).toHaveLength(10);
    expect(avc.listingPhotos!["B-P144"][0]).toContain("AVC-B-S144%20Surtido%20Mayorista%20144%20postales.jpg");
    expect(avc.wall).toContain("/fotos-avc/4%20Pared%20de%20la%20coleccion/AVC-A%20pared%20de%20postales.jpg");
    const publico = { name: avc.name, description: avc.description, designs: avc.designs, designNotes: avc.designNotes, styleNames: avc.styleNames, styleLooks: avc.styleLooks };
    expect(JSON.stringify(publico)).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b|curada|exclusiva|premium|influencer/i);
  });

  it.skipIf(!hasDb)("publica 30 postales, 5 series y 5 surtidos junto a AVE, en Temas → Aves, sin kit ni pack", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await publishCollectionSpec(brandId, ave);
    expect((await publishCollectionSpec(brandId, avc)).products).toBe(40);
    expect((await publishCollectionSpec(brandId, avc)).products).toBe(0);

    const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-AVC-" } }, include: { variants: { orderBy: { position: "asc" } } } });
    const postales = products.filter((p) => /^lpv-AVC-[A-E][1-6]$/.test(p.externalId!));
    expect(postales).toHaveLength(30);
    expect(postales.every((p) => Number(p.price) === 6000 && p.stock === 100)).toBe(true);
    expect(postales.find((p) => p.sku === "AVC-D4")).toMatchObject({ name: "Postal Quetzal cabecidorado · Lámina de naturalista" });
    expect(postales.find((p) => p.sku === "AVC-D4")!.description).toContain("Un quetzal del bosque de nubes.");
    expect(postales.find((p) => p.sku === "AVC-E6")!.name).toBe("Postal Flamenco rosado · Papel recortado");
    expect(products.filter((p) => /-KIT$/.test(p.externalId!)).map((p) => p.sku).sort()).toEqual(["AVC-A-KIT", "AVC-B-KIT", "AVC-C-KIT", "AVC-D-KIT", "AVC-E-KIT"]);
    expect(products.find((p) => p.sku === "AVC-E-KIT")!.name).toBe("Serie de 6 postales · Aves emblemáticas de Colombia · Papel recortado");
    const surtido = products.find((p) => p.externalId === "lpv-AVC-D-PACK")!;
    expect(surtido.name).toBe("Aves emblemáticas de Colombia · Lámina de naturalista");
    expect(surtido.variants.map((v) => Number(v.price))).toEqual([90000, 165600, 302400]);

    const temas = (await listStorefrontMenuTree(brandId)).find((n) => n.label === "Temas")!;
    expect(temas.children.find((n) => n.label === "Aves")!.children.map((n) => n.label)).toEqual(["Aves de la Sierra Nevada", "Aves emblemáticas de Colombia"]);
    const visible = JSON.stringify(products.map((p) => [p.name, p.description, p.optionNames, p.attributes, p.variants.map((v) => v.option1Value), p.slug]));
    expect(visible).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b|ilustr|curada|exclusiva|premium|influencer/i);
  });
});

const animales = ["FAN", "FAG", "FAR"].map((p) => NEW_COLLECTIONS.find((c) => c.prefix === p)!);

describe("colecciones 23, 24 y 25: animales de Colombia (FAN, FAG, FAR)", () => {
  it("cada una trae 5 estilos, 6 diseños con su frase, y 5 fotos de apoyo por postal (sin «Regalo»)", () => {
    expect(animales.map((c) => [c.prefix, c.name, c.slug, c.group, c.kind])).toEqual([
      ["FAN", "Mamíferos de Colombia", "mamiferos-de-colombia", "Animales", "tema"],
      ["FAG", "Vida de agua dulce y mar de Colombia", "vida-de-agua-dulce-y-mar-de-colombia", "Animales", "tema"],
      ["FAR", "Reptiles y anfibios de Colombia", "reptiles-y-anfibios-de-colombia", "Animales", "tema"],
    ]);
    for (const c of animales) {
      expect(stylesOf(c).map((s) => s.name)).toEqual(["Óleo", "Serigrafía", "Minimal de línea", "Lámina de naturalista", "Papel recortado"]);
      expect(c.designs).toHaveLength(6);
      expect(c.designNotes).toHaveLength(6);
      expect(Object.keys(c.photos!)).toHaveLength(30);
      expect(c.photos!.E6).toHaveLength(6); // la postal + 5 fotos
      expect(c.photos!.E6[0]).toContain(`/fotos-${c.prefix.toLowerCase()}/postales/${c.prefix}-E6.png`);
      expect(JSON.stringify(c.photos)).not.toMatch(/Regalo/);
      expect(c.listingPhotos!["C-KIT"]).toHaveLength(10);
      expect(c.listingPhotos!["C-P72"]).toHaveLength(9);
      const publico = { n: c.name, d: c.description, ds: c.designs, nt: c.designNotes };
      expect(JSON.stringify(publico)).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b|curada|exclusiva|premium|influencer|mini p/i);
    }
    expect(animales[0].designs).toEqual(["Oso de anteojos", "Jaguar", "Perezoso", "Tití cabeciblanco", "Danta de montaña", "Tigrillo"]);
    expect(animales[1].designs).toEqual(["Delfín rosado", "Manatí", "Nutria gigante", "Tortuga carey", "Ballena jorobada", "Tiburón ballena"]);
    expect(animales[2].designs).toEqual(["Rana dorada venenosa", "Anaconda verde", "Iguana verde", "Caimán aguja", "Tortuga charapa", "Rana de cristal"]);
  });

  it.skipIf(!hasDb)("publican 3 × (30 postales + 5 series + 5 surtidos) y salen en Temas → Animales", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    for (const c of animales) expect((await publishCollectionSpec(brandId, c)).products).toBe(40);
    for (const c of animales) {
      const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: `lpv-${c.prefix}-` } }, include: { variants: { orderBy: { position: "asc" } } } });
      const postales = products.filter((p) => /^lpv-[A-Z]{3}-[A-E][1-6]$/.test(p.externalId!));
      expect(postales).toHaveLength(30);
      expect(postales.every((p) => Number(p.price) === 6000 && p.stock === 100)).toBe(true);
      expect(postales.find((p) => p.sku === `${c.prefix}-D3`)!.name).toBe(`Postal ${c.designs[2]} · Lámina de naturalista`);
      expect(postales.find((p) => p.sku === `${c.prefix}-E6`)!.description).toContain(c.designNotes![5]);
      expect(postales.find((p) => p.sku === `${c.prefix}-A1`)!.attributes).toMatchObject({ Tema: "Animales", Colección: c.name });
      const series = products.filter((p) => /-KIT$/.test(p.externalId!));
      expect(series).toHaveLength(5);
      expect(series.every((p) => Number(p.price) === 30000 && Number(p.compareAtPrice) === 36000 && p.name.startsWith("Serie de 6 postales · "))).toBe(true);
      const surtidos = products.filter((p) => /-PACK$/.test(p.externalId!));
      expect(surtidos).toHaveLength(5);
      expect(surtidos.every((p) => p.variants.map((v) => Number(v.price)).join() === "90000,165600,302400")).toBe(true);
      const visible = JSON.stringify(products.map((p) => [p.name, p.description, p.optionNames, p.attributes, p.variants.map((v) => v.option1Value), p.slug]));
      expect(visible).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b|ilustr|curada|exclusiva|premium|influencer/i);
    }
    const temas = (await listStorefrontMenuTree(brandId)).find((n) => n.label === "Temas")!;
    expect(temas.children.find((n) => n.label === "Animales")!.children.map((n) => n.label)).toEqual(animales.map((c) => c.name));
    expect(await prisma.product.count({ where: { brandId, externalId: { in: animales.flatMap((c) => [1, 2, 3, 4, 5, 6].map((n) => `lpv-${c.prefix}-A${n}`)) } } })).toBe(18);
  });
});

const religiosas = ["VIS", "SAT", "SAC", "SAM", "SAO", "FNV", "FOB"].map((p) => NEW_COLLECTIONS.find((c) => c.prefix === p)!);
const ESTILOS_DE = {
  VIS: ["Vitral", "Retablo popular"], SAT: ["Papel recortado", "Lámina de museo"], SAC: ["Grabado antiguo", "Papel recortado"], SAM: ["Grabado antiguo", "Estampita antigua"],
  SAO: ["Grabado antiguo", "Cartel de fiesta antiguo"], FNV: ["Papel recortado", "Cartel de fiesta antiguo"], FOB: ["Lámina de museo", "Estampita antigua"],
} as Record<string, string[]>;

describe("colecciones 26 a 32: religiosas (VIS, SAT, SAC, SAM, SAO, FNV, FOB)", () => {
  it("cada una trae sus 5 estilos (D y E propios), 6 diseños y las fotos de su carpeta", () => {
    expect(religiosas.map((c) => c.prefix)).toEqual(["VIS", "SAT", "SAC", "SAM", "SAO", "FNV", "FOB"]);
    // Fiestas y peregrinaciones (FPP) se retiró de la tienda.
    expect(NEW_COLLECTIONS.find((c) => c.prefix === "FPP")).toBeUndefined();
    expect(religiosas.map((c) => c.name)).toEqual(["Vírgenes de Colombia II", "Santuarios e iglesias I", "Iglesias de Cartagena", "Mompox, Tunja y Boyacá", "Templos de Bogotá", "Navidad", "Objetos de devoción"]);
    for (const c of religiosas) {
      const [d, e] = ESTILOS_DE[c.prefix];
      expect(stylesOf(c).map((s) => s.name)).toEqual(["Óleo", "Serigrafía", "Minimal de línea", d, e]);
      expect(c.designs).toHaveLength(6);
      expect(Object.keys(c.photos!)).toHaveLength(30);
      expect(c.photos!.E6).toHaveLength(6);
      expect(c.photos!.E6[0]).toContain(`/fotos-${c.prefix.toLowerCase()}/postales/${c.prefix}-E6.png`);
      expect(JSON.stringify(c.photos)).not.toMatch(/Regalo/);
      expect(c.listingPhotos!["D-KIT"]).toHaveLength(10);
      expect(decodeURIComponent(c.listingPhotos!["A-KIT"][4])).toContain(`${c.prefix}-A pared de postales.jpg`);
      expect(decodeURIComponent(c.listingPhotos!["D-KIT"][4])).toContain(" portada.jpg"); // sin pared: es solo del Óleo
      expect(decodeURIComponent(c.listingPhotos!["E-P144"][0])).toContain(`${c.prefix}-E Surtido ${e}/${c.prefix}-E-S144 Surtido Mayorista 144 postales.jpg`);
      const publico = { n: c.name, d: c.description, ds: c.designs, nt: c.designNotes, sl: c.styleLooks };
      expect(JSON.stringify(publico)).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b|curada|exclusiva|premium|influencer|mini p|acuarela|gouache|linograbado/i);
    }
  });

  it.skipIf(!hasDb)("publican 7 × (30 postales + 5 series + 5 surtidos), en Temas → Religiosas y con sus destinos", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    for (const c of religiosas) expect((await publishCollectionSpec(brandId, c)).products).toBe(40);
    for (const c of religiosas) {
      const products = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: `lpv-${c.prefix}-` } }, include: { variants: { orderBy: { position: "asc" } } } });
      expect(products.filter((p) => /^lpv-[A-Z]{3}-[A-E][1-6]$/.test(p.externalId!))).toHaveLength(30);
      const series = products.filter((p) => /-KIT$/.test(p.externalId!));
      expect(series.map((p) => p.name.split(" · ").pop()).sort()).toEqual(["Minimal de línea", "Serigrafía", "Óleo", ...ESTILOS_DE[c.prefix]].sort());
      expect(series.every((p) => Number(p.price) === 30000 && Number(p.compareAtPrice) === 36000)).toBe(true);
      const surtidos = products.filter((p) => /-PACK$/.test(p.externalId!));
      expect(surtidos).toHaveLength(5);
      expect(surtidos.every((p) => p.variants.map((v) => Number(v.price)).join() === "90000,165600,302400")).toBe(true);
      const visible = JSON.stringify(products.map((p) => [p.name, p.description, p.optionNames, p.attributes, p.variants.map((v) => v.option1Value), p.slug]));
      expect(visible).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b|ilustr|curada|exclusiva|premium|influencer|acuarela|gouache|linograbado/i);
    }
    const temas = (await listStorefrontMenuTree(brandId)).find((n) => n.label === "Temas")!;
    expect(temas.children.find((n) => n.label === "Religiosas")!.children.map((n) => n.label).sort()).toEqual(religiosas.map((c) => c.name).sort());
    // Destinos: las etiquetas se aplican al publicar (todos los estilos del diseño).
    const attr = async (code: string) => (await prisma.product.findFirstOrThrow({ where: { brandId, externalId: `lpv-${code}` } })).attributes;
    expect(await attr("VIS-D3")).toMatchObject({ Destino: "Tunja", Departamento: "Boyacá" });
    expect(await attr("SAC-A1")).toMatchObject({ Destino: "Cartagena" });
    expect(await attr("SAO-E6")).toMatchObject({ Destino: "Bogotá" });
    expect(await attr("FNV-C2")).toMatchObject({ Destino: "Colombia" });
    expect(await prisma.productDestination.count({ where: { brandId, slug: "colombia" } })).toBe(60);
    expect(await prisma.productDestination.count({ where: { brandId, slug: "cartagena" } })).toBe(35); // 7 diseños × 5 estilos
  }, 120_000);
});

const naturaleza = ["AVK", "FLO", "FLT", "FLE", "CFL", "PAL", "ARB", "MAP", "FRU", "CAC"].map((p) => NEW_COLLECTIONS.find((c) => c.prefix === p)!);
const ESTILOS_NAT = {
  AVK: ["Lámina de naturalista", "Papel recortado"], FLO: ["Lámina botánica", "Papel recortado"], FLT: ["Lámina botánica", "Papel recortado"], FLE: ["Lámina botánica", "Papel recortado"],
  CFL: ["Lámina de naturalista", "Papel recortado"], PAL: ["Grabado antiguo", "Papel recortado"], ARB: ["Lámina botánica", "Retablo popular"], MAP: ["Lámina de naturalista", "Papel recortado"],
  FRU: ["Lámina botánica", "Papel recortado"], CAC: ["Grabado antiguo", "Lámina botánica"],
} as Record<string, string[]>;

describe("colecciones 37 a 46: naturaleza", () => {
  it("numeración, nombres, estilos D/E y fotos de cada una", () => {
    expect(naturaleza.map((c) => c.name)).toEqual(["Aves del Caribe", "Orquídeas de Colombia", "Flores tropicales", "Flores de exportación y silleta", "Colibrí y su flor", "Palmas de Colombia", "Árboles emblemáticos", "Mariposas de Colombia", "Frutas tropicales", "Café y cacao"]);
    for (const c of naturaleza) {
      const [d, e] = ESTILOS_NAT[c.prefix];
      expect(c.group).toBe("Naturaleza");
      expect(stylesOf(c).map((s) => s.name)).toEqual(["Óleo", "Serigrafía", "Minimal de línea", d, e]);
      expect(c.designs).toHaveLength(6);
      expect(Object.keys(c.photos!)).toHaveLength(30);
      expect(c.photos!.A1).toHaveLength(6);
      expect(JSON.stringify(c.photos)).not.toMatch(/Regalo/);
      expect(c.listingPhotos!["E-KIT"]).toHaveLength(10);
      expect(decodeURIComponent(c.listingPhotos!["D-P36"][0])).toContain(`${c.prefix}-D Surtido ${d}/${c.prefix}-D-S36 Surtido Starter 36 postales.jpg`);
      const publico = { n: c.name, d: c.description, ds: c.designs, nt: c.designNotes, sl: c.styleLooks };
      expect(JSON.stringify(publico)).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b|curada|exclusiva|premium|influencer|mini p|acuarela|gouache|linograbado/i);
    }
    expect(naturaleza[1].designs[0]).toBe("Flor de mayo");
    expect(naturaleza[1].designNotes![0]).toBe("Cattleya trianae.");
  });

  it.skipIf(!hasDb)("publican 10 × (30 postales + 5 series + 5 surtidos), en Temas → Naturaleza", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    for (const c of naturaleza) expect((await publishCollectionSpec(brandId, c)).products).toBe(40);
    const productos = await prisma.product.findMany({ where: { brandId, externalId: { in: naturaleza.flatMap((c) => [`lpv-${c.prefix}-A1`, `lpv-${c.prefix}-E6`, `lpv-${c.prefix}-C-KIT`, `lpv-${c.prefix}-C-PACK`]) } } });
    expect(productos).toHaveLength(40);
    const visible = JSON.stringify(productos.map((p) => [p.name, p.description, p.attributes, p.slug]));
    expect(visible).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b|ilustr|curada|exclusiva|premium|influencer|acuarela|gouache|linograbado/i);
    const temas = (await listStorefrontMenuTree(brandId)).find((n) => n.label === "Temas")!;
    expect(temas.children.find((n) => n.label === "Naturaleza")!.children.map((n) => n.label).sort()).toEqual(naturaleza.map((c) => c.name).sort());
    const attr = async (code: string) => (await prisma.product.findFirstOrThrow({ where: { brandId, externalId: `lpv-${code}` } })).attributes;
    expect(await attr("FLO-C5")).toMatchObject({ Destino: "San Andrés" });
    expect(await attr("PAL-A2")).toMatchObject({ Destino: "Caribe" });
    expect(await attr("ARB-B6")).toMatchObject({ Departamento: "Boyacá" });
    expect(await attr("FRU-D1")).toMatchObject({ Destino: "Colombia" });
    expect(await attr("CAC-E2")).toMatchObject({ Destino: "Eje Cafetero" });
  }, 180_000);
});


const ciudades = ["CLA", "CTG", "BOG", "MED", "EJE", "MAR", "AGU", "PBA", "PBB", "PTA", "PTB"].map((p) => NEW_COLLECTIONS.find((c) => c.prefix === p)!);
const ESTILOS_47 = {
  CLA: ["Grabado antiguo", "Papel recortado"], CTG: ["Grabado antiguo", "Papel recortado"], BOG: ["Grabado antiguo", "Papel recortado"], MED: ["Grabado antiguo", "Papel recortado"],
  EJE: ["Grabado antiguo", "Papel recortado"], MAR: ["Lámina de naturalista", "Papel recortado"], AGU: ["Grabado antiguo", "Papel recortado"],
  PBA: ["Retablo popular", "Papel recortado"], PBB: ["Retablo popular", "Papel recortado"], PTA: ["Retablo popular", "Papel recortado"], PTB: ["Retablo popular", "Papel recortado"],
} as Record<string, string[]>;

describe("colecciones 47 a 57: ciudades, aguas y pueblos", () => {
  it("numeración, nombres, estilos, diseños y fotos (postales en JPG)", () => {
    expect(ciudades.map((c) => c.name)).toEqual([
      "Colombia Clásica I", "Cartagena I", "Bogotá I", "Medellín I", "Eje Cafetero I", "Arrecifes y vida marina", "Aguas dulces",
      "Pueblos I: Boyacá y Santander", "Pueblos II: Antioquia y Eje Cafetero", "Puertas y ventanas I: Caribe", "Puertas y ventanas II: Andes",
    ]);
    expect(ciudades.map((c) => c.group)).toEqual([...Array(5).fill("Ciudades y regiones"), "Naturaleza", "Naturaleza", ...Array(4).fill("Pueblos y puertas")]);
    // Las canceladas (34, 35, 36, 68) y las no aprobadas (música 58–60, platos 61–62) no están.
    expect(NEW_COLLECTIONS.map((c) => c.prefix)).not.toEqual(expect.arrayContaining(["MUS", "PLA"]));
    let postales = 0;
    for (const c of ciudades) {
      const [d, e] = ESTILOS_47[c.prefix];
      expect(stylesOf(c).map((s) => s.name)).toEqual(["Óleo", "Serigrafía", "Minimal de línea", d, e]);
      expect(c.designs).toHaveLength(6);
      expect(Object.keys(c.photos!)).toHaveLength(30);
      postales += Object.keys(c.photos!).length;
      expect(c.photos!.A1[0]).toContain(`/fotos-${c.prefix.toLowerCase()}/postales/${c.prefix}-A1.jpg`);
      expect(c.photos!.E6[0]).toContain(`/postales/${c.prefix}-E6.jpg`);
      expect(c.photos!.A1).toHaveLength(6); // la postal + 5 fotos de apoyo
      expect(JSON.stringify(c.photos)).not.toMatch(/Regalo|\.png/);
      expect(c.listingPhotos!["A-KIT"]).toHaveLength(11); // la pared solo va en Óleo
      expect(c.listingPhotos!["D-KIT"]).toHaveLength(10);
      expect(decodeURIComponent(c.listingPhotos!["D-P36"][0])).toContain(`${c.prefix}-D Surtido ${d}/${c.prefix}-D-S36 Surtido Starter 36 postales.jpg`);
      expect(decodeURIComponent(c.listingPhotos!["B-KIT"][0])).toContain(`${c.prefix}-B Serie Serigrafía/${c.prefix}-B Serie foto 1 Portada.jpg`);
      expect(decodeURIComponent(c.wall!)).toContain(`4 Pared de la coleccion/${c.prefix}-A pared de postales.jpg`);
      const publico = { n: c.name, d: c.description, ds: c.designs, sl: c.styleLooks };
      expect(JSON.stringify(publico)).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b|curada|exclusiva|premium|influencer|mini p|acuarela|gouache|linograbado|ilustr/i);
    }
    expect(postales).toBe(330);
    expect(ciudades[0].designs[0]).toBe("Cabo San Juan (Tayrona)");
    expect(ciudades[10].designs[5]).toBe("Portón de La Candelaria");
  });

  it.skipIf(!hasDb)("publican 11 × (30 postales + 5 series + 5 surtidos), con su menú, sus destinos y sin palabras prohibidas", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    for (const c of ciudades) expect((await publishCollectionSpec(brandId, c)).products).toBe(40);
    expect(await prisma.product.count({ where: { brandId, externalId: { in: ciudades.flatMap((c) => ["A", "B", "C", "D", "E"].flatMap((l) => [1, 2, 3, 4, 5, 6].map((n) => `lpv-${c.prefix}-${l}${n}`))) } } })).toBe(330);
    const productos = await prisma.product.findMany({ where: { brandId, externalId: { in: ciudades.flatMap((c) => [`lpv-${c.prefix}-A1`, `lpv-${c.prefix}-E6`, `lpv-${c.prefix}-C-KIT`, `lpv-${c.prefix}-C-PACK`]) } }, include: { variants: { orderBy: { position: "asc" } } } });
    expect(productos).toHaveLength(44);
    const visible = JSON.stringify(productos.map((p) => [p.name, p.description, p.attributes, p.slug, p.variants.map((v) => v.option1Value)]));
    expect(visible).not.toMatch(/\b[Kk]its?\b|\b[Pp]acks?\b|ilustr|curada|exclusiva|premium|influencer|acuarela|gouache|linograbado|mini p/i);
    expect(Number(productos.find((p) => p.externalId === "lpv-CTG-A1")!.price)).toBe(6000);
    expect(Number(productos.find((p) => p.externalId === "lpv-CTG-C-KIT")!.price)).toBe(30000);
    expect(productos.find((p) => p.externalId === "lpv-CTG-C-PACK")!.variants.map((v) => Number(v.price))).toEqual([90000, 165600, 302400]);
    const temas = (await listStorefrontMenuTree(brandId)).find((n) => n.label === "Temas")!;
    expect(temas.children.find((n) => n.label === "Ciudades y regiones")!.children.map((n) => n.label).sort()).toEqual(["Bogotá I", "Cartagena I", "Colombia Clásica I", "Eje Cafetero I", "Medellín I"]);
    expect(temas.children.find((n) => n.label === "Pueblos y puertas")!.children).toHaveLength(4);
    expect(temas.children.find((n) => n.label === "Naturaleza")!.children.map((n) => n.label).sort()).toEqual(["Aguas dulces", "Arrecifes y vida marina"]);
    const attr = async (code: string) => (await prisma.product.findFirstOrThrow({ where: { brandId, externalId: `lpv-${code}` } })).attributes;
    expect(await attr("CTG-D5")).toMatchObject({ Destino: "Cartagena" });
    expect(await attr("BOG-A2")).toMatchObject({ Destino: "Bogotá" });
    expect(await attr("MED-E1")).toMatchObject({ Destino: "Medellín" });
    expect(await attr("PBA-C3")).toMatchObject({ Departamento: "Boyacá" });
    expect(await attr("MAR-B4")).toMatchObject({ Destino: "Colombia" });
    expect(await attr("PTA-A6")).toMatchObject({ Destino: "San Andrés" });
    expect(await attr("CLA-A4")).toMatchObject({ Destino: "Guatapé", Departamento: "Antioquia" });
  }, 300_000);
});

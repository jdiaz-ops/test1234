import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { afinidadDe, parseLpv, pickExplore, rankRelated, siblingExternalIds } from "@/lib/palmera-afinidad";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { applyLaPalmeraViajeraPreset, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { applyPalmeraAjustes } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { publishCollectionSpec } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { NEW_COLLECTIONS } from "@/server/services/store-presets/lapalmeraviajera-colecciones";
import { getSiblingProducts } from "@/server/services/product-sibling-service";
import { getCollectionRecommendations, getCompleteSet, getExploreCollections, getExploreSurtidos, getThematicRelated } from "@/server/services/storefront-discovery-service";
import { hasDb } from "./helpers";

describe("afinidad de postales y series", () => {
  it("lee el código de postales, series y surtidos", () => {
    expect(parseLpv("lpv-A3")).toEqual({ prefix: "SMC", letter: "A", kind: "postal", n: 3 });
    expect(parseLpv("lpv-FLO-C5")).toEqual({ prefix: "FLO", letter: "C", kind: "postal", n: 5 });
    expect(parseLpv("lpv-FLO-B-KIT")).toMatchObject({ kind: "serie", letter: "B" });
    expect(parseLpv("lpv-FLO-B-PACK")).toMatchObject({ kind: "surtido" });
    expect(parseLpv("otro")).toBeNull();
  });

  it("los otros estilos de una postal y de una serie", () => {
    expect(siblingExternalIds(parseLpv("lpv-FLO-B2")!)).toEqual(["A", "B", "C", "D", "E"].map((l) => `lpv-FLO-${l}2`));
    expect(siblingExternalIds(parseLpv("lpv-A1")!)[2]).toBe("lpv-C1");
    expect(siblingExternalIds(parseLpv("lpv-FLO-B-KIT")!)[4]).toBe("lpv-FLO-E-KIT");
  });

  it("flores con flores, vírgenes con vírgenes", () => {
    expect(afinidadDe("FLO")).toBe(afinidadDe("CFL"));
    expect(afinidadDe("FLO")).not.toBe(afinidadDe("VIR"));
    const pool = ["FLO", "FLT", "VIR", "AVE"].flatMap((p) =>
      ["A", "B"].flatMap((l) => [1, 2, 3, 4, 5, 6].map((n) => ({ id: `${p}${l}${n}`, externalId: `lpv-${p}-${l}${n}` }))),
    );
    const me = { id: "FLOA1", externalId: "lpv-FLO-A1" };
    const chosen = rankRelated(me, pool, 4);
    expect(chosen).toHaveLength(4);
    expect(chosen.every((c) => /^lpv-(FLO|FLT)-/.test(c.externalId))).toBe(true);
    expect(chosen.some((c) => c.externalId === "lpv-FLO-B1")).toBe(false); // el mismo diseño sale como otro estilo
    expect(new Set(chosen.map((c) => c.externalId.replace(/-[AB]/, ""))).size).toBe(4); // sin repetir diseño
    // Otra postal, otros similares.
    const other = rankRelated({ id: "FLOA4", externalId: "lpv-FLO-A4" }, pool, 4).map((c) => c.id);
    expect(other).not.toEqual(chosen.map((c) => c.id));
  });

  it("explorar muestra otras temáticas, alternando, sin la propia", () => {
    const cols = ["flores-tropicales", "orquideas-de-colombia", "virgenes-de-colombia", "aves-del-caribe", "mamiferos-de-colombia"].map((slug) => ({ slug }));
    const prefix = (slug: string) => ({ "flores-tropicales": "FLT", "orquideas-de-colombia": "FLO", "virgenes-de-colombia": "VIR", "aves-del-caribe": "AVK", "mamiferos-de-colombia": "FAN" })[slug] ?? null;
    const picked = pickExplore(cols, prefix, afinidadDe("FLO"), "x", 8).map((c) => c.slug);
    expect(picked).toHaveLength(3);
    expect(picked).not.toContain("flores-tropicales");
    expect(picked).not.toContain("orquideas-de-colombia");
  });
});

describe("la ficha: otros estilos, similares y explorar", () => {
  it.skipIf(!hasDb)("postales y series muestran sus otros estilos; los similares son del mismo motivo; explorar trae otras temáticas", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    for (const prefix of ["FLO", "FLT", "VIR", "AVE"]) await publishCollectionSpec(brandId, NEW_COLLECTIONS.find((c) => c.prefix === prefix)!);
    await prisma.product.updateMany({ where: { brandId, externalId: { startsWith: "lpv-" } }, data: { status: "ACTIVE", available: true } });
    await prisma.brandCollection.updateMany({ where: { brandId }, data: { imageUrl: "https://example.com/c.png" } });

    // Postal: sus 5 estilos.
    const postal = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-FLO-B2" } });
    const groups = await getSiblingProducts(brandId, postal);
    expect(groups).toHaveLength(1);
    expect(groups[0].axis).toBe("Estilo");
    expect(groups[0].items).toHaveLength(5);
    expect(groups[0].items.filter((i) => i.current)).toHaveLength(1);
    expect(groups[0].current).toBe("Serigrafía");
    expect(groups[0].group).not.toMatch(/Postal|·/);

    // Serie de 6: sus estilos también.
    const serie = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-FLO-C-KIT" } });
    const seriesGroups = await getSiblingProducts(brandId, serie);
    expect(seriesGroups[0].items).toHaveLength(5);
    expect(seriesGroups[0].current).toBe("Minimal de línea");

    // Similares: flores con flores.
    const related = (await getThematicRelated(brandId, postal.id, 4))!;
    expect(related).toHaveLength(4);
    const externalIds = related.map((r) => r.externalId!);
    expect(externalIds.every((id) => /^lpv-(FLO|FLT)-[A-E][1-6]$/.test(id))).toBe(true);
    const relatedSeries = (await getThematicRelated(brandId, serie.id, 4))!;
    expect(relatedSeries.every((r) => /^lpv-FLT-[A-E]-KIT$/.test(r.externalId!))).toBe(true);

    // Explorar: otras temáticas, no flores.
    const explore = await getExploreCollections(brandId, postal.id, 8);
    expect(explore.length).toBeGreaterThanOrEqual(2);
    expect(explore.map((c) => c.slug)).toEqual(expect.arrayContaining(["virgenes-de-colombia", "aves-de-la-sierra-nevada"]));
    expect(explore.some((c) => /flores|orquideas|colibri/.test(c.slug))).toBe(false);
    expect(explore.some((c) => c.slug === "todas-las-postales")).toBe(false);

    // Al final de la colección de orquídeas: series de flores y otras temáticas; Mayoristas no lleva.
    const rec = await getCollectionRecommendations(brandId, "orquideas-de-colombia");
    expect(rec.similar).toHaveLength(4);
    expect(rec.similar.every((r) => /^lpv-FLT-[A-E]-KIT$/.test(r.externalId!))).toBe(true);
    expect(rec.explore.map((c) => c.slug)).toEqual(expect.arrayContaining(["virgenes-de-colombia", "aves-de-la-sierra-nevada"]));
    expect(rec.explore.some((c) => /flores|orquideas|colibri/.test(c.slug))).toBe(false);
    expect(await getCollectionRecommendations(brandId, "mayoristas")).toEqual({ similar: [], explore: [] });

    // Completa tu serie: 2 postales más del mismo estilo y colección; de una serie, 2 series parecidas.
    const set = (await getCompleteSet(brandId, postal.id))!;
    expect(set.kind).toBe("postal");
    expect(set.items).toHaveLength(2);
    const setIds = (await prisma.product.findMany({ where: { id: { in: set.items.map((i) => i.id) } }, select: { externalId: true } })).map((p) => p.externalId!);
    expect(setIds.every((id) => /^lpv-FLO-B[1-6]$/.test(id) && id !== "lpv-FLO-B2")).toBe(true);
    expect(set.items[0].shortName).not.toMatch(/Postal|·/);
    const serieSet = (await getCompleteSet(brandId, serie.id))!;
    expect(serieSet.kind).toBe("serie");
    expect((await prisma.product.findMany({ where: { id: { in: serieSet.items.map((i) => i.id) } }, select: { externalId: true } })).every((p) => /^lpv-FLT-[A-E]-KIT$/.test(p.externalId!))).toBe(true);

    // Mayoristas: la misma lógica, pero solo con surtidos (nunca postales sueltas).
    const surtido = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-FLO-B-PACK" } });
    const surtidoGroups = await getSiblingProducts(brandId, surtido);
    expect(surtidoGroups[0].axis).toBe("Estilo");
    expect(surtidoGroups[0].items).toHaveLength(5);
    expect(surtidoGroups[0].current).toBe("Serigrafía");
    expect(surtidoGroups[0].group).toBe("Orquídeas de Colombia");
    const relatedSurtidos = (await getThematicRelated(brandId, surtido.id, 4))!;
    expect(relatedSurtidos.length).toBeGreaterThanOrEqual(2);
    expect(relatedSurtidos.every((r) => /^lpv-FLT-[A-E]-PACK$/.test(r.externalId!))).toBe(true);
    const exploreSurtidos = await getExploreSurtidos(brandId, surtido.id, 8);
    const prefixes = exploreSurtidos.map((p) => p.externalId!.split("-")[1]);
    expect(exploreSurtidos.every((p) => p.externalId!.endsWith("-PACK"))).toBe(true);
    expect(new Set(prefixes).size).toBe(prefixes.length); // uno por colección
    expect(prefixes).toEqual(expect.arrayContaining(["VIR", "AVE"]));
    expect(prefixes.some((p) => p === "FLO" || p === "FLT")).toBe(false);
    // En una postal, explorar no trae surtidos.
    expect(await getExploreSurtidos(brandId, postal.id, 8)).toEqual([]);
    expect(await getCompleteSet(brandId, surtido.id)).toBeNull(); // los surtidos no llevan el combo
  }, 120_000);
});

describe("pared de postales solo en Óleo", () => {
  it.skipIf(!hasDb)("el paso quita la pared de las series y surtidos de B a E y no se repite", async () => {
    const { applyPalmeraSinParedEnOtrosEstilos } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await publishCollectionSpec(brandId, NEW_COLLECTIONS.find((c) => c.prefix === "FLO")!);
    // Como estaba publicado antes: serie con 11 (pared en el lugar 5) y surtido con 10 (pared en el 4).
    const kit = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-FLO-B-KIT" } });
    const pack = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-FLO-B-PACK" }, include: { variants: true } });
    const antesKit = ["s1", "s2", "s3", "s4", "PARED", "p1", "p2", "p3", "p4", "p5", "p6"];
    const antesPack = ["t", "s3", "s4", "PARED", "p1", "p2", "p3", "p4", "p5", "p6"];
    await prisma.productImage.deleteMany({ where: { productId: { in: [kit.id, pack.id] } } });
    await prisma.productImage.createMany({ data: [...antesKit.map((url, position) => ({ productId: kit.id, url, position })), ...antesPack.map((url, position) => ({ productId: pack.id, url, position }))] });
    for (const v of pack.variants) await prisma.productVariant.update({ where: { id: v.id }, data: { images: antesPack } });

    expect(await applyPalmeraSinParedEnOtrosEstilos(brandId, ["FLO"])).toBeGreaterThanOrEqual(5);
    expect(await applyPalmeraSinParedEnOtrosEstilos(brandId, ["FLO"])).toBe(0);
    const imgs = async (id: string) => (await prisma.productImage.findMany({ where: { productId: id }, orderBy: { position: "asc" } })).map((i) => [i.url, i.position]);
    expect((await imgs(kit.id)).map((i) => i[0])).toEqual(["s1", "s2", "s3", "s4", "p1", "p2", "p3", "p4", "p5", "p6"]);
    expect((await imgs(kit.id)).map((i) => i[1])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect((await imgs(pack.id)).map((i) => i[0])).toEqual(["t", "s3", "s4", "p1", "p2", "p3", "p4", "p5", "p6"]);
    const variants = await prisma.productVariant.findMany({ where: { productId: pack.id } });
    expect(variants.every((v) => v.images.length === 9 && !v.images.includes("PARED"))).toBe(true);
  }, 60_000);
});

describe("retirar una colección de la tienda", () => {
  it.skipIf(!hasDb)("borra postales, series, surtidos, colección y menú; oculta lo que tuvo pedidos; limpia destinos sin página y no se repite", async () => {
    const { applyPalmeraQuitarColeccion } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    const { pruneDestinationMenu } = await import("@/server/services/destination-service");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    const flo = NEW_COLLECTIONS.find((c) => c.prefix === "FLO")!;
    await publishCollectionSpec(brandId, flo);
    await prisma.product.updateMany({ where: { brandId, externalId: { startsWith: "lpv-FLO-" } }, data: { status: "ACTIVE", available: true } });
    // Una postal ya vendida: se oculta en vez de borrarse.
    const vendida = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-FLO-A1" } });
    const order = await prisma.storeOrder.create({ data: { brandId, reference: `ret_${Date.now()}`, buyerName: "Ana", buyerEmail: "ana@correo.com", buyerPhone: "3000000000", subtotalCents: 600000, totalCents: 600000, paymentMode: "TEST", status: "PAID" } });
    await prisma.storeOrderItem.create({ data: { orderId: order.id, productId: vendida.id, name: vendida.name, unitPriceCents: 600000, quantity: 1 } });
    // Un destino que ya no tiene página queda en el menú: se limpia.
    const { createStorefrontMenuItem } = await import("@/server/services/store-page-service");
    const root = (await prisma.storefrontMenuItem.findFirst({ where: { brandId, label: "Destinos", parentId: null } })) ?? (await createStorefrontMenuItem(brandId, { label: "Destinos", url: "#", parentId: null }));
    await createStorefrontMenuItem(brandId, { label: "Buga", url: "/destinos/buga", parentId: root.id });

    const result = await applyPalmeraQuitarColeccion(brandId, "FLO", flo.slug);
    expect(result).toMatchObject({ hidden: 1, collection: 1 });
    expect(result.deleted).toBe(39);
    expect(await prisma.product.count({ where: { brandId, externalId: { startsWith: "lpv-FLO-" } } })).toBe(1);
    const hidden = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-FLO-A1" } });
    expect([hidden.status, hidden.available, hidden.sku]).toEqual(["DRAFT", false, "FLO-A1-retirado"]);
    expect(await prisma.brandCollection.count({ where: { brandId, slug: flo.slug } })).toBe(0);
    expect(await prisma.storefrontMenuItem.count({ where: { brandId, url: `/coleccion/${flo.slug}` } })).toBe(0);
    expect(await pruneDestinationMenu(brandId)).toBe(1);
    expect(await prisma.storefrontMenuItem.count({ where: { brandId, url: "/destinos/buga" } })).toBe(0);
    expect(await applyPalmeraQuitarColeccion(brandId, "FLO", flo.slug)).toMatchObject({ deleted: 0, hidden: 1, collection: 0, menu: 0 });
  }, 90_000);
});

describe("Todas las postales solo con sueltas", () => {
  it.skipIf(!hasDb)("saca las series de «Todas las postales» y las deja en la suya; no se repite", async () => {
    const { applyPalmeraTodasSoloSueltas } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await publishCollectionSpec(brandId, NEW_COLLECTIONS.find((c) => c.prefix === "FLO")!);
    const todas = await prisma.brandCollection.findFirstOrThrow({ where: { brandId, slug: "todas-las-postales" } });
    const slugsOf = async (externalId: string) => (await prisma.productBrandCollection.findMany({ where: { product: { brandId, externalId } }, include: { collection: true } })).map((r) => r.collection.slug).sort();
    // Las series nuevas ya no entran a «Todas».
    const { seriesCollection } = await import("@/server/services/store-presets/lapalmeraviajera-catalog");
    const seriesSlug = (await seriesCollection(brandId)).slug;
    expect(await slugsOf("lpv-FLO-A-KIT")).toEqual(["orquideas-de-colombia", seriesSlug].sort());
    // Como estaba en producción: una serie metida en «Todas».
    const serie = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-FLO-B-KIT" } });
    await prisma.productBrandCollection.create({ data: { productId: serie.id, collectionId: todas.id, position: 0 } });
    expect(await slugsOf("lpv-FLO-B-KIT")).toContain("todas-las-postales");
    expect(await applyPalmeraTodasSoloSueltas(brandId)).toBe(1);
    expect(await applyPalmeraTodasSoloSueltas(brandId)).toBe(0);
    expect(await slugsOf("lpv-FLO-B-KIT")).toEqual(["orquideas-de-colombia", seriesSlug].sort());
    const enTodas = await prisma.productBrandCollection.findMany({ where: { collectionId: todas.id }, include: { product: true } });
    expect(enTodas.filter((r) => r.product.externalId?.startsWith("lpv-FLO-"))).toHaveLength(30);
    expect(enTodas.every((r) => !/-(KIT|PACK)$/.test(r.product.externalId!))).toBe(true);
  }, 90_000);
});

describe("menú: Temas ordenado", () => {
  it.skipIf(!hasDb)("pasa Destinos y las series dentro de Temas, deshace los grupos de lugar y deja el orden pedido; no se repite", async () => {
    const { organizeTemasMenu } = await import("@/server/services/menu-destinos");
    const { createStorefrontMenuItem } = await import("@/server/services/store-page-service");
    const { listStorefrontMenuTree } = await import("@/server/services/store-page-service");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await prisma.storefrontMenuItem.deleteMany({ where: { brandId } });
    // Como estaba en producción: Destinos y Temas en el primer nivel, y Todas y Series de 6 sueltas.
    const destinos = await createStorefrontMenuItem(brandId, { label: "Destinos", url: "#" });
    const sm = await createStorefrontMenuItem(brandId, { label: "Santa Marta", url: "#", parentId: destinos.id });
    await createStorefrontMenuItem(brandId, { label: "Santa Marta Clásica", url: "/coleccion/santa-marta-clasica", parentId: sm.id });
    await createStorefrontMenuItem(brandId, { label: "Ciudades", url: "/destinos/cartagena", parentId: destinos.id });
    const temas = await createStorefrontMenuItem(brandId, { label: "Temas", url: "#" });
    const aves = await createStorefrontMenuItem(brandId, { label: "Aves", url: "#", parentId: temas.id });
    await createStorefrontMenuItem(brandId, { label: "Aves del Caribe", url: "/coleccion/aves-del-caribe", parentId: aves.id });
    await createStorefrontMenuItem(brandId, { label: "Animales", url: "#", parentId: temas.id });
    await createStorefrontMenuItem(brandId, { label: "Todas las postales", url: "/coleccion/todas-las-postales" });
    await createStorefrontMenuItem(brandId, { label: "Series de 6", url: "/coleccion/series-de-6" });
    await createStorefrontMenuItem(brandId, { label: "Mayoristas", url: "/pagina/mayoristas" });

    await organizeTemasMenu(brandId);
    await organizeTemasMenu(brandId);
    const tree = await listStorefrontMenuTree(brandId);
    expect(tree.map((n) => n.label)).toEqual(["Temas", "Mayoristas"]);
    const kids = tree[0].children;
    expect(kids.map((n) => n.label)).toEqual(["Ver todas las postales", "Series de 6 postales", "Destinos", "Aves", "Animales"]);
    expect(kids.map((n) => n.url)).toEqual(["/coleccion/todas-las-postales", "/coleccion/series-de-6", "#", "#", "#"]);
    // Sin el grupo «Santa Marta»: la colección cuelga de Destinos.
    expect(kids[2].children.map((n) => n.label)).toEqual(["Santa Marta Clásica", "Ciudades"]);
    expect(kids[3].children.map((n) => n.label)).toEqual(["Aves del Caribe"]);
  }, 60_000);
});

describe("Barra móvil con «Ver categorías»", () => {
  it.skipIf(!hasDb)("enciende el botón del medio hacia /coleccion y no se repite", async () => {
    const { applyPalmeraBarraMovil } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    const { parseThemeConfig } = await import("@/lib/brand-theme");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraBarraMovil(brandId);
    await applyPalmeraBarraMovil(brandId);
    const theme = await prisma.brandTheme.findUniqueOrThrow({ where: { brandId } });
    const nav = parseThemeConfig(theme.draftConfig).mobileNav;
    expect(nav.enabled).toBe(true);
    expect(nav.items.map((i) => [i.enabled, i.label, i.url])).toEqual([[true, "Inicio", "/"], [true, "Ver categorías", "/coleccion"], [true, "Carrito", "/carrito"]]);
  }, 90_000);
});

describe("reforma del menú y la portada (2026-12-21)", () => {
  it.skipIf(!hasDb)("menú: arriba cinco ítems, Aves y animales juntos, sin Ciudades y regiones, Destinos corto; no se repite", async () => {
    const { organizeMenuV2 } = await import("@/server/services/menu-destinos");
    const { createStorefrontMenuItem, listStorefrontMenuTree } = await import("@/server/services/store-page-service");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await prisma.storefrontMenuItem.deleteMany({ where: { brandId } });
    const temas = await createStorefrontMenuItem(brandId, { label: "Temas", url: "#" });
    await createStorefrontMenuItem(brandId, { label: "Ver todas las postales", url: "/coleccion/todas-las-postales", parentId: temas.id });
    await createStorefrontMenuItem(brandId, { label: "Series de 6 postales", url: "/coleccion/series-de-6", parentId: temas.id });
    const destinos = await createStorefrontMenuItem(brandId, { label: "Destinos", url: "#", parentId: temas.id });
    for (const s of ["cartagena", "tunja", "boyaca", "popayan", "santa-marta"]) await createStorefrontMenuItem(brandId, { label: s, url: `/destinos/${s}`, parentId: destinos.id });
    await createStorefrontMenuItem(brandId, { label: "Ver todos los destinos", url: "/destinos", parentId: destinos.id });
    const aves = await createStorefrontMenuItem(brandId, { label: "Aves", url: "#", parentId: temas.id });
    await createStorefrontMenuItem(brandId, { label: "Aves emblemáticas", url: "/coleccion/aves-emblematicas", parentId: aves.id });
    const animales = await createStorefrontMenuItem(brandId, { label: "Animales", url: "#", parentId: temas.id });
    await createStorefrontMenuItem(brandId, { label: "Mamíferos", url: "/coleccion/mamiferos", parentId: animales.id });
    const ciudades = await createStorefrontMenuItem(brandId, { label: "Ciudades y regiones", url: "#", parentId: temas.id });
    await createStorefrontMenuItem(brandId, { label: "Cartagena I", url: "/coleccion/cartagena-i", parentId: ciudades.id });
    await createStorefrontMenuItem(brandId, { label: "Mayoristas", url: "/pagina/mayoristas" });

    await organizeMenuV2(brandId);
    await organizeMenuV2(brandId);
    const tree = await listStorefrontMenuTree(brandId);
    expect(tree.map((n) => n.label)).toEqual(["Todas las postales", "Temas", "Destinos", "Series de 6 postales", "Mayoristas"]);
    const temasNode = tree[1];
    expect(temasNode.children.map((n) => n.label)).toEqual(["Aves y animales"]);
    expect(temasNode.children[0].children.map((n) => n.label)).toEqual(["Aves emblemáticas", "Mamíferos"]);
    // Destinos: solo los curados que existían (Cartagena, Boyacá, Santa Marta), en su orden, y «Ver todos» al final.
    expect(tree[2].children.map((n) => n.url)).toEqual(["/destinos/santa-marta", "/destinos/cartagena", "/destinos/boyaca", "/destinos"]);
    expect(await prisma.storefrontMenuItem.count({ where: { brandId, label: "Cartagena I" } })).toBe(0);
  }, 60_000);

  it.skipIf(!hasDb)("portada: «Explora a tu manera» tras el carrusel, frase de marca después de los productos, series sin precio; no se repite", async () => {
    const { applyPalmeraPortada, applyPalmeraValores, applyPalmeraFraseDeMarca, applyPalmeraPortadaV2, applyPalmeraTextosGoogle, PALMERA_DESCRIPCION } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await applyPalmeraPortada(brandId);
    await applyPalmeraValores(brandId);
    await applyPalmeraFraseDeMarca(brandId);
    // Sin fotos en Cloudflare todavía: queda para otra corrida.
    expect(await applyPalmeraPortadaV2(brandId)).toBe("later");
    await prisma.product.updateMany({ where: { brandId, externalId: { in: ["lpv-VIR-A-KIT", "lpv-FLO-A-KIT", "lpv-CTG-A-KIT", "lpv-SMC-A-KIT"] } }, data: { imageUrl: "https://pub-x.r2.dev/fotos/a.webp" } });
    await publishCollectionSpec(brandId, NEW_COLLECTIONS.find((c) => c.prefix === "FLO")!);
    await prisma.product.updateMany({ where: { brandId, externalId: "lpv-FLO-A-KIT" }, data: { imageUrl: "https://pub-x.r2.dev/fotos/a.webp", status: "ACTIVE" } });
    await prisma.product.updateMany({ where: { brandId, externalId: "lpv-SMC-A-KIT" }, data: { imageUrl: "https://pub-x.r2.dev/fotos/a.webp", status: "ACTIVE" } });
    expect(await applyPalmeraPortadaV2(brandId)).toBe("done");
    expect(await applyPalmeraPortadaV2(brandId)).toBe("done");
    const secs = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
    const names = secs.map((x) => (x.config as { name?: string; title?: string }).name || (x.config as { title?: string }).title);
    expect(names.slice(0, 5)).toEqual(["Carrusel de portada", "Explora a tu manera", "Series de 6 postales", "Postales", "Frase de marca"]);
    expect(secs.filter((x) => (x.config as { name?: string }).name === "Explora a tu manera")).toHaveLength(1);
    expect(JSON.stringify(secs[2].config)).not.toMatch(/\$30\.000|36\.000/);

    const { applyPalmeraPortadaV3 } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    expect(await applyPalmeraPortadaV3(brandId)).toBe("done");
    expect(await applyPalmeraPortadaV3(brandId)).toBe("done");
    const v3 = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
    const v3names = v3.map((x) => (x.config as { name?: string; title?: string }).name || (x.config as { title?: string }).title);
    expect(v3names.slice(0, 3)).toEqual(["Carrusel de portada", "Frase de marca", "Explora a tu manera"]);
    expect(v3.find((x) => (x.config as { title?: string }).title === "Series de 6 postales")?.enabled).toBe(false);

    const { applyPalmeraExploraTodas } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    await prisma.product.updateMany({ where: { brandId, externalId: "lpv-FLO-A-KIT" }, data: { imageUrl: "https://pub-x.r2.dev/fotos/otra.webp" } });
    expect(await applyPalmeraExploraTodas(brandId)).toBe("done");
    expect(await applyPalmeraExploraTodas(brandId)).toBe("done");
    const exploraCfg = (await prisma.storefrontSection.findMany({ where: { brandId } })).find((x) => (x.config as { name?: string }).name === "Explora a tu manera")!.config as { items: { title: string; link: string }[] };
    expect(exploraCfg.items.map((i) => i.title)).toEqual(["Por tema", "Por destino", "Series de 6 postales", "Todas las postales"]);
    expect(exploraCfg.items.filter((i) => /todas-las-postales/.test(i.link))).toHaveLength(1);
    const { applyPalmeraEncuentraTuPostal } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    expect(await applyPalmeraEncuentraTuPostal(brandId)).toBe("later");
    await prisma.product.updateMany({ where: { brandId, externalId: { in: ["lpv-FLO-A1", "lpv-FLO-A2", "lpv-FLO-A3", "lpv-FLO-A4", "lpv-A1"] } }, data: { imageUrl: "https://pub-x.r2.dev/fotos/postal.webp", status: "ACTIVE" } });
    expect(await applyPalmeraEncuentraTuPostal(brandId)).toBe("done");
    expect(await applyPalmeraEncuentraTuPostal(brandId)).toBe("done");
    const enc = (await prisma.storefrontSection.findMany({ where: { brandId } })).find((x) => (x.config as { name?: string }).name === "Encuentra tu postal")!.config as { layout: string; title: string; items: { title: string }[] };
    expect(enc.layout).toBe("postcards");
    expect(enc.title).toBe("Encuentra tu postal");
    expect(enc.items.map((i) => i.title)).toEqual(["Religiosas", "Naturaleza", "Destinos", "Todas las postales"]);
    const { applyPalmeraHeroTextos } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    expect(await applyPalmeraHeroTextos(brandId)).toBe("done");
    expect(await applyPalmeraHeroTextos(brandId)).toBe("done");
    const heroCfg = (await prisma.storefrontSection.findMany({ where: { brandId } })).find((x) => (x.config as { name?: string }).name === "Carrusel de portada")!.config as { items: { link: string; text: string; buttonText: string }[] };
    expect(heroCfg.items[0].link).toMatch(/series-de-6|kits-de-6/);
    expect(JSON.stringify(heroCfg)).not.toMatch(/ilustr|\$30\.000|36\.000/);
    expect(heroCfg.items.map((i) => i.buttonText)).toEqual(["Ver las series", "Ver las vírgenes", "Ver Santa Marta"]);
    // Y el arreglo: los banners vuelven a ir sin texto ni botón (la imagen ya los trae pintados).
    const { applyPalmeraHeroSoloImagen } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    expect(await applyPalmeraHeroSoloImagen(brandId)).toBe("done");
    const solo = (await prisma.storefrontSection.findMany({ where: { brandId } })).find((x) => (x.config as { name?: string }).name === "Carrusel de portada")!.config as { items: { link: string; text: string; buttonText: string }[] };
    expect(solo.items.every((i) => i.text === "" && i.buttonText === "")).toBe(true);
    expect(solo.items[0].link).toMatch(/series-de-6|kits-de-6/);

    const { applyPalmeraPortadaSinFilas } = await import("@/server/services/store-presets/lapalmeraviajera-ajustes");
    expect(await applyPalmeraPortadaSinFilas(brandId)).toBe(2);
    expect(await applyPalmeraPortadaSinFilas(brandId)).toBe(0);
    const visibles = (await prisma.storefrontSection.findMany({ where: { brandId, enabled: true }, orderBy: { position: "asc" } })).map((x) => (x.config as { name?: string; title?: string }).name || (x.config as { title?: string }).title);
    expect(visibles).not.toContain("Postales");
    expect(visibles).not.toContain("Bloques de colección");
    expect(visibles.slice(0, 3)).toEqual(["Carrusel de portada", "Frase de marca", "Encuentra tu postal"]);

    await applyPalmeraTextosGoogle(brandId);
    const brand = await prisma.brandProfile.findUniqueOrThrow({ where: { id: brandId }, select: { description: true } });
    expect(brand.description).toBe(PALMERA_DESCRIPCION);
    expect(brand.description).not.toMatch(/ilustr/i);
  }, 90_000);
});

describe("juntar colecciones (2026-12-21)", () => {
  it.skipIf(!hasDb)("pasa las postales a la colección nueva, redirige las viejas, arregla el menú y no se repite", async () => {
    const { mergeStoreCollections, organizeMenuV3 } = await import("@/server/services/store-presets/lapalmeraviajera-unir");
    const { listStorefrontMenuTree, createStorefrontMenuItem } = await import("@/server/services/store-page-service");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    for (const prefix of ["FLO", "FLT"]) await publishCollectionSpec(brandId, NEW_COLLECTIONS.find((c) => c.prefix === prefix)!);
    const pueblos = await createStorefrontMenuItem(brandId, { label: "Pueblos y puertas", url: "#", parentId: (await prisma.storefrontMenuItem.findFirstOrThrow({ where: { brandId, label: "Temas" } })).id });
    expect(pueblos.id).toBeTruthy();
    const count = async (slug: string) => prisma.productBrandCollection.count({ where: { collection: { brandId, slug } } });
    const before = (await count("orquideas-de-colombia")) + (await count("flores-tropicales"));
    expect(before).toBeGreaterThan(0);

    const first = await mergeStoreCollections(brandId);
    expect(first.merged).toBe(1);
    await organizeMenuV3(brandId);
    const again = await mergeStoreCollections(brandId);
    expect(again).toEqual({ merged: 0, moved: 0 });
    await organizeMenuV3(brandId);

    expect(await prisma.brandCollection.count({ where: { brandId, slug: { in: ["orquideas-de-colombia", "flores-tropicales"] } } })).toBe(0);
    const flores = await prisma.brandCollection.findFirstOrThrow({ where: { brandId, name: "Flores de Colombia" } });
    expect(await count(flores.slug)).toBe(before);
    const red = await prisma.storefrontRedirect.findUnique({ where: { brandId_fromPath: { brandId, fromPath: "/collections/orquideas-de-colombia" } } });
    expect(red?.toPath).toBe(`/coleccion/${flores.slug}`);
    const tree = await listStorefrontMenuTree(brandId);
    const temasNode = tree.find((n) => n.label === "Temas")!;
    const naturaleza = temasNode.children.find((n) => n.label === "Naturaleza")!;
    expect(naturaleza.children.map((n) => n.label)).toEqual(["Flores de Colombia"]);
    expect(temasNode.children.some((n) => n.label === "Pueblos y puertas")).toBe(false);
  }, 120_000);
});

describe("Destinos dentro de Temas (2026-12-21)", () => {
  it.skipIf(!hasDb)("después de la reforma, Destinos vuelve a ser el primer submenú de Temas", async () => {
    const { organizeMenuV2, moveDestinosIntoTemas } = await import("@/server/services/menu-destinos");
    const { createStorefrontMenuItem, listStorefrontMenuTree } = await import("@/server/services/store-page-service");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await prisma.storefrontMenuItem.deleteMany({ where: { brandId } });
    const temas = await createStorefrontMenuItem(brandId, { label: "Temas", url: "#" });
    await createStorefrontMenuItem(brandId, { label: "Ver todas las postales", url: "/coleccion/todas-las-postales", parentId: temas.id });
    await createStorefrontMenuItem(brandId, { label: "Series de 6 postales", url: "/coleccion/series-de-6", parentId: temas.id });
    const destinos = await createStorefrontMenuItem(brandId, { label: "Destinos", url: "#", parentId: temas.id });
    await createStorefrontMenuItem(brandId, { label: "Cartagena", url: "/destinos/cartagena", parentId: destinos.id });
    await createStorefrontMenuItem(brandId, { label: "Ver todos los destinos", url: "/destinos", parentId: destinos.id });
    const rel = await createStorefrontMenuItem(brandId, { label: "Religiosas", url: "#", parentId: temas.id });
    expect(rel.id).toBeTruthy();
    await createStorefrontMenuItem(brandId, { label: "Mayoristas", url: "/pagina/mayoristas" });

    await organizeMenuV2(brandId);
    expect((await listStorefrontMenuTree(brandId)).map((n) => n.label)).toContain("Destinos");
    await moveDestinosIntoTemas(brandId);
    await moveDestinosIntoTemas(brandId);
    const tree = await listStorefrontMenuTree(brandId);
    expect(tree.map((n) => n.label)).toEqual(["Todas las postales", "Temas", "Series de 6 postales", "Mayoristas"]);
    expect(tree[1].children.map((n) => n.label)).toEqual(["Destinos", "Religiosas"]);
    expect(tree[1].children[0].children.map((n) => n.url)).toEqual(["/destinos/cartagena", "/destinos"]);
  }, 60_000);
});

describe("ver todo y orden alfabético (2026-12-21)", () => {
  it.skipIf(!hasDb)("Ver todo primero, orden alfabético, Aves y animales dentro de Naturaleza, iglesias en una sola", async () => {
    const { groupStoreCollections, mergeStoreCollections, organizeMenuIglesias, organizeMenuV4, MERGE_PLANS_IGLESIAS } = await import("@/server/services/store-presets/lapalmeraviajera-unir");
    const { createStorefrontMenuItem, listStorefrontMenuTree } = await import("@/server/services/store-page-service");
    const { createBrandCollection } = await import("@/server/services/brand-collection-service");
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    const bySlug = (slug: string) => NEW_COLLECTIONS.find((c) => c.slug === slug)!;
    for (const slug of ["santuarios-e-iglesias-i", "iglesias-de-cartagena", "aves-del-caribe"]) await publishCollectionSpec(brandId, bySlug(slug));
    await mergeStoreCollections(brandId, MERGE_PLANS_IGLESIAS);
    // Colecciones ya juntas antes (nombres de hoy), con sus productos.
    for (const name of ["Aves de Colombia", "Mamíferos de Colombia"]) await createBrandCollection(brandId, { name });
    const aves = await prisma.brandCollection.findFirstOrThrow({ where: { brandId, name: "Aves de Colombia" } });
    const caribe = await prisma.brandCollection.findFirstOrThrow({ where: { brandId, slug: "aves-del-caribe" } });
    for (const row of await prisma.productBrandCollection.findMany({ where: { collectionId: caribe.id } })) await prisma.productBrandCollection.create({ data: { productId: row.productId, collectionId: aves.id, position: row.position } });

    await prisma.storefrontMenuItem.deleteMany({ where: { brandId } });
    const temas = await createStorefrontMenuItem(brandId, { label: "Temas", url: "#" });
    const rel = await createStorefrontMenuItem(brandId, { label: "Religiosas", url: "#", parentId: temas.id });
    await createStorefrontMenuItem(brandId, { label: "Navidad", url: "/coleccion/navidad", parentId: rel.id });
    await createStorefrontMenuItem(brandId, { label: "Vírgenes de Colombia", url: "/coleccion/virgenes-de-colombia", parentId: rel.id });
    const ig = await prisma.brandCollection.findFirstOrThrow({ where: { brandId, name: "Santuarios e iglesias" } });
    await createStorefrontMenuItem(brandId, { label: "Santuarios e iglesias I", url: "/coleccion/santuarios-e-iglesias-i", parentId: rel.id });
    const nat = await createStorefrontMenuItem(brandId, { label: "Naturaleza", url: "#", parentId: temas.id });
    await createStorefrontMenuItem(brandId, { label: "Flores de Colombia", url: "/coleccion/flores-de-colombia", parentId: nat.id });
    const av = await createStorefrontMenuItem(brandId, { label: "Aves y animales", url: "#", parentId: temas.id });
    await createStorefrontMenuItem(brandId, { label: "Aves de Colombia", url: `/coleccion/${aves.slug}`, parentId: av.id });
    await createStorefrontMenuItem(brandId, { label: "Mamíferos de Colombia", url: "/coleccion/mamiferos-de-colombia", parentId: av.id });
    const dest = await createStorefrontMenuItem(brandId, { label: "Destinos", url: "#", parentId: temas.id });
    for (const s of ["santa-marta", "cartagena", "boyaca"]) await createStorefrontMenuItem(brandId, { label: s === "santa-marta" ? "Santa Marta" : s === "cartagena" ? "Cartagena" : "Boyacá", url: `/destinos/${s}`, parentId: dest.id });
    await createStorefrontMenuItem(brandId, { label: "Ver todos los destinos", url: "/destinos", parentId: dest.id });

    expect((await groupStoreCollections(brandId)).created).toBe(3);
    // Las «de todo» llevan solo postales sueltas (nada de series ni surtidos).
    const { applyPalmeraTodoSoloPostales } = await import("@/server/services/store-presets/lapalmeraviajera-unir");
    const todoRows = await prisma.productBrandCollection.findMany({ where: { collection: { brandId, name: "Toda la naturaleza" } }, include: { product: { select: { externalId: true } } } });
    expect(todoRows.length).toBeGreaterThan(0);
    expect(todoRows.every((r) => parseLpv(r.product.externalId)?.kind === "postal")).toBe(true);
    expect(await applyPalmeraTodoSoloPostales(brandId)).toBe(0);
    expect((await groupStoreCollections(brandId)).created).toBe(0);
    await organizeMenuIglesias(brandId);
    await organizeMenuV4(brandId);
    await organizeMenuV4(brandId);
    const tree = await listStorefrontMenuTree(brandId);
    const t = tree.find((n) => n.label === "Temas")!;
    expect(t.children.map((n) => n.label)).toEqual(["Destinos", "Naturaleza", "Religiosas"]);
    expect(t.children[0].children.map((n) => n.label)).toEqual(["Ver todos los destinos", "Boyacá", "Cartagena", "Santa Marta"]);
    expect(t.children[1].children.map((n) => n.label)).toEqual(["Ver toda la naturaleza", "Ver todas las aves y animales", "Aves de Colombia", "Flores de Colombia", "Mamíferos de Colombia"]);
    expect(t.children[2].children.map((n) => n.label)).toEqual(["Ver todo lo religioso", "Navidad", "Santuarios e iglesias", "Vírgenes de Colombia"]);
    expect(ig.slug).toBe("santuarios-e-iglesias");
    // Sin «Temas»: tres grupos arriba, nombres cortos y Ver todo primero.
    const { organizeMenuV5 } = await import("@/server/services/store-presets/lapalmeraviajera-unir");
    await organizeMenuV5(brandId);
    await organizeMenuV5(brandId);
    const t5 = await listStorefrontMenuTree(brandId);
    expect(t5.map((n) => n.label)).toEqual(["Destinos", "Naturaleza", "Religiosas"]);
    expect(t5[1].children.map((n) => n.label)).toEqual(["Ver toda la naturaleza", "Ver todas las aves y animales", "Aves", "Flores", "Mamíferos"]);
    expect(t5[2].children.map((n) => n.label)).toEqual(["Ver todo lo religioso", "Navidad", "Santuarios e iglesias", "Vírgenes"]);
    expect(t5[0].children[0].label).toBe("Ver todos los destinos");
    // Naturaleza: plantas por un lado y «Aves y animales» como submenú.
    const { organizeMenuV6 } = await import("@/server/services/store-presets/lapalmeraviajera-unir");
    await organizeMenuV6(brandId);
    await organizeMenuV6(brandId);
    const t6 = await listStorefrontMenuTree(brandId);
    const nat6 = t6.find((n) => n.label === "Naturaleza")!;
    expect(nat6.children.map((n) => n.label)).toEqual(["Ver toda la naturaleza", "Aves y animales", "Flores"]);
    expect(nat6.children[1].children.map((n) => n.label)).toEqual(["Ver todas las aves y animales", "Aves", "Mamíferos"]);
    const todo = await prisma.brandCollection.findFirstOrThrow({ where: { brandId, name: "Todas las aves y animales" } });
    expect(todo.showInCategories).toBe(false);
    // «Aves y animales» queda como un solo enlace, sin submenú.
    const { applyPalmeraAvesSinSubmenu } = await import("@/server/services/store-presets/lapalmeraviajera-unir");
    expect(await applyPalmeraAvesSinSubmenu(brandId)).toBe("done");
    expect(await applyPalmeraAvesSinSubmenu(brandId)).toBe("done");
    const nat7 = (await listStorefrontMenuTree(brandId)).find((n) => n.label === "Naturaleza")!;
    const aves7 = nat7.children.find((n) => n.label === "Aves y animales")!;
    expect(aves7.children).toEqual([]);
    expect(aves7.url).toMatch(/^\/coleccion\//);
  }, 120_000);
});

import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { applyLaPalmeraViajeraPreset, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { applyPalmeraAjustes } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { publishCollectionSpec, type CollectionSpec } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { ensureDestinationMenu, getDestinationPage, listPublicDestinations, tagAllDestinations } from "@/server/services/destination-service";
import { searchStorefrontProducts } from "@/server/services/store-order-service";
import { hasDb } from "./helpers";

const SAT: CollectionSpec = {
  prefix: "SAT", name: "Santuarios e iglesias I", slug: "santuarios-e-iglesias-i", kind: "tema", group: "Religiosas",
  description: "x", designs: ["Catedral de Sal", "Monserrate", "Popayán", "Chiquinquirá", "Catedral Primada", "Catedral de Santa Marta"], styles: ["A", "B"],
};

describe.skipIf(!hasDb)("destinos de las postales", () => {
  it("etiqueta por diseño (todos los estilos), muestra juntas SMC y SAT-6 en Santa Marta y no repite", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG } });
    const user = await createBrandManually({ companyName: "La Palmera Viajera", storefrontSlug: LA_PALMERA_VIAJERA_SLUG });
    const brandId = user.brandProfile!.id;
    await applyLaPalmeraViajeraPreset(brandId);
    await applyPalmeraAjustes(brandId);
    await publishCollectionSpec(brandId, SAT); // etiqueta solo al publicar
    await prisma.product.updateMany({ where: { brandId }, data: { status: "ACTIVE", available: true } });
    await tagAllDestinations(brandId);
    await tagAllDestinations(brandId);

    // Santa Marta: las 18 postales de la colección 1 + SAT-6 en sus 2 estilos.
    const sm = await getDestinationPage(brandId, "santa-marta");
    expect(sm!.name).toBe("Santa Marta");
    const codes = sm!.products.map((p) => p.externalId);
    expect(codes).toContain("lpv-SAT-A6");
    expect(codes).toContain("lpv-SAT-B6");
    expect(codes.filter((c) => /^lpv-[A-C][1-6]$/.test(c ?? ""))).toHaveLength(18);
    expect(sm!.products.every((p) => !/-KIT$|-PACK$/.test(p.externalId ?? ""))).toBe(true);
    expect(sm!.collections.map((c) => c.slug).sort()).toEqual(["santa-marta-clasica", "santuarios-e-iglesias-i"]);

    // Una postal, varios destinos (Tunja y Boyacá) → aparece en las dos páginas, y un departamento junta ciudades.
    const sat4 = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-SAT-A4" }, include: { destinations: true } });
    expect(sat4.destinations.map((d) => d.slug)).toEqual(["boyaca"]);
    const sat1 = await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-SAT-A1" }, include: { destinations: true } });
    expect(sat1.destinations.map((d) => d.slug).sort()).toEqual(["cundinamarca", "zipaquira"]);
    expect(sat1.attributes).toMatchObject({ Destino: "Zipaquirá", Departamento: "Cundinamarca" });
    expect((await getDestinationPage(brandId, "boyaca"))!.products.map((p) => p.externalId).sort()).toEqual(["lpv-SAT-A4", "lpv-SAT-B4"]);
    expect((await getDestinationPage(brandId, "cundinamarca"))!.products).toHaveLength(2);
    expect(sm!.products.find((p) => p.externalId === "lpv-SAT-A6")!.attributes).toMatchObject({ Destino: "Santa Marta", Departamento: "Magdalena" });

    // Sin 2 postales (diseños) no hay página: Zipaquirá queda solo en el filtro.
    expect(await getDestinationPage(brandId, "zipaquira")).toBeNull();
    expect(await prisma.productDestination.count({ where: { brandId, slug: "zipaquira" } })).toBe(2);
    expect((await prisma.product.findFirstOrThrow({ where: { brandId, externalId: "lpv-SAT-A3" } })).attributes).toMatchObject({ Destino: "Popayán" });
    expect(await getDestinationPage(brandId, "no-existe")).toBeNull();

    // Índice y menú: solo destinos con página y postales a la venta; sin duplicar.
    const list = await listPublicDestinations(brandId);
    expect(list.map((d) => d.slug).sort()).toEqual(["bogota", "boyaca", "cundinamarca", "popayan", "santa-marta"]);
    expect(list.find((d) => d.slug === "santa-marta")!.count).toBe(20);
    await ensureDestinationMenu(brandId);
    expect(await ensureDestinationMenu(brandId)).toBe(0);
    const menu = await prisma.storefrontMenuItem.findMany({ where: { brandId, url: { startsWith: "/destinos" } } });
    expect(menu.map((m) => m.url).sort()).toEqual(["/destinos", "/destinos/bogota", "/destinos/boyaca", "/destinos/santa-marta"]);

    // El buscador encuentra por destino y por colección.
    expect((await searchStorefrontProducts(brandId, "Zipaquirá")).map((p) => p.name).sort()).toEqual(["Postal Catedral de Sal · Minimal de línea".replace("Minimal de línea", "Serigrafía"), "Postal Catedral de Sal · Óleo"].sort());
    expect((await searchStorefrontProducts(brandId, "Santuarios")).length).toBeGreaterThanOrEqual(12);
    // Sin tildes, en plural o con varias palabras también encuentra.
    expect((await searchStorefrontProducts(brandId, "zipaquira")).length).toBe(2);
    expect((await searchStorefrontProducts(brandId, "santuario iglesia")).length).toBeGreaterThanOrEqual(12);
    expect(await searchStorefrontProducts(brandId, "xyzqwerty")).toHaveLength(0);
  });
});

import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { createManualProduct } from "@/server/services/brand-store-product-service";
import { getCollectionCategories } from "@/server/services/collection-categories-service";
import { hasDb } from "./helpers";

describe.skipIf(!hasDb)("categorías del filtro de una colección", () => {
  it("salen del menú y cada producto trae las suyas", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "categorias-test" } });
    const user = await createBrandManually({ companyName: "Categorias Test", storefrontSlug: "categorias-test" });
    const brandId = user.brandProfile!.id;
    const col = async (name: string, slug: string) => prisma.brandCollection.create({ data: { brandId, name, slug } });
    const todo = await col("Toda la naturaleza", "toda-la-naturaleza");
    const flores = await col("Flores", "flores");
    const mar = await col("Mar y aguas", "mar-y-aguas");
    const p = async (name: string, slug: string, into: { id: string }[]) => {
      const product = await createManualProduct(brandId, { name, slug, price: 6000, stock: 5, status: "ACTIVE", images: [`https://x/${slug}.webp`], attributes: { Estilo: "Óleo" } });
      for (const c of into) await prisma.productBrandCollection.create({ data: { productId: product.id, collectionId: c.id, position: 0 } });
      return product;
    };
    const rosa = await p("Rosa", "rosa", [todo, flores]);
    const coral = await p("Coral", "coral", [todo, mar]);
    // Una postal que solo tiene la etiqueta de lugar (sin colección del menú): cuenta por su destino.
    const ciudad = await p("Ciudad", "ciudad", [todo]);
    await prisma.productDestination.create({ data: { brandId, productId: ciudad.id, slug: "cartagena", name: "Cartagena", kind: "ciudad" } });
    const group = await prisma.storefrontMenuItem.create({ data: { brandId, label: "Naturaleza", url: "#", position: 0 } });
    const item = (label: string, url: string, position: number) => prisma.storefrontMenuItem.create({ data: { brandId, label, url, parentId: group.id, position } });
    await item("Ver toda la naturaleza", "/coleccion/toda-la-naturaleza", 0);
    await item("Flores", "/coleccion/flores", 1);
    await item("Mar y aguas", "/coleccion/mar-y-aguas", 2);
    await item("Cartagena", "/destinos/cartagena", 3);
    const menu = [{ id: group.id, label: "Naturaleza", url: "#", children: (await prisma.storefrontMenuItem.findMany({ where: { brandId, parentId: group.id }, orderBy: { position: "asc" } })).map((m) => ({ id: m.id, label: m.label, url: m.url })) }];

    const result = await getCollectionCategories(brandId, menu, "toda-la-naturaleza");
    expect(result?.order).toEqual(["Flores", "Mar y aguas", "Cartagena"]);
    expect(result?.byProduct[rosa.id]).toEqual(["Flores"]);
    expect(result?.byProduct[coral.id]).toEqual(["Mar y aguas"]);
    expect(result?.byProduct[ciudad.id]).toEqual(["Cartagena"]);
    expect(await getCollectionCategories(brandId, menu, "flores")).toBeNull();

    // En la colección de primer nivel: grupos y, dentro de cada uno, subcategorías.
    const top = [
      { id: "n", label: "Naturaleza", url: "#", children: [{ id: "n0", label: "Ver toda la naturaleza", url: "/coleccion/toda-la-naturaleza" }, { id: "n1", label: "Flores", url: "/coleccion/flores" }, { id: "n2", label: "Mar y aguas", url: "/coleccion/mar-y-aguas" }] },
      { id: "d", label: "Destinos", url: "#", children: [{ id: "d1", label: "Cartagena", url: "/destinos/cartagena" }, { id: "d2", label: "Medellín", url: "/destinos/medellin" }] },
      { id: "t", label: "Todas las postales", url: "/coleccion/todas-las-postales" },
    ];
    const topResult = await getCollectionCategories(brandId, top, "todas-las-postales");
    expect(topResult?.order).toEqual(["Naturaleza", "Destinos"]);
    expect(topResult?.subOrder).toEqual(["Flores", "Mar y aguas", "Cartagena", "Medellín"]);
    expect(topResult?.subParent).toEqual({ Flores: "Naturaleza", "Mar y aguas": "Naturaleza", Cartagena: "Destinos", Medellín: "Destinos" });
    expect(topResult?.byProduct[rosa.id]).toEqual(["Naturaleza"]);
    expect(topResult?.subByProduct[rosa.id]).toEqual(["Flores"]);
    // Ya está en «Toda la naturaleza»: el lugar no la mete también en Destinos.
    expect(topResult?.byProduct[ciudad.id]).toEqual(["Naturaleza"]);
    expect(topResult?.subByProduct[ciudad.id]).toBeUndefined();
    // Una postal sin ninguna categoría y con lugar sí cae en Destinos → Cartagena.
    const huerfana = await p("Huérfana", "huerfana", []);
    await prisma.productDestination.create({ data: { brandId, productId: huerfana.id, slug: "cartagena", name: "Cartagena", kind: "ciudad" } });
    const again = await getCollectionCategories(brandId, top, "todas-las-postales");
    expect(again?.byProduct[huerfana.id]).toEqual(["Destinos"]);
    expect(again?.subByProduct[huerfana.id]).toEqual(["Cartagena"]);
  });
});

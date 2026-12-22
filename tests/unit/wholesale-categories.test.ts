import { describe, expect, it } from "vitest";
import { withSurtidoCategories } from "@/lib/wholesale-categories";
import type { CollectionCategories } from "@/server/services/collection-categories-service";

describe("categorías de las colecciones enteras", () => {
  const base: CollectionCategories = {
    order: ["Naturaleza", "Religiosas"],
    byProduct: { p1: ["Naturaleza"], p2: ["Naturaleza"], p3: ["Religiosas"] },
    subOrder: ["Aves y animales", "Flores", "Vírgenes"],
    subParent: { "Aves y animales": "Naturaleza", Flores: "Naturaleza", Vírgenes: "Religiosas" },
    subByProduct: { p1: ["Aves y animales"], p2: ["Aves y animales"], p3: ["Vírgenes"] },
  };
  const postales = [
    { id: "p1", attributes: { Colección: "Aves de la Sierra Nevada" } },
    { id: "p2", attributes: { Colección: "Aves de la Sierra Nevada" } },
    { id: "p3", attributes: { Colección: "Vírgenes de Colombia" } },
  ];
  it("un surtido toma las categorías de las postales de su misma colección", () => {
    const out = withSurtidoCategories(base, postales, [
      { id: "s1", attributes: { Colección: "Aves de la Sierra Nevada", Estilo: "Óleo" } },
      { id: "s2", attributes: { Colección: "Vírgenes de Colombia" } },
      { id: "s3", attributes: {} },
    ]);
    expect(out?.byProduct.s1).toEqual(["Naturaleza"]);
    expect(out?.subByProduct.s1).toEqual(["Aves y animales"]);
    expect(out?.byProduct.s2).toEqual(["Religiosas"]);
    expect(out?.byProduct.s3).toBeUndefined();
    // Lo demás no cambia.
    expect(out?.byProduct.p1).toEqual(["Naturaleza"]);
    expect(out?.order).toEqual(base.order);
  });
  it("suma las categorías propias del surtido y sin categorías devuelve null", () => {
    const out = withSurtidoCategories({ ...base, byProduct: { ...base.byProduct, s1: ["Destinos"] } }, postales, [{ id: "s1", attributes: { Colección: "Aves de la Sierra Nevada" } }]);
    expect(out?.byProduct.s1).toEqual(["Destinos", "Naturaleza"]);
    expect(withSurtidoCategories(null, postales, [])).toBeNull();
  });
});

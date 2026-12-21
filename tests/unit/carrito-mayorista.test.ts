import { describe, expect, it } from "vitest";
import { surtidoUnits, withWholesaleInfo } from "@/lib/storefront-cart";

const base = { productId: "p", variantId: null, variantLabel: null, slug: "s", name: "Postal", price: 6000, imageUrl: null, stock: 100, type: "PHYSICAL" as const };

describe("carrito mayorista", () => {
  it("un surtido se reconoce por su opción y trae sus postales", () => {
    expect(surtidoUnits("Tamaño: Surtido de 36 (6 de cada diseño)")).toBe(36);
    expect(surtidoUnits("Tamaño: Surtido de 144 (24 de cada diseño)")).toBe(144);
    expect(surtidoUnits("Color: Rojo")).toBeNull();
    expect(withWholesaleInfo({ ...base, variantId: "v", variantLabel: "Tamaño: Surtido de 72 (12 de cada diseño)" })).toMatchObject({ wholesale: true, units: 72 });
  });

  it("una postal suelta es mayorista solo cuando se agrega desde «Arma tu surtido»; el público no cambia", () => {
    expect(withWholesaleInfo(base)).toEqual(base);
    expect(withWholesaleInfo({ ...base, wholesale: true })).toMatchObject({ wholesale: true, units: 1 });
  });
});

import { cardShapeOf, toCardProduct } from "@/components/storefront/product-card";

describe("forma de la tarjeta de La Palmera Viajera", () => {
  it("la postal es alargada 2:3; las series y los surtidos conservan la tarjeta de siempre; lo demás no cambia", () => {
    expect(cardShapeOf({ Estilo: "Óleo", "Colección": "Vírgenes de Colombia", Tema: "Religiosas" }, "Postal Virgen del Carmen · Óleo")).toBe("postal");
    expect(cardShapeOf({ Tipo: "Serie", Estilo: "Óleo", "Colección": "X" }, "Serie de 6 postales · X · Óleo")).toBeUndefined();
    expect(cardShapeOf({ Tipo: "Mayoristas", Estilo: "Óleo", "Colección": "X" }, "X · Óleo")).toBeUndefined();
    expect(cardShapeOf({ Color: "Rojo" }, "Esmalte rojo")).toBeUndefined();
    expect(cardShapeOf(undefined, "Postal suelta")).toBeUndefined();
    const card = toCardProduct({ id: "1", name: "Postal El Morro · Óleo", slug: "x", imageUrl: null, price: 6000, compareAtPrice: null, stock: 1, type: "PHYSICAL", attributes: { Estilo: "Óleo", "Colección": "Santa Marta" } });
    expect(card.shape).toBe("postal");
  });
});

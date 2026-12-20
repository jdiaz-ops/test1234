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

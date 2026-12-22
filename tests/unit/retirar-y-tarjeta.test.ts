import { describe, expect, it } from "vitest";
import { isRetiredProduct } from "@/server/services/store-presets/lapalmeraviajera-retirar";
import { splitStyleFromName } from "@/components/storefront/product-card";

describe("retirado del catálogo", () => {
  it("reconoce Navidad, el estilo Grabado antiguo y lo ya marcado", () => {
    expect(isRetiredProduct("lpv-FNV-A1", {})).toBe(true);
    expect(isRetiredProduct("lpv-FNV-A-KIT", { Tipo: "Serie" })).toBe(true);
    expect(isRetiredProduct("lpv-CTG-D1", { Estilo: "Grabado antiguo" })).toBe(true);
    expect(isRetiredProduct("lpv-VIR-A1", { Estilo: "Óleo", "Colección": "Vírgenes de Colombia" })).toBe(false);
    expect(isRetiredProduct("lpv-VIR-A2", { Retirado: "1" })).toBe(true);
    expect(isRetiredProduct(null, null)).toBe(false);
  });
});

describe("estilo en su propia línea", () => {
  it("separa el estilo del título y quita «de Colombia» en las series", () => {
    expect(splitStyleFromName("Postal Portón de La Candelaria · Papel recortado", { Estilo: "Papel recortado" })).toEqual({ title: "Postal Portón de La Candelaria", style: "Papel recortado" });
    expect(splitStyleFromName("Serie de 6 postales · Palmas de Colombia · Óleo", { Estilo: "Óleo" })).toEqual({ title: "Serie de 6 postales · Palmas", style: "Óleo" });
    expect(splitStyleFromName("Camiseta", {})).toEqual({ title: "Camiseta", style: null });
  });
});

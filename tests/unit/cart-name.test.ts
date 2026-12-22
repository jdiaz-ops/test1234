import { describe, expect, it } from "vitest";
import { splitCartName } from "@/lib/cart-name";

describe("nombre del carrito con el estilo aparte", () => {
  it("separa el estilo de postales, series y surtidos", () => {
    expect(splitCartName("Postal Virgen de Chiquinquirá · Óleo")).toEqual({ title: "Postal Virgen de Chiquinquirá", style: "Óleo" });
    expect(splitCartName("Serie de 6 postales · Palmas de Colombia · Serigrafía")).toEqual({ title: "Serie de 6 postales · Palmas", style: "Serigrafía" });
    expect(splitCartName("Santa Marta Clásica · Óleo", true)).toEqual({ title: "Santa Marta Clásica", style: "Óleo" });
  });
  it("no toca los demás productos", () => {
    expect(splitCartName("Gel Polish · Rosa")).toEqual({ title: "Gel Polish · Rosa", style: null });
    expect(splitCartName("Postal sin estilo")).toEqual({ title: "Postal sin estilo", style: null });
  });
});

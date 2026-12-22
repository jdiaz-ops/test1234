import { describe, expect, it } from "vitest";
import { SURTIDO_TARJETAS, surtidoTarjeta } from "@/lib/palmera-colecciones";

describe("tarjetas de las colecciones enteras", () => {
  it("cada colección tiene nombre corto y una frase que no habla de precio", () => {
    for (const [coleccion, t] of Object.entries(SURTIDO_TARJETAS)) {
      expect(t.nombre.length, coleccion).toBeGreaterThan(2);
      expect(t.frase.length, coleccion).toBeGreaterThan(8);
      expect(t.frase, coleccion).not.toMatch(/\\$|\\d/);
    }
    expect(Object.keys(SURTIDO_TARJETAS)).toHaveLength(34);
  });
  it("usa lo que pidió Juan y tiene un respaldo para una colección nueva", () => {
    expect(surtidoTarjeta("Flores de exportación y silleta").frase).toBe("Para llevar un campo de flores a casa");
    expect(surtidoTarjeta("Vírgenes de Colombia")).toEqual({ nombre: "Vírgenes", frase: "Para una mesa de noche con fe" });
    expect(surtidoTarjeta("Una colección nueva")).toEqual({ nombre: "Una colección nueva", frase: null });
    expect(surtidoTarjeta(undefined)).toEqual({ nombre: "", frase: null });
  });
});

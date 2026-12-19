import { describe, expect, it } from "vitest";
import { baseLabelOf, packQuote, shortOptionValue } from "@/lib/pack-pricing";

const options = [
  { value: "Starter · 36 postales (6 unidades de cada una de las 6 referencias)", price: 90000 },
  { value: "Tienda · 72 postales (12 unidades de cada una de las 6 referencias)", price: 165600 },
  { value: "Mayorista · 144 postales (24 unidades de cada una de las 6 referencias)", price: 302400 },
];

describe("precio por postal de los packs", () => {
  it("el Starter es la base y los más grandes muestran cuánto se ahorra", () => {
    expect(packQuote(options[0], options)).toMatchObject({ units: 36, unit: 2500, discountPercent: 0, fullPrice: 90000 });
    expect(packQuote(options[1], options)).toMatchObject({ unit: 2300, discountPercent: 8, fullPrice: 180000, baseLabel: "Starter" });
    expect(packQuote(options[2], options)).toMatchObject({ unit: 2100, discountPercent: 16, fullPrice: 360000 });
  });
  it("una opción sin cantidad de postales no tiene cotización", () => {
    expect(packQuote({ value: "Grande", price: 1000 }, options)).toBeNull();
  });
  it("con el formato por número: «Surtido de 36 (6 de cada diseño)»", () => {
    const nuevas = [
      { value: "Surtido de 36 (6 de cada diseño)", price: 90000 },
      { value: "Surtido de 72 (12 de cada diseño)", price: 165600 },
      { value: "Surtido de 144 (24 de cada diseño)", price: 302400 },
    ];
    expect(packQuote(nuevas[1], nuevas)).toMatchObject({ units: 72, unit: 2300, discountPercent: 8, baseLabel: "surtido de 36" });
    expect(baseLabelOf("Starter · 36 postales (…)")).toBe("Starter");
    expect(nuevas.map((o) => shortOptionValue(o.value))).toEqual(["36", "72", "144"]);
    expect(shortOptionValue("Starter · 36 postales")).toBe("Starter");
  });
});

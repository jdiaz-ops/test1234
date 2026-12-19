import { describe, expect, it } from "vitest";
import { splitBrandName } from "@/lib/brand-wordmark";

describe("nombre de la marca en el encabezado", () => {
  it("la última palabra va abajo y el resto arriba", () => {
    expect(splitBrandName("La Palmera Viajera")).toEqual({ top: "La Palmera", bottom: "Viajera" });
    expect(splitBrandName("Marcolini")).toEqual({ top: "Marcolini", bottom: "" });
    expect(splitBrandName("  H la   Cosedora ")).toEqual({ top: "H la", bottom: "Cosedora" });
  });
});

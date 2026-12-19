import { describe, expect, it } from "vitest";
import { serieYSurtido, slugSerieYSurtido } from "@/lib/palmera-vocabulario";

describe("vocabulario de la palmera", () => {
  it("kit pasa a serie y pack a surtido, con género y mayúsculas", () => {
    expect(serieYSurtido("Kit de 6 postales · Santa Marta Clásica · Óleo")).toBe("Serie de 6 postales · Santa Marta Clásica · Óleo");
    expect(serieYSurtido("Kits de 6")).toBe("Series de 6");
    expect(serieYSurtido("La colección X completa, en un solo kit.")).toBe("La colección X completa, en una sola serie.");
    expect(serieYSurtido("Pack mayorista de postales · X")).toBe("Surtido mayorista de postales · X");
    expect(serieYSurtido("Cada pack trae los 6 diseños. Puedes combinar packs.")).toBe("Cada surtido trae los 6 diseños. Puedes combinar surtidos.");
    expect(serieYSurtido("Qué incluye cada pack")).toBe("Qué incluye cada surtido");
    expect(serieYSurtido("Packs al por mayor")).toBe("Surtidos al por mayor");
  });
  it("no toca URLs, SKUs ni palabras que solo contienen kit o pack", () => {
    expect(serieYSurtido('<a href="/coleccion/kits-de-6">ver</a>')).toBe('<a href="/coleccion/kits-de-6">ver</a>');
    expect(serieYSurtido("SMC-A-KIT y SMC-A-PACK")).toBe("SMC-A-KIT y SMC-A-PACK");
    expect(serieYSurtido("Backpack, packaging y kitsch")).toBe("Backpack, packaging y kitsch");
  });
  it("los slugs cambian solo palabras completas", () => {
    expect(slugSerieYSurtido("kit-de-6-postales-santa-marta-clasica-oleo")).toBe("serie-de-6-postales-santa-marta-clasica-oleo");
    expect(slugSerieYSurtido("pack-mayorista-de-postales-vir-oleo")).toBe("surtido-mayorista-de-postales-vir-oleo");
    expect(slugSerieYSurtido("kits-de-6")).toBe("series-de-6");
    expect(slugSerieYSurtido("backpack-kitchen")).toBe("backpack-kitchen");
  });
});

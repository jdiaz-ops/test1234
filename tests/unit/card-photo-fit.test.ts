import { describe, expect, it } from "vitest";
import { fitForAspect } from "@/lib/card-photo-fit";

describe("ajuste de la foto en la tarjeta (auto)", () => {
  it("las postales 2:3 se ven completas y las fotos cuadradas o 4:5 se recortan parejo", () => {
    expect(fitForAspect(1024, 1536)).toBe("contain");
    expect(fitForAspect(1080, 1350)).toBe("cover");
    expect(fitForAspect(1000, 1000)).toBe("cover");
    expect(fitForAspect(1600, 900)).toBe("cover");
    expect(fitForAspect(0, 0)).toBe("cover");
  });
});

import { describe, expect, it } from "vitest";
import { clamp, clampPan, distance, midpoint, zoomAround } from "@/lib/zoom-math";

describe("zoom de fotos", () => {
  it("no deja mover una foto que cabe entera, y limita las acercadas", () => {
    expect(clampPan(1, 50, 50, { w: 300, h: 400 }, { w: 400, h: 600 })).toEqual({ tx: 0, ty: 0 });
    // A 2.5x la foto mide 750×1000 en un cuadro de 400×600: sobran 175 y 200 por lado.
    expect(clampPan(2.5, 999, -999, { w: 300, h: 400 }, { w: 400, h: 600 })).toEqual({ tx: 175, ty: -200 });
    expect(clampPan(2.5, 100, -50, { w: 300, h: 400 }, { w: 400, h: 600 })).toEqual({ tx: 100, ty: -50 });
  });

  it("al acercar, el punto tocado se queda bajo el dedo", () => {
    const p = { x: 80, y: -40 };
    const from = { scale: 1, tx: 0, ty: 0 };
    const z = zoomAround(p, from, 2.5);
    expect(z.scale).toBe(2.5);
    // El punto de la foto bajo el dedo antes y después es el mismo.
    expect((p.x - z.tx) / z.scale).toBeCloseTo((p.x - from.tx) / from.scale);
    expect((p.y - z.ty) / z.scale).toBeCloseTo((p.y - from.ty) / from.scale);
    expect(zoomAround(p, from, 99).scale).toBe(5);
    expect(zoomAround(p, from, 0.2).scale).toBe(1);
  });

  it("distancia y punto medio entre dos dedos", () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(midpoint({ x: 0, y: 10 }, { x: 10, y: 30 })).toEqual({ x: 5, y: 20 });
    expect(clamp(7, 1, 5)).toBe(5);
  });
});

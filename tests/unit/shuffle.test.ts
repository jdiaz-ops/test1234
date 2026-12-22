import { describe, expect, it } from "vitest";
import { shuffled } from "@/lib/shuffle";

describe("shuffled", () => {
  it("devuelve los mismos elementos sin tocar la lista original", () => {
    const list = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const out = shuffled(list);
    expect(out).toHaveLength(10);
    expect([...out].sort((a, b) => a - b)).toEqual(list);
    expect(list).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
  it("cambia el orden en algunas de varias pruebas", () => {
    const list = Array.from({ length: 20 }, (_, i) => i);
    const orders = new Set(Array.from({ length: 5 }, () => shuffled(list).join(",")));
    expect(orders.size).toBeGreaterThan(1);
  });
});

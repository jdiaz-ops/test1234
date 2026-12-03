import { describe, expect, it } from "vitest";
import { colombiaDateTime, countdownParts, fromColombiaDateTime } from "@/lib/collection-countdown";

describe("cuenta regresiva de una colección", () => {
  it("la fecha y hora que escribe la marca es hora de Colombia", () => {
    expect(fromColombiaDateTime("2026-12-24T23:59")?.toISOString()).toBe("2026-12-25T04:59:00.000Z");
    expect(fromColombiaDateTime("2026-12-31T00:00")?.toISOString()).toBe("2026-12-31T05:00:00.000Z");
  });

  it("sin fecha, o con una que no es fecha y hora, no hay cuenta regresiva", () => {
    expect(fromColombiaDateTime("")).toBeNull();
    expect(fromColombiaDateTime(null)).toBeNull();
    expect(fromColombiaDateTime("2026-12-24")).toBeNull();
    expect(fromColombiaDateTime("mañana")).toBeNull();
  });

  it("al editar, la fecha guardada vuelve a la hora de Colombia", () => {
    expect(colombiaDateTime("2026-12-25T04:59:00.000Z")).toBe("2026-12-24T23:59");
    expect(colombiaDateTime(new Date("2026-12-31T05:00:00.000Z"))).toBe("2026-12-31T00:00");
    expect(colombiaDateTime(null)).toBe("");
  });

  it("parte lo que falta en días, horas, minutos y segundos", () => {
    const ms = ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000 + 999;
    expect(countdownParts(ms)).toEqual({ days: 2, hours: 3, minutes: 4, seconds: 5 });
    expect(countdownParts(-5000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});

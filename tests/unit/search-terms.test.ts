import { describe, expect, it } from "vitest";
import { normalizeSearch, searchWords } from "@/lib/search-terms";

describe("search-terms", () => {
  it("quita tildes, mayúsculas y signos", () => {
    expect(normalizeSearch("  ¡Vírgenes del CARMEN! ")).toBe("virgenes del carmen");
  });
  it("saca palabras sin plural simple y sin repetir", () => {
    expect(searchWords("Vírgenes virgen del Carmen")).toEqual(["virgen", "del", "carmen"]);
    expect(searchWords("a flores")).toEqual(["flor"]);
  });
});

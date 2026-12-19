import { describe, expect, it } from "vitest";
import { CUSTOM_BLOCK_LAYOUTS, CUSTOM_BLOCK_LAYOUT_LABEL } from "@/lib/storefront-sections";

describe("bloque de frase de marca", () => {
  it("existe como layout con su nombre", () => {
    expect(CUSTOM_BLOCK_LAYOUTS).toContain("values");
    expect(CUSTOM_BLOCK_LAYOUT_LABEL.values).toMatch(/Frase de marca/);
  });
});

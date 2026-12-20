import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DESTINOS, DESTINOS_CON_PAGINA, SIN_DESTINO, destinosDeDiseno } from "@/lib/palmera-destinos";
import { construirPostales } from "@/lib/palmera-postales";
import data from "../../data/destinos.json";

describe("destinos de las postales", () => {
  it("el archivo data/postales.json está al día con el catálogo y el mapa de destinos", () => {
    const guardado = JSON.parse(readFileSync("data/postales.json", "utf8"));
    expect(guardado).toEqual(JSON.parse(JSON.stringify(construirPostales())));
    expect(guardado).toHaveLength(708);
    expect(new Set(guardado.map((p: { codigo: string }) => p.codigo)).size).toBe(708); // una entrada por postal
  });

  it("la lista vigente: Cartagena, Santa Marta junto a SMC, Mompox, Tunja, Boyacá, Bogotá y Cundinamarca", () => {
    expect(["SAC-1", "SAC-6", "VIS-4"].map((c) => destinosDeDiseno(c.split("-")[0], Number(c.split("-")[1])))).toEqual([["cartagena"], ["cartagena"], ["cartagena"]]);
    expect(destinosDeDiseno("SMC", 3)).toEqual(["santa-marta"]);
    expect(destinosDeDiseno("SAT", 6)).toEqual(["santa-marta"]);
    expect(destinosDeDiseno("SAM", 2)).toEqual(["mompox"]);
    expect(destinosDeDiseno("SAM", 4)).toEqual(["tunja", "boyaca"]);
    expect(destinosDeDiseno("VIS", 3)).toEqual(["tunja", "boyaca"]);
    expect(destinosDeDiseno("SAM", 6)).toEqual(["boyaca"]);
    expect(destinosDeDiseno("FPP", 3)).toEqual([]); // Fiestas y peregrinaciones se retiró
    expect(destinosDeDiseno("SAT", 1)).toEqual(["zipaquira", "cundinamarca"]);
    expect(destinosDeDiseno("VIS", 6)).toEqual(["cundinamarca"]);
  });

  it("las colecciones eliminadas no tienen etiquetas; Navidad y Objetos de devoción llevan «Colombia» sin página", () => {
    const codes = Object.keys(data.porDiseno);
    expect(codes.some((c) => /^(SAB|CRI|FSS)-/.test(c))).toBe(false);
    for (const sin of SIN_DESTINO) expect(codes).not.toContain(sin);
    expect([...SIN_DESTINO]).toEqual([]);
    expect(codes.some((c) => c.startsWith("FPP-"))).toBe(false);
    for (const slugs of Object.values(data.porDiseno)) for (const s of slugs) expect(DESTINOS[s]).toBeDefined();
    expect(destinosDeDiseno("FNV", 3)).toEqual(["colombia"]);
    expect(destinosDeDiseno("FOB", 6)).toEqual(["colombia"]);
    expect(DESTINOS_CON_PAGINA.has("colombia")).toBe(false);
  });

  it("solo tienen página los destinos con 2 postales o más; Popayán y Buga quedan en el filtro", () => {
    for (const slug of ["cartagena", "santa-marta", "mompox", "tunja", "boyaca", "bogota", "cundinamarca", "santander"]) expect(DESTINOS_CON_PAGINA.has(slug)).toBe(true);
    for (const slug of ["popayan", "buga", "atlantico", "tolima", "zipaquira"]) expect(DESTINOS_CON_PAGINA.has(slug)).toBe(false);
  });

  it("naturaleza: destino por región cuando el diseño lo trae y «Colombia» cuando no; páginas solo con 2 postales o más", () => {
    expect(destinosDeDiseno("FLO", 5)).toEqual(["san-andres"]);
    expect(destinosDeDiseno("PAL", 3)).toEqual(["llanos-orientales"]);
    expect(destinosDeDiseno("ARB", 6)).toEqual(["boyaca"]);
    expect(destinosDeDiseno("AVK", 1)).toEqual(["santa-marta"]);
    expect(destinosDeDiseno("FRU", 4)).toEqual(["colombia"]);
    expect(destinosDeDiseno("MAP", 1)).toEqual(["colombia"]);
    for (const slug of ["caribe", "pacifico", "eje-cafetero", "valle-del-cauca"]) expect(DESTINOS_CON_PAGINA.has(slug)).toBe(true);
    for (const slug of ["san-andres", "la-guajira", "llanos-orientales", "medellin", "andes", "magdalena", "colombia"]) expect(DESTINOS_CON_PAGINA.has(slug)).toBe(false);
  });
});

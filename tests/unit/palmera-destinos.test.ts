import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DESTINOS, DESTINOS_CON_PAGINA, SIN_DESTINO, destinosDeDiseno } from "@/lib/palmera-destinos";
import { construirPostales } from "@/lib/palmera-postales";
import data from "../../data/destinos.json";

describe("destinos de las postales", () => {
  it("el archivo data/postales.json está al día con el catálogo y el mapa de destinos", () => {
    const guardado = JSON.parse(readFileSync("data/postales.json", "utf8"));
    expect(guardado).toEqual(JSON.parse(JSON.stringify(construirPostales())));
    expect(guardado).toHaveLength(198);
    expect(new Set(guardado.map((p: { codigo: string }) => p.codigo)).size).toBe(198); // una entrada por postal
  });

  it("la lista vigente: Cartagena, Santa Marta junto a SMC, Mompox, Tunja, Boyacá, Bogotá y Cundinamarca", () => {
    expect(["SAC-1", "SAC-6", "VIS-4", "FPP-4"].map((c) => destinosDeDiseno(c.split("-")[0], Number(c.split("-")[1])))).toEqual([["cartagena"], ["cartagena"], ["cartagena"], ["cartagena"]]);
    expect(destinosDeDiseno("SMC", 3)).toEqual(["santa-marta"]);
    expect(destinosDeDiseno("SAT", 6)).toEqual(["santa-marta"]);
    expect(destinosDeDiseno("SAM", 2)).toEqual(["mompox"]);
    expect(destinosDeDiseno("SAM", 4)).toEqual(["tunja", "boyaca"]);
    expect(destinosDeDiseno("VIS", 3)).toEqual(["tunja", "boyaca"]);
    expect(destinosDeDiseno("SAM", 6)).toEqual(["boyaca"]);
    expect(destinosDeDiseno("FPP", 3)).toEqual(["bogota"]);
    expect(destinosDeDiseno("SAT", 1)).toEqual(["zipaquira", "cundinamarca"]);
    expect(destinosDeDiseno("VIS", 6)).toEqual(["cundinamarca"]);
  });

  it("las colecciones eliminadas y lo que quedó sin destino no tienen etiquetas", () => {
    const codes = Object.keys(data.porDiseno);
    expect(codes.some((c) => /^(SAB|CRI|FSS)-/.test(c))).toBe(false);
    for (const sin of SIN_DESTINO) expect(codes).not.toContain(sin);
    expect([...SIN_DESTINO].sort()).toEqual(["FNV-2", "FNV-4", "FOB-1", "FOB-2", "FOB-3", "FOB-4", "FOB-5", "FOB-6"]);
    for (const slugs of Object.values(data.porDiseno)) for (const s of slugs) expect(DESTINOS[s]).toBeDefined();
  });

  it("solo tienen página los destinos con 2 postales o más; Popayán y Buga quedan en el filtro", () => {
    for (const slug of ["cartagena", "santa-marta", "mompox", "tunja", "boyaca", "bogota", "cundinamarca", "santander"]) expect(DESTINOS_CON_PAGINA.has(slug)).toBe(true);
    for (const slug of ["popayan", "buga", "atlantico", "tolima", "zipaquira"]) expect(DESTINOS_CON_PAGINA.has(slug)).toBe(false);
  });
});

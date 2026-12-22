import { describe, expect, it } from "vitest";
import { collectionTrail, type TrailNode } from "@/lib/collection-trail";

const n = (id: string, label: string, url: string, children?: TrailNode[]): TrailNode => ({ id, label, url, children });
const menu: TrailNode[] = [
  n("1", "Todas las postales", "/coleccion/todas-las-postales"),
  n("2", "Destinos", "#", [n("2a", "Ver todos los destinos", "/destinos"), n("2b", "Cartagena", "/destinos/cartagena")]),
  n("3", "Naturaleza", "#", [n("3a", "Ver toda la naturaleza", "/coleccion/toda-la-naturaleza"), n("3b", "Aves", "/coleccion/aves-de-colombia"), n("3c", "Flores", "/coleccion/flores-de-colombia")]),
  n("4", "Religiosas", "#", [n("4a", "Ver todo lo religioso", "/coleccion/todo-lo-religioso"), n("4b", "Navidad", "/coleccion/navidad")]),
  n("5", "Series de 6 postales", "/coleccion/series-de-6"),
];

describe("el camino dentro de las colecciones", () => {
  it("en una colección de un grupo salen las hermanas, con «Ver todo» primero", () => {
    const t = collectionTrail(menu, "aves-de-colombia")!;
    expect(t.heading).toBe("Más de naturaleza");
    expect(t.chips.map((c) => c.label)).toEqual(["Ver toda la naturaleza", "Flores"]);
  });

  it("en «Todo lo religioso» salen las demás del grupo, sin ella misma", () => {
    const t = collectionTrail(menu, "todo-lo-religioso")!;
    expect(t.chips.map((c) => c.label)).toEqual(["Navidad"]);
  });

  it("en una colección de primer nivel salen los grupos, cada uno hacia su «Ver todo»", () => {
    const t = collectionTrail(menu, "todas-las-postales")!;
    expect(t.heading).toBe("Explora por");
    expect(t.chips).toEqual([
      { label: "Destinos", url: "/destinos" },
      { label: "Naturaleza", url: "/coleccion/toda-la-naturaleza" },
      { label: "Religiosas", url: "/coleccion/todo-lo-religioso" },
    ]);
  });

  it("una colección que no está en el menú no lleva fichas", () => {
    expect(collectionTrail(menu, "otra-cosa")).toBeNull();
  });
});

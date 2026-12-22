import { describe, expect, it } from "vitest";
import { toWholesaleUrl, wholesaleMenu, wholesaleMobileNavUrl } from "@/lib/wholesale-menu";
import { searchWholesale, paquetesDe, type WholesaleCatalog } from "@/server/services/wholesale-catalog-service";

describe("menú de mayoristas", () => {
  it("lleva cada enlace a la tienda de mayoristas y quita lo que no aplica", () => {
    expect(toWholesaleUrl("/coleccion/aves-de-colombia")).toBe("/mayoristas/coleccion/aves-de-colombia");
    expect(toWholesaleUrl("/destinos/cartagena")).toBe("/mayoristas/destinos/cartagena");
    expect(toWholesaleUrl("/coleccion")).toBe("/mayoristas/coleccion/todas");
    expect(toWholesaleUrl("/coleccion/series-de-6")).toBeNull();
    expect(toWholesaleUrl("/coleccion/mayoristas")).toBeNull();
    expect(toWholesaleUrl("/pagina/privacidad")).toBeNull();
  });

  it("un grupo sin hijos válidos desaparece y se suma «Colecciones enteras»", () => {
    const menu = wholesaleMenu([
      { id: "1", label: "Naturaleza", url: "#", children: [{ id: "2", label: "Aves", url: "/coleccion/aves" }, { id: "3", label: "Series", url: "/coleccion/series-de-6" }] },
      { id: "4", label: "Solo series", url: "#", children: [{ id: "5", label: "Series", url: "/coleccion/series-de-6" }] },
    ]);
    expect(menu.map((m) => m.label)).toEqual(["Naturaleza", "Colecciones enteras"]);
    expect(menu[0].children?.map((c) => c.url)).toEqual(["/mayoristas/coleccion/aves"]);
  });
});

describe("barra de abajo del celular en mayoristas", () => {
  it("lleva Inicio y Explorar a mayoristas y deja el carrito", () => {
    expect(wholesaleMobileNavUrl("/")).toBe("/mayoristas");
    expect(wholesaleMobileNavUrl("/coleccion")).toBe("/mayoristas/coleccion/todas");
    expect(wholesaleMobileNavUrl("/coleccion/todas-las-postales")).toBe("/mayoristas/coleccion/todas");
    expect(wholesaleMobileNavUrl("/coleccion/flores")).toBe("/mayoristas/coleccion/flores");
    expect(wholesaleMobileNavUrl("/carrito")).toBe("/carrito");
  });
});

describe("búsqueda de mayoristas", () => {
  const catalog = {
    paquetes: [
      { id: "p1", slug: "tucan", name: "Tucán · Óleo", imageUrl: null, images: [], stock: 60, attributes: { Estilo: "Óleo" } },
      { id: "p2", slug: "catedral", name: "Catedral · Vitral", imageUrl: null, images: [], stock: 60, attributes: { Estilo: "Vitral" } },
    ],
    surtidos: [],
  } as unknown as WholesaleCatalog;
  it("encuentra sin tildes ni plurales y filtra por colección", () => {
    expect(searchWholesale(catalog, "tucanes").paquetes.map((p) => p.id)).toEqual(["p1"]);
    expect(searchWholesale(catalog, "tucan").paquetes.map((p) => p.id)).toEqual(["p1"]);
    expect(searchWholesale(catalog, "vitral").paquetes.map((p) => p.id)).toEqual(["p2"]);
    expect(paquetesDe(catalog.paquetes, ["p2"]).map((p) => p.id)).toEqual(["p2"]);
  });
});

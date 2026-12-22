import { describe, expect, it } from "vitest";
import { collectionCategoryOptions, type TrailNode } from "@/lib/collection-trail";
import { buildFacets, EMPTY_FILTERS, liveCounts, productFacetValues, pruneSubcategories, visibleFacets, type FilterableProduct } from "@/lib/collection-filters";

const menu: TrailNode[] = [
  {
    id: "g1", label: "Naturaleza", url: "#", children: [
      { id: "h1", label: "Ver toda la naturaleza", url: "/coleccion/toda-la-naturaleza" },
      { id: "c1", label: "Árboles y palmas", url: "/coleccion/arboles" },
      { id: "c2", label: "Aves y animales", url: "/coleccion/todas-las-aves-y-animales" },
      { id: "c3", label: "Flores", url: "/coleccion/flores" },
    ],
  },
  { id: "g2", label: "Religiosas", url: "#", children: [{ id: "h2", label: "Ver todo lo religioso", url: "/coleccion/todo-lo-religioso" }, { id: "r1", label: "Vírgenes", url: "/coleccion/virgenes" }, { id: "r2", label: "Objetos", url: "/coleccion/objetos" }] },
  { id: "g3", label: "Destinos", url: "#", children: [{ id: "d1", label: "Pueblos", url: "/coleccion/pueblos" }, { id: "d2", label: "Cartagena", url: "/destinos/cartagena" }, { id: "d3", label: "Medellín", url: "/destinos/medellin" }, { id: "d4", label: "Ver todos los destinos", url: "/destinos" }] },
  { id: "t", label: "Todas las postales", url: "/coleccion/todas-las-postales" },
];

describe("categorías del filtro, según el menú", () => {
  it("en «Ver toda la naturaleza» son sus hermanas, sin la «Ver toda…»", () => {
    expect(collectionCategoryOptions(menu, "toda-la-naturaleza")).toEqual([
      { label: "Árboles y palmas", slugs: ["arboles"], destinos: [] },
      { label: "Aves y animales", slugs: ["todas-las-aves-y-animales"], destinos: [] },
      { label: "Flores", slugs: ["flores"], destinos: [] },
    ]);
  });
  it("en la colección de primer nivel son los grupos", () => {
    const options = collectionCategoryOptions(menu, "todas-las-postales");
    expect(options?.map((o) => o.label)).toEqual(["Naturaleza", "Religiosas", "Destinos"]);
    expect(options?.[0].slugs).toEqual(["toda-la-naturaleza", "arboles", "todas-las-aves-y-animales", "flores"]);
    // Cada grupo trae sus hijos como subcategorías (sin la «Ver toda…»).
    expect(options?.[0].children?.map((c) => c.label)).toEqual(["Árboles y palmas", "Aves y animales", "Flores"]);
    expect(options?.[1].children?.map((c) => c.label)).toEqual(["Vírgenes", "Objetos"]);
    expect(options?.[2]).toMatchObject({ slugs: ["pueblos"], destinos: ["cartagena", "medellin"] });
    expect(options?.[2].children?.map((c) => [c.label, c.slugs, c.destinos])).toEqual([["Pueblos", ["pueblos"], []], ["Cartagena", [], ["cartagena"]], ["Medellín", [], ["medellin"]]]);
  });
  it("en una colección concreta (Flores) no hay categorías", () => {
    expect(collectionCategoryOptions(menu, "flores")).toBeNull();
  });
});

describe("filtros con números en vivo", () => {
  const products: FilterableProduct[] = [
    { id: "1", name: "A", price: 6000, stock: 5, attributes: { Estilo: "Óleo" }, categories: ["Flores"] },
    { id: "2", name: "B", price: 6000, stock: 5, attributes: { Estilo: "Serigrafía" }, categories: ["Flores"] },
    { id: "3", name: "C", price: 6000, stock: 5, attributes: { Estilo: "Óleo" }, categories: ["Árboles y palmas"] },
  ];
  const { facets } = buildFacets(products, { categoryOrder: ["Árboles y palmas", "Flores"] });
  const owns = products.map((p) => productFacetValues(p));

  it("«Categoría» va primero, en el orden del menú", () => {
    expect(facets[0].key).toBe("categoria");
    expect(facets[0].values.map((v) => v.value)).toEqual(["Árboles y palmas", "Flores"]);
  });
  it("los números de un grupo cuentan con los demás filtros puestos, y no con el propio", () => {
    const state = { ...EMPTY_FILTERS, values: { categoria: ["Flores"] } };
    const counts = liveCounts(products, owns, facets, [], state);
    // Estilo, viendo solo Flores: 1 óleo y 1 serigrafía.
    expect(counts.facets.estilo.get("Óleo")).toBe(1);
    expect(counts.facets.estilo.get("Serigrafía")).toBe(1);
    // Categoría se cuenta sin su propia selección: se puede sumar «Árboles y palmas».
    expect(counts.facets.categoria.get("Árboles y palmas")).toBe(1);
    const oleo = liveCounts(products, owns, facets, [], { ...EMPTY_FILTERS, values: { estilo: ["Serigrafía"] } });
    expect(oleo.facets.categoria.get("Árboles y palmas") ?? 0).toBe(0); // ninguna serigrafía de árboles: se apaga
    expect(oleo.facets.categoria.get("Flores")).toBe(1);
  });

  it("«Tema» no se repite cuando «Categoría» ya trae las mismas opciones", () => {
    const items: FilterableProduct[] = [
      { id: "1", name: "A", price: 6000, stock: 5, attributes: { Tema: "Naturaleza", Estilo: "Óleo" }, categories: ["Naturaleza"] },
      { id: "2", name: "B", price: 6000, stock: 5, attributes: { Tema: "Religiosas", Estilo: "Óleo" }, categories: ["Religiosas"] },
    ];
    const keys = buildFacets(items).facets.map((f) => f.key);
    expect(keys).toContain("categoria");
    expect(keys).not.toContain("tema");
    // Sin categorías, «Tema» se queda.
    expect(buildFacets(items.map((p) => ({ ...p, categories: undefined }))).facets.map((f) => f.key)).toContain("tema");
  });

  it("«Subcategoría» solo se ve con una categoría elegida, y con las opciones de esa categoría", () => {
    const items: FilterableProduct[] = [
      { id: "1", name: "A", price: 6000, stock: 5, categories: ["Naturaleza"], subcategories: ["Flores"] },
      { id: "2", name: "B", price: 6000, stock: 5, categories: ["Naturaleza"], subcategories: ["Mar y aguas"] },
      { id: "3", name: "C", price: 6000, stock: 5, categories: ["Religiosas"], subcategories: ["Vírgenes"] },
      { id: "4", name: "D", price: 6000, stock: 5, categories: ["Religiosas"], subcategories: ["Objetos"] },
    ];
    const parents = { Flores: "Naturaleza", "Mar y aguas": "Naturaleza", Vírgenes: "Religiosas", Objetos: "Religiosas" };
    const { facets } = buildFacets(items, { categoryOrder: ["Naturaleza", "Religiosas"], subcategoryOrder: ["Flores", "Mar y aguas", "Vírgenes", "Objetos"], subcategoryParents: parents });
    expect(facets.map((f) => f.key).slice(0, 2)).toEqual(["categoria", "subcategoria"]);
    // Sin categoría elegida: no hay subcategorías.
    expect(visibleFacets(facets, EMPTY_FILTERS).map((f) => f.key)).not.toContain("subcategoria");
    // Con Naturaleza: solo las suyas.
    const nat = visibleFacets(facets, { ...EMPTY_FILTERS, values: { categoria: ["Naturaleza"] } }).find((f) => f.key === "subcategoria");
    expect(nat?.values.map((v) => v.value)).toEqual(["Flores", "Mar y aguas"]);
    // Al quitar la categoría se quitan sus subcategorías elegidas.
    expect(pruneSubcategories({ categoria: ["Religiosas"], subcategoria: ["Flores", "Vírgenes"] }, facets)).toEqual({ categoria: ["Religiosas"], subcategoria: ["Vírgenes"] });
    expect(pruneSubcategories({ categoria: [], subcategoria: ["Flores"] }, facets)).toEqual({ categoria: [], subcategoria: [] });
  });

  it("una faceta se puede esconder (por ejemplo «Lugar»)", () => {
    const items: FilterableProduct[] = [
      { id: "1", name: "A", price: 6000, stock: 5, attributes: { Destino: "Cartagena", Estilo: "Óleo" } },
      { id: "2", name: "B", price: 6000, stock: 5, attributes: { Destino: "Medellín", Estilo: "Serigrafía" } },
    ];
    expect(buildFacets(items).facets.map((f) => f.key)).toContain("lugar");
    expect(buildFacets(items, { hide: ["lugar"] }).facets.map((f) => f.key)).not.toContain("lugar");
  });
});

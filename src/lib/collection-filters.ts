/// Filtros de la página de colección: las facetas salen solas de los
/// productos que hay (atributos como Tono o Grupo, los ejes de las
/// variantes, el tamaño que diga el nombre, rangos de precio y
/// disponibilidad), se aplican en el navegador y no hay nada que
/// configurar. Acá vive lo puro, sin React: facetas, coincidencia y
/// orden. Ver conversación del 2026-10-18 ("un motor eficiente de
/// filtrar… por tonos, por precio, por ml y demás").
import { COLOR_FAMILY_FACET, compareColorFamilies } from "@/lib/color-families";

export type FilterableVariant = {
  option1Value: string | null;
  option2Value: string | null;
  option3Value: string | null;
  price: number | null;
  stock: number | null;
};

export type FilterableProduct = {
  id: string;
  name: string;
  price: number;
  stock: number | null;
  hasVariants?: boolean;
  optionNames?: string[];
  variants?: FilterableVariant[];
  attributes?: Record<string, string>;
  /// Categorías del menú a las que pertenece (Naturaleza → «Flores», «Mar y aguas»…): el primer filtro de una
  /// colección que junta varias. Ver collection-categories-service.ts.
  categories?: string[];
  /// Subcategorías (los hijos de cada categoría en el menú: Naturaleza → Flores, Mar y aguas…).
  subcategories?: string[];
};

export const CATEGORY_LABEL = "Categoría";
export const SUBCATEGORY_LABEL = "Subcategoría";

export type FacetValue = { value: string; count: number };
export type Facet = {
  key: string;
  label: string;
  values: FacetValue[];
  /// Solo en «Subcategoría»: de qué categoría es cada opción (la opción se ve cuando su categoría está elegida).
  parents?: Record<string, string>;
};
/// min excluido, max incluido (un producto de $30.000 es «Hasta $30.000»); max null = sin tope.
export type PriceBucket = { key: string; label: string; min: number; max: number | null; count: number };

export type SortKey = "recommended" | "price-asc" | "price-desc" | "name";

export type FilterState = {
  text: string;
  /// Valores elegidos por faceta (clave normalizada → valores).
  values: Record<string, string[]>;
  /// Claves de los rangos de precio elegidos.
  price: string[];
  onlyAvailable: boolean;
  sort: SortKey;
};

export const EMPTY_FILTERS: FilterState = { text: "", values: {}, price: [], onlyAvailable: false, sort: "recommended" };

export const SIZE_LABEL = "Tamaño";

/// Clave de una faceta: sin acentos ni mayúsculas, para que "Color" y
/// "color" sean la misma.
export function facetKey(label: string) {
  return label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();
}

function fold(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/// Nombres de eje que Shopify pone por defecto cuando no hay uno real.
const GENERIC_AXES = new Set(["title", "titulo", "default title", "opcion", "option"]);

/// "Gel Polish 15 ml", "Crema 250g", "Kit x 12 unidades" → "15 ml",
/// "250 g", "12 unidades". Null si el nombre no dice tamaño.
export function detectSize(name: string): string | null {
  const m = /(\d+(?:[.,]\d+)?)\s?(ml|mL|ML|cc|l|L|g|gr|gramos|kg|oz|onzas?|und|unds|unidades|pzas?|piezas|pares?)\b/.exec(name);
  if (!m) return null;
  const amount = m[1].replace(",", ".");
  const unit = m[2].toLowerCase();
  const normalized =
    unit === "ml" || unit === "cc" ? "ml" : unit === "l" ? "L" : unit === "g" || unit === "gr" || unit === "gramos" ? "g" : unit === "kg" ? "kg" : unit.startsWith("onza") ? "oz" : unit === "oz" ? "oz" : unit.startsWith("und") || unit === "unidades" ? "unidades" : unit.startsWith("pza") || unit === "piezas" ? "piezas" : "pares";
  const number = Number(amount);
  const amountText = Number.isFinite(number) ? String(number).replace(".", ",") : amount;
  return `${amountText} ${normalized}`;
}

/// Fusión de filtros (pedido del 2026-12-21): «Destino» y «Departamento» son un
/// solo filtro, «Lugar» (elegir Bolívar incluye Cartagena); «Aves» y «Animales»
/// son parte de «Naturaleza»; los temas «Ciudades y regiones» y «Pueblos y puertas»
/// son lugares y ya salen en «Lugar».
export const PLACE_LABEL = "Lugar";
/// «Bogotá D.C.» es «Bogotá»; «Colombia» (las postales de todo el país) se lee «Toda Colombia».
const PLACE_ALIASES: Record<string, string> = { "bogota d.c.": "Bogotá", "bogota d. c.": "Bogotá", colombia: "Toda Colombia" };
const placeName = (value: string) => PLACE_ALIASES[fold(value.trim())] ?? value;
const MERGED_THEMES: Record<string, string | null> = {
  // «Aves y animales» es parte de «Naturaleza» (pedido del 2026-12-21).
  aves: "Naturaleza",
  animales: "Naturaleza",
  "aves y animales": "Naturaleza",
  "ciudades y regiones": null,
  "pueblos y puertas": null,
};

/// Todo por lo que se puede filtrar un producto: sus atributos, los
/// valores de cada eje de sus variantes y el tamaño del nombre.
export function productFacetValues(product: FilterableProduct): Map<string, { label: string; values: Set<string> }> {
  const out = new Map<string, { label: string; values: Set<string> }>();
  const add = (label: string, value: string | null | undefined) => {
    const clean = (value ?? "").trim();
    const cleanLabel = label.trim();
    if (!clean || !cleanLabel) return;
    const key = facetKey(cleanLabel);
    const entry = out.get(key) ?? { label: cleanLabel, values: new Set<string>() };
    entry.values.add(clean);
    out.set(key, entry);
  };
  for (const [label, value] of Object.entries(product.attributes ?? {})) {
    if (typeof value !== "string") continue;
    const key = facetKey(label);
    if (key === "destino" || key === "departamento") add(PLACE_LABEL, placeName(value));
    else if (key === "tema") {
      const theme = MERGED_THEMES[facetKey(value)];
      if (theme !== null) add(label, theme ?? value);
    } else add(label, value);
  }
  for (const c of product.categories ?? []) add(CATEGORY_LABEL, c);
  for (const c of product.subcategories ?? []) add(SUBCATEGORY_LABEL, c);
  if (product.hasVariants && product.variants && product.optionNames) {
    product.optionNames.forEach((name, idx) => {
      const label = GENERIC_AXES.has(facetKey(name)) ? "Opción" : name;
      const key = `option${idx + 1}Value` as "option1Value" | "option2Value" | "option3Value";
      for (const v of product.variants!) add(label, v[key]);
    });
  }
  const size = detectSize(product.name);
  if (size && !out.has(facetKey(SIZE_LABEL))) add(SIZE_LABEL, size);
  return out;
}

function nicePrice(value: number) {
  const step = value >= 200000 ? 20000 : value >= 50000 ? 10000 : value >= 20000 ? 5000 : 1000;
  return Math.round(value / step) * step;
}

export function formatPesos(amount: number) {
  return `$ ${Math.round(amount).toLocaleString("es-CO")}`;
}

/// Hasta 4 rangos de precio con cortes "bonitos" en los cuartiles de los
/// precios que hay — ninguno si todos cuestan casi lo mismo.
export function priceBuckets(prices: number[]): PriceBucket[] {
  const distinct = Array.from(new Set(prices.filter((p) => Number.isFinite(p) && p > 0))).sort((a, b) => a - b);
  if (distinct.length < 2) return [];
  const min = distinct[0];
  const max = distinct[distinct.length - 1];
  if (max - min < 1000) return [];
  const at = (fraction: number) => distinct[Math.min(distinct.length - 1, Math.floor(fraction * distinct.length))];
  const cuts = Array.from(new Set([nicePrice(at(0.25)), nicePrice(at(0.5)), nicePrice(at(0.75))]))
    .filter((c) => c > min && c <= max)
    .sort((a, b) => a - b);
  if (cuts.length === 0) return [];
  const buckets: PriceBucket[] = [];
  let lower = 0;
  cuts.forEach((cut, i) => {
    buckets.push({
      key: `p${i}`,
      label: i === 0 ? `Hasta ${formatPesos(cut)}` : `${formatPesos(lower)} – ${formatPesos(cut)}`,
      min: lower,
      max: cut,
      count: 0,
    });
    lower = cut;
  });
  buckets.push({ key: `p${cuts.length}`, label: `Más de ${formatPesos(lower)}`, min: lower, max: null, count: 0 });
  for (const price of prices) {
    const b = buckets.find((x) => price > x.min && (x.max == null || price <= x.max));
    if (b) b.count++;
  }
  return buckets.filter((b) => b.count > 0);
}

/// Facetas con al menos dos valores distintos (con uno solo no hay nada
/// que filtrar), valores ordenados por frecuencia y nombre.
export function buildFacets(products: FilterableProduct[], options: { categoryOrder?: string[]; subcategoryOrder?: string[]; subcategoryParents?: Record<string, string>; /** Facetas que no se muestran (clave), por ejemplo «lugar». */ hide?: string[] } = {}): { facets: Facet[]; priceBuckets: PriceBucket[] } {
  const byKey = new Map<string, { label: string; counts: Map<string, number> }>();
  for (const product of products) {
    for (const [key, entry] of productFacetValues(product)) {
      const facet = byKey.get(key) ?? { label: entry.label, counts: new Map<string, number>() };
      for (const value of entry.values) facet.counts.set(value, (facet.counts.get(value) ?? 0) + 1);
      byKey.set(key, facet);
    }
  }
  const facets: Facet[] = [];
  for (const [key, facet] of byKey) {
    if (facet.counts.size < 2) continue;
    // La familia de color va en el orden de la paleta (nudes, rosados,
    // rojos…), no por cantidad: así se encuentra de un vistazo.
    const values = Array.from(facet.counts, ([value, count]) => ({ value, count })).sort((a, b) =>
      key === COLOR_FAMILY_FACET ? compareColorFamilies(a.value, b.value) : b.count - a.count || a.value.localeCompare(b.value, "es", { numeric: true }),
    );
    // «Categoría»: en el mismo orden del menú, no por cantidad.
    if (key === facetKey(CATEGORY_LABEL) && options.categoryOrder) {
      const order = options.categoryOrder;
      values.sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value));
    }
    if (key === facetKey(SUBCATEGORY_LABEL) && options.subcategoryOrder) {
      const order = options.subcategoryOrder;
      values.sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value));
    }
    // «Toda Colombia» (las postales que no son de un lugar en particular) va al final de «Lugar».
    if (key === facetKey(PLACE_LABEL)) values.sort((a, b) => Number(a.value === "Toda Colombia") - Number(b.value === "Toda Colombia"));
    facets.push({ key, label: facet.label, values, ...(key === facetKey(SUBCATEGORY_LABEL) && options.subcategoryParents ? { parents: options.subcategoryParents } : {}) });
  }
  // Las más útiles primero: la familia de color, después pocas opciones
  // claras antes que listas largas, y el tamaño al final.
  // En una colección que junta varias (Toda la naturaleza, Todas las postales) lo primero es elegir cuál:
  // «Colección» (hasta 30 opciones), después «Tema» y el estilo.
  const contextRank = (f: Facet) => (f.key === facetKey(CATEGORY_LABEL) ? -2 : f.key === facetKey(SUBCATEGORY_LABEL) ? -1 : f.key === "coleccion" && f.values.length <= 30 ? 0 : f.key === "tema" ? 1 : f.key === "estilo" ? 2 : 9);
  if (options.hide) for (const key of options.hide) { const h = facets.findIndex((f) => f.key === key); if (h >= 0) facets.splice(h, 1); }
  // Con «Categoría» (las del menú), «Colección» sobra: sus nombres internos solo confunden.
  const categoria = facets.find((f) => f.key === facetKey(CATEGORY_LABEL));
  if (categoria) {
    const i = facets.findIndex((f) => f.key === "coleccion");
    if (i >= 0) facets.splice(i, 1);
    // «Tema» (Naturaleza, Religiosas) repite lo mismo que «Categoría»: si todas sus opciones ya están ahí, sobra.
    const t = facets.findIndex((f) => f.key === "tema");
    if (t >= 0) {
      const names = new Set(categoria.values.map((v) => facetKey(v.value)));
      if (facets[t].values.every((v) => names.has(facetKey(v.value)))) facets.splice(t, 1);
    }
  } else {
    const s = facets.findIndex((f) => f.key === facetKey(SUBCATEGORY_LABEL));
    if (s >= 0) facets.splice(s, 1);
  }
  facets.sort((a, b) => {
    const ra = contextRank(a);
    const rb = contextRank(b);
    if (ra !== rb) return ra - rb;
    if (a.key === COLOR_FAMILY_FACET) return -1;
    if (b.key === COLOR_FAMILY_FACET) return 1;
    if (a.key === facetKey(SIZE_LABEL)) return 1;
    if (b.key === facetKey(SIZE_LABEL)) return -1;
    return a.values.length - b.values.length;
  });
  return { facets, priceBuckets: priceBuckets(products.map((p) => p.price)) };
}

function isAvailable(product: FilterableProduct) {
  if (product.hasVariants && product.variants && product.variants.length > 0) {
    return product.variants.some((v) => v.stock == null || v.stock > 0);
  }
  return product.stock == null || product.stock > 0;
}

type Own = ReturnType<typeof productFacetValues>;

/// ¿Cumple el producto los filtros? `skipFacet`/`skipPrice` dejan de lado un grupo (para contar cuántos
/// resultados daría cada opción de ese grupo, ver liveCounts).
function matchesOwn(product: FilterableProduct, own: Own, state: FilterState, buckets: PriceBucket[], skip: { facet?: string; price?: boolean } = {}): boolean {
  if (state.onlyAvailable && !isAvailable(product)) return false;
  for (const [key, chosen] of Object.entries(state.values)) {
    if (chosen.length === 0 || key === skip.facet) continue;
    const values = own.get(key)?.values;
    if (!values || !chosen.some((c) => values.has(c))) return false;
  }
  if (state.price.length > 0 && !skip.price) {
    const inRange = state.price.some((key) => {
      const b = buckets.find((x) => x.key === key);
      return b ? product.price > b.min && (b.max == null || product.price <= b.max) : false;
    });
    if (!inRange) return false;
  }
  const text = fold(state.text.trim());
  if (text) {
    const haystack = [product.name, ...Array.from(own.values()).flatMap((e) => Array.from(e.values))].map(fold).join(" ");
    if (!text.split(/\s+/).every((word) => haystack.includes(word))) return false;
  }
  return true;
}

export function matchesFilters(product: FilterableProduct, state: FilterState, buckets: PriceBucket[]): boolean {
  return matchesOwn(product, productFacetValues(product), state, buckets);
}

/// Cuántos productos daría cada opción con los demás filtros ya puestos (los números de la columna se mueven
/// al filtrar y una opción que daría 0 se apaga). Cada grupo se cuenta sin su propia selección, para que se
/// pueda sumar otra opción del mismo grupo. `owns` = productFacetValues de cada producto, calculado una vez.
export function liveCounts(
  products: FilterableProduct[],
  owns: Own[],
  facets: Facet[],
  buckets: PriceBucket[],
  state: FilterState,
): { facets: Record<string, Map<string, number>>; price: Record<string, number> } {
  const out: Record<string, Map<string, number>> = {};
  for (const facet of facets) {
    const counts = new Map<string, number>();
    products.forEach((p, i) => {
      if (!matchesOwn(p, owns[i], state, buckets, { facet: facet.key })) return;
      for (const v of owns[i].get(facet.key)?.values ?? []) counts.set(v, (counts.get(v) ?? 0) + 1);
    });
    out[facet.key] = counts;
  }
  const price: Record<string, number> = {};
  for (const b of buckets) price[b.key] = 0;
  products.forEach((p, i) => {
    if (!matchesOwn(p, owns[i], state, buckets, { price: true })) return;
    for (const b of buckets) if (p.price > b.min && (b.max == null || p.price <= b.max)) price[b.key]++;
  });
  return { facets: out, price };
}

export function sortProducts<T extends FilterableProduct>(products: T[], sort: SortKey): T[] {
  if (sort === "recommended") return products;
  const copy = [...products];
  if (sort === "price-asc") copy.sort((a, b) => a.price - b.price);
  else if (sort === "price-desc") copy.sort((a, b) => b.price - a.price);
  else copy.sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
  return copy;
}

export function applyFilters<T extends FilterableProduct>(products: T[], state: FilterState, buckets: PriceBucket[]): T[] {
  return sortProducts(
    products.filter((p) => matchesFilters(p, state, buckets)),
    state.sort,
  );
}

export function activeFilterCount(state: FilterState) {
  return (
    Object.values(state.values).reduce((n, v) => n + v.length, 0) +
    state.price.length +
    (state.onlyAvailable ? 1 : 0) +
    (state.text.trim() ? 1 : 0)
  );
}

/// «Subcategoría» solo se muestra cuando hay una categoría elegida, y con las opciones de esa categoría
/// (Naturaleza → Árboles y palmas, Aves y animales, Flores…). Los demás filtros salen tal cual.
export function visibleFacets(facets: Facet[], state: FilterState): Facet[] {
  const chosen = new Set(state.values[facetKey(CATEGORY_LABEL)] ?? []);
  return facets.flatMap((f) => {
    if (f.key !== facetKey(SUBCATEGORY_LABEL)) return [f];
    if (chosen.size === 0 || !f.parents) return [];
    const values = f.values.filter((v) => chosen.has(f.parents![v.value]));
    return values.length > 0 ? [{ ...f, values }] : [];
  });
}

/// Al quitar una categoría se quitan también las subcategorías que eran de ella.
export function pruneSubcategories(values: Record<string, string[]>, facets: Facet[]): Record<string, string[]> {
  const subKey = facetKey(SUBCATEGORY_LABEL);
  const sub = facets.find((f) => f.key === subKey);
  const picked = values[subKey];
  if (!sub?.parents || !picked || picked.length === 0) return values;
  const chosen = new Set(values[facetKey(CATEGORY_LABEL)] ?? []);
  return { ...values, [subKey]: picked.filter((v) => chosen.has(sub.parents![v])) };
}

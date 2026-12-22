"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ProductCard, type CardProduct } from "@/components/storefront/product-card";
import { COLOR_FAMILY_FACET, colorFamilySwatch } from "@/lib/color-families";
import {
  EMPTY_FILTERS,
  PLACE_LABEL,
  facetKey,
  activeFilterCount,
  applyFilters,
  buildFacets,
  liveCounts,
  productFacetValues,
  pruneSubcategories,
  visibleFacets,
  type Facet,
  type FilterState,
  type PriceBucket,
  type SortKey,
} from "@/lib/collection-filters";

const SORTS: { value: SortKey; label: string }[] = [
  { value: "recommended", label: "Recomendados" },
  { value: "price-asc", label: "Precio: menor a mayor" },
  { value: "price-desc", label: "Precio: mayor a menor" },
  { value: "name", label: "Nombre: A–Z" },
];

const SHOW_LIMIT = 8;
/// «Lugar» no se muestra: ya se navega por el menú (Categoría → Subcategoría, con Destinos adentro). Pedido del 2026-12-22.
const HIDDEN_FACETS = [facetKey(PLACE_LABEL)];

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function FacetGroup({
  facet,
  chosen,
  live,
  onToggle,
}: {
  facet: Facet;
  chosen: string[];
  /// Cuántos productos daría cada opción con los demás filtros puestos.
  live: Map<string, number>;
  onToggle: (value: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  // «Colección» con decenas de opciones va cerrada hasta que la abran (o la usen); con pocas, abierta.
  const [open, setOpen] = useState(facet.key !== "coleccion" || chosen.length > 0 || facet.values.length <= 12);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const values = q ? facet.values.filter((v) => v.value.toLowerCase().includes(q)) : facet.values;
  const visible = expanded || q ? values : values.slice(0, SHOW_LIMIT);
  return (
    <fieldset>
      <legend className="mb-2 w-full">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between text-sm font-semibold text-brand-ink">
          <span>{facet.label}</span>
          <span aria-hidden="true" className="text-xs text-brand-ink-soft">{open ? "−" : "+"}</span>
        </button>
      </legend>
      {open && facet.values.length > 12 && (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Buscar ${facet.label.toLowerCase()}`}
          aria-label={`Buscar ${facet.label.toLowerCase()}`}
          className="mb-2 w-full rounded-md border border-brand-line bg-brand-surface px-2.5 py-1.5 text-xs text-brand-ink placeholder:text-brand-ink-soft focus:outline-none focus:ring-1 focus:ring-brand-accent"
        />
      )}
      <ul className={`space-y-1.5 ${open ? "" : "hidden"}`}>
        {visible.map((v) => {
          const count = live.get(v.value) ?? 0;
          const off = count === 0 && !chosen.includes(v.value);
          return (
          <li key={v.value}>
            <label className={`flex items-start gap-2 text-sm text-brand-ink ${off ? "cursor-not-allowed opacity-40" : "cursor-pointer"}`}>
              <input type="checkbox" checked={chosen.includes(v.value)} disabled={off} onChange={() => onToggle(v.value)} className="accent-brand-ink mt-[3px] shrink-0" />
              {facet.key === COLOR_FAMILY_FACET && colorFamilySwatch(v.value) && (
                <span aria-hidden className="w-3.5 h-3.5 mt-[3px] shrink-0 rounded-full border border-brand-line" style={{ background: colorFamilySwatch(v.value)! }} />
              )}
              {/* Un nombre largo ("Gel Polish Platinum | Platinum Gel
                  Profesional") baja a otra línea en vez de salirse de la
                  columna — pedido del 2026-10-19. */}
              <span className="flex-1 min-w-0 break-words leading-snug">{v.value}</span>
              <span className="text-xs text-brand-ink-soft tabular-nums shrink-0 mt-[2px]">{count}</span>
            </label>
          </li>
          );
        })}
        {visible.length === 0 && <li className="text-xs text-brand-ink-soft">Nada coincide.</li>}
      </ul>
      {open && !q && values.length > SHOW_LIMIT && (
        <button type="button" onClick={() => setExpanded((e) => !e)} className="mt-1.5 text-xs font-medium text-brand-accent hover:underline">
          {expanded ? "Ver menos" : `Ver ${values.length - SHOW_LIMIT} más`}
        </button>
      )}
    </fieldset>
  );
}

function FilterPanel({
  facets,
  allFacets,
  buckets,
  counts,
  state,
  setState,
  showAvailability,
}: {
  facets: Facet[];
  /// Todas las facetas (también las que hoy no se ven): para limpiar subcategorías al quitar una categoría.
  allFacets: Facet[];
  buckets: PriceBucket[];
  counts: ReturnType<typeof liveCounts>;
  state: FilterState;
  setState: (next: FilterState) => void;
  showAvailability: boolean;
}) {
  return (
    <div className="space-y-6">
      <input
        type="search"
        value={state.text}
        onChange={(e) => setState({ ...state, text: e.target.value })}
        placeholder="Buscar en esta colección"
        aria-label="Buscar en esta colección"
        className="w-full rounded-full border border-brand-line bg-brand-surface px-3.5 py-2 text-sm text-brand-ink placeholder:text-brand-ink-soft focus:outline-none focus:ring-1 focus:ring-brand-accent"
      />
      {showAvailability && (
        <label className="flex items-center gap-2 text-sm text-brand-ink cursor-pointer">
          <input
            type="checkbox"
            checked={state.onlyAvailable}
            onChange={(e) => setState({ ...state, onlyAvailable: e.target.checked })}
            className="accent-brand-ink"
          />
          Solo disponibles
        </label>
      )}
      {facets.map((facet) => (
        <FacetGroup
          key={facet.key}
          facet={facet}
          chosen={state.values[facet.key] ?? []}
          live={counts.facets[facet.key] ?? new Map()}
          onToggle={(value) =>
            setState({ ...state, values: pruneSubcategories({ ...state.values, [facet.key]: toggle(state.values[facet.key] ?? [], value) }, allFacets) })
          }
        />
      ))}
      {buckets.length > 0 && (
        <fieldset>
          <legend className="text-sm font-semibold text-brand-ink mb-2">Precio</legend>
          <ul className="space-y-1.5">
            {buckets.map((b) => {
              const count = counts.price[b.key] ?? 0;
              const off = count === 0 && !state.price.includes(b.key);
              return (
              <li key={b.key}>
                <label className={`flex items-center gap-2 text-sm text-brand-ink ${off ? "cursor-not-allowed opacity-40" : "cursor-pointer"}`}>
                  <input
                    type="checkbox"
                    checked={state.price.includes(b.key)}
                    disabled={off}
                    onChange={() => setState({ ...state, price: toggle(state.price, b.key) })}
                    className="accent-brand-ink"
                  />
                  <span className="flex-1 min-w-0">{b.label}</span>
                  <span className="text-xs text-brand-ink-soft tabular-nums">{count}</span>
                </label>
              </li>
              );
            })}
          </ul>
        </fieldset>
      )}
    </div>
  );
}

/// La página de colección con filtros: las facetas salen solas de los
/// productos (atributos como Grupo o Tono, los ejes de las variantes, el
/// tamaño del nombre, rangos de precio) y se aplican al instante, sin
/// recargar. En computadora van en una columna a la izquierda; en celular,
/// en un panel que abre el botón "Filtrar". Ver collection-filters.ts y
/// conversación del 2026-10-18.
export function CollectionBrowser({ products, basePath, categoryOrder, subcategoryOrder, subcategoryParents, renderItem, countLabel = ["producto", "productos"] }: { products: CardProduct[]; basePath: string; /** Otra tarjeta en vez de la del producto (la tienda de mayoristas pide paquetes y colecciones). */ renderItem?: (product: CardProduct) => ReactNode; /** Cómo se llama lo que se cuenta («1 producto», «2 productos»). */ countLabel?: [string, string]; /** Orden de las categorías del menú (primer filtro). */ categoryOrder?: string[]; /** Subcategorías: su orden y de qué categoría es cada una. */ subcategoryOrder?: string[]; subcategoryParents?: Record<string, string> }) {
  const [state, setState] = useState<FilterState>(EMPTY_FILTERS);
  const [open, setOpen] = useState(false);
  const built = useMemo(() => buildFacets(products, { categoryOrder, subcategoryOrder, subcategoryParents, hide: HIDDEN_FACETS }), [products, categoryOrder, subcategoryOrder, subcategoryParents]);
  const { priceBuckets } = built;
  // «Subcategoría» aparece cuando hay una categoría elegida, con las opciones de esa categoría.
  const facets = useMemo(() => visibleFacets(built.facets, state), [built.facets, state]);
  const owns = useMemo(() => products.map((p) => productFacetValues(p)), [products]);
  const counts = useMemo(() => liveCounts(products, owns, facets, priceBuckets, state), [products, owns, facets, priceBuckets, state]);
  const shown = useMemo(() => applyFilters(products, state, priceBuckets), [products, state, priceBuckets]);
  const showAvailability = products.some((p) =>
    p.hasVariants && p.variants ? p.variants.some((v) => v.stock != null && v.stock <= 0) : p.stock != null && p.stock <= 0,
  );
  const hasFilters = facets.length > 0 || priceBuckets.length > 0 || showAvailability || products.length > 8;
  const active = activeFilterCount(state);

  const chips: { label: string; clear: () => void }[] = [];
  for (const facet of facets) {
    for (const value of state.values[facet.key] ?? []) {
      chips.push({
        label: `${facet.label}: ${value}`,
        clear: () => setState((s) => ({ ...s, values: pruneSubcategories({ ...s.values, [facet.key]: (s.values[facet.key] ?? []).filter((v) => v !== value) }, built.facets) })),
      });
    }
  }
  for (const key of state.price) {
    const b = priceBuckets.find((x) => x.key === key);
    if (b) chips.push({ label: b.label, clear: () => setState((s) => ({ ...s, price: s.price.filter((k) => k !== key) })) });
  }
  if (state.onlyAvailable) chips.push({ label: "Solo disponibles", clear: () => setState((s) => ({ ...s, onlyAvailable: false })) });
  if (state.text.trim()) chips.push({ label: `"${state.text.trim()}"`, clear: () => setState((s) => ({ ...s, text: "" })) });

  const panel = (
    <FilterPanel facets={facets} allFacets={built.facets} buckets={priceBuckets} counts={counts} state={state} setState={setState} showAvailability={showAvailability} />
  );

  const grid = (
    <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${hasFilters ? "sm:grid-cols-3 xl:grid-cols-4" : "sm:grid-cols-4"}`}>
      {shown.map((product) => (renderItem ? <div key={product.id}>{renderItem(product)}</div> : <ProductCard key={product.id} product={product} basePath={basePath} />))}
    </div>
  );

  if (!hasFilters) return grid;

  return (
    <div className="sm:grid sm:grid-cols-[220px_1fr] sm:gap-8 lg:grid-cols-[240px_1fr]">
      <aside className="hidden sm:block min-w-0">
        {/* Con muchos filtros la columna es más alta que la pantalla: se
            desplaza sola, así se llega al último filtro sin bajar toda la
            colección (pedido del 2026-10-19). */}
        <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto overscroll-contain pr-2 pb-4">{panel}</div>
      </aside>
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="sm:hidden inline-flex items-center gap-1.5 rounded-full border border-brand-ink px-3.5 py-1.5 text-sm font-medium text-brand-ink"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="w-4 h-4" aria-hidden="true">
                <path d="M4 6h16M7 12h10M10 18h4" />
              </svg>
              Filtrar{active > 0 ? ` (${active})` : ""}
            </button>
            <p className="text-sm text-brand-ink-soft tabular-nums">
              {shown.length} {shown.length === 1 ? countLabel[0] : countLabel[1]}
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm text-brand-ink-soft">
            <span className="hidden sm:inline">Ordenar:</span>
            <select
              value={state.sort}
              onChange={(e) => setState({ ...state, sort: e.target.value as SortKey })}
              aria-label="Ordenar"
              className="rounded-full border border-brand-line bg-brand-surface px-3 py-1.5 text-sm text-brand-ink"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {chips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.clear}
                className="inline-flex items-center gap-1 rounded-full bg-brand-accent-soft px-3 py-1 text-xs font-medium text-brand-ink"
              >
                {chip.label}
                <span aria-hidden="true">×</span>
              </button>
            ))}
            <button type="button" onClick={() => setState(EMPTY_FILTERS)} className="text-xs text-brand-ink-soft hover:underline">
              Quitar filtros
            </button>
          </div>
        )}

        {shown.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <p className="text-sm text-brand-ink-soft">Ningún producto coincide con esos filtros.</p>
            <button type="button" onClick={() => setState(EMPTY_FILTERS)} className="text-sm font-medium text-brand-accent hover:underline">
              Quitar filtros
            </button>
          </div>
        ) : (
          grid
        )}
      </div>

      {/* Panel de celular, como el menú lateral: oscurece el fondo y entra
          desde la derecha. */}
      <div
        onClick={() => setOpen(false)}
        aria-hidden="true"
        className={`fixed inset-0 bg-black/30 z-40 transition-opacity duration-200 sm:hidden ${open ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Filtros"
        className={`fixed top-0 right-0 z-50 h-full w-full max-w-sm bg-brand-surface shadow-2xl flex flex-col transition-transform duration-300 motion-reduce:transition-none sm:hidden ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-brand-line">
          <p className="font-display text-base font-semibold text-brand-ink">Filtros</p>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Cerrar filtros"
            className="w-8 h-8 flex items-center justify-center rounded-full text-brand-ink-soft hover:bg-brand-accent-soft hover:text-brand-ink text-xl leading-none"
          >
            ×
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{panel}</div>
        <div className="px-5 py-4 border-t border-brand-line flex items-center gap-3">
          {active > 0 && (
            <button type="button" onClick={() => setState(EMPTY_FILTERS)} className="text-sm text-brand-ink-soft hover:underline">
              Limpiar
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="ml-auto rounded-full bg-brand-button text-brand-button-text px-5 py-2 text-sm font-semibold"
          >
            Ver {shown.length} {shown.length === 1 ? countLabel[0] : countLabel[1]}
          </button>
        </div>
      </div>
    </div>
  );
}

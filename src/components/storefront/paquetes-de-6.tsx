"use client";

import { useMemo, useState } from "react";
import { useCart } from "@/components/storefront/cart-context";
import { WholesaleProgress } from "@/components/storefront/wholesale-progress";
import { buildFacets, matchesFilters, EMPTY_FILTERS, type FilterState } from "@/lib/collection-filters";
import { copFormat } from "@/lib/pack-pricing";
import { splitStyleFromName } from "@/components/storefront/product-card";
import { WHOLESALE_PACK_SIZE, wholesaleQuote, WHOLESALE_TIERS } from "@/lib/wholesale-pricing";
import type { PaqueteDe6 } from "@/server/services/storefront-discovery-service";

const PAGE = 48;
/// Los filtros que se ofrecen, por clave de faceta (ver collection-filters.ts).
const FILTERS = ["tema", "coleccion", "estilo", "lugar"];

/// «Paquetes de 6»: cada postal suelta vista como un paquete de 6 del mismo diseño, con filtros y búsqueda.
/// Es la misma postal de siempre (mismo inventario): el carrito la guarda en postales mayoristas, igual que
/// «Arma tu surtido». El precio por postal lo pone el total del pedido.
export function PaquetesDe6({ items }: { items: PaqueteDe6[] }) {
  const { items: cart, addItem, updateQuantity, wholesale, openDrawer } = useCart();
  const [state, setState] = useState<FilterState>(EMPTY_FILTERS);
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState<string | null>(null);
  const unit = wholesale?.unit ?? WHOLESALE_TIERS[0].unit;
  const inCart = (id: string) => cart.find((i) => i.productId === id && !i.variantId)?.quantity ?? 0;

  const filterable = useMemo(() => items.map((p) => ({ id: p.id, name: p.name, price: 0, stock: p.stock, attributes: p.attributes })), [items]);
  const facets = useMemo(() => buildFacets(filterable).facets.filter((f) => FILTERS.includes(f.key)).sort((a, b) => FILTERS.indexOf(a.key) - FILTERS.indexOf(b.key)), [filterable]);
  const visible = useMemo(() => {
    const byId = new Map(filterable.map((f) => [f.id, f]));
    return items.filter((p) => matchesFilters(byId.get(p.id)!, state, []));
  }, [items, filterable, state]);

  function setFacet(key: string, value: string) {
    setShown(PAGE);
    setState({ ...state, values: { ...state.values, [key]: value ? [value] : [] } });
  }
  function add(p: PaqueteDe6) {
    const result = addItem({ productId: p.id, variantId: null, variantLabel: null, slug: p.slug, name: p.name, price: unit, imageUrl: p.imageUrl, stock: p.stock, type: "PHYSICAL", wholesale: true, units: 1 }, WHOLESALE_PACK_SIZE);
    setError(result.ok ? null : result.error);
  }
  const preview = wholesale ?? wholesaleQuote([]);
  const select = "min-w-0 flex-1 rounded-full border border-brand-line bg-brand-surface px-3 py-2 text-sm text-brand-ink sm:flex-none";

  return (
    <section id="paquetes" className="scroll-mt-24 bg-brand-bg">
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-8 sm:py-14">
        <div className="text-center">
          <h2 className="font-display text-2xl font-semibold text-brand-ink sm:text-3xl">Arma tu surtido, de 6 en 6</h2>
          <p className="mx-auto mt-1 max-w-xl text-sm text-brand-ink-soft sm:text-base">Cada clic suma un paquete de {WHOLESALE_PACK_SIZE} postales del mismo diseño. Mezcla los que quieras: a más postales, menos pagas por cada una.</p>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <input type="search" value={state.text} onChange={(e) => { setShown(PAGE); setState({ ...state, text: e.target.value }); }} placeholder="Buscar un diseño" aria-label="Buscar un diseño" className="w-full rounded-full border border-brand-line bg-brand-surface px-4 py-2 text-sm text-brand-ink placeholder:text-brand-ink-soft sm:w-64" />
          {facets.map((f) => (
            <select key={f.key} aria-label={f.label} value={state.values[f.key]?.[0] ?? ""} onChange={(e) => setFacet(f.key, e.target.value)} className={select}>
              <option value="">{f.label}: todos</option>
              {f.values.map((v) => (
                <option key={v.value} value={v.value}>{v.value} ({v.count})</option>
              ))}
            </select>
          ))}
        </div>
        <p className="mt-3 text-center text-xs text-brand-ink-soft">{visible.length} diseños</p>
        {visible.length === 0 ? (
          <p className="py-12 text-center text-sm text-brand-ink-soft">Ningún diseño coincide. Prueba con otra palabra o quita un filtro.</p>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {visible.slice(0, shown).map((p) => {
              const qty = inCart(p.id);
              const { title, style } = splitStyleFromName(p.name, p.attributes);
              return (
                <div key={p.id} className="flex flex-col gap-1.5">
                  <div className="relative aspect-[2/3] overflow-hidden rounded-md border border-brand-line bg-brand-accent-soft">
                    {p.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element -- foto de la postal
                      <img src={p.imageUrl} alt={p.name} loading="lazy" className="h-full w-full object-cover" />
                    )}
                  </div>
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-brand-ink">{title}</p>
                  {style && <p className="text-xs text-brand-accent"><span className="font-bold">Estilo:</span> {style}</p>}
                  <p className="text-[11px] text-brand-ink-soft">Paquete de {WHOLESALE_PACK_SIZE} · {copFormat(unit)} c/u</p>
                  {qty > 0 ? (
                    <div className="flex items-center justify-between rounded-md border border-brand-line px-1.5 py-1">
                      <button type="button" aria-label={`Quitar un paquete de ${title}`} onClick={() => updateQuantity(p.id, null, qty - WHOLESALE_PACK_SIZE)} className="h-7 w-7 rounded-full border border-brand-line text-sm hover:bg-brand-accent-soft">−</button>
                      <span className="text-xs font-semibold tabular-nums">{qty} postales</span>
                      <button type="button" aria-label={`Agregar un paquete de ${title}`} onClick={() => add(p)} disabled={p.stock != null && qty + WHOLESALE_PACK_SIZE > p.stock} className="h-7 w-7 rounded-full border border-brand-line text-sm hover:bg-brand-accent-soft disabled:opacity-40">+</button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => add(p)} className="w-full bg-brand-button px-2 py-2 text-[11px] font-bold uppercase tracking-wide text-brand-button-text hover:opacity-90">
                      Agregar paquete de {WHOLESALE_PACK_SIZE}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {visible.length > shown && (
          <div className="mt-6 text-center">
            <button type="button" onClick={() => setShown(shown + PAGE)} className="rounded-full border border-brand-line px-6 py-2 text-sm font-semibold text-brand-ink hover:bg-brand-accent-soft">
              Ver más diseños
            </button>
          </div>
        )}
        {error && <p className="mt-4 text-center text-sm text-red-600">{error}</p>}
        {preview.totalPostales > 0 && (
          <div className="mx-auto mt-6 max-w-xl space-y-3 text-center">
            <WholesaleProgress quote={preview} />
            <button type="button" onClick={openDrawer} className="bg-brand-button px-5 py-3 text-xs font-bold uppercase tracking-wide text-brand-button-text hover:opacity-90">Ver mi pedido</button>
          </div>
        )}
      </div>
    </section>
  );
}

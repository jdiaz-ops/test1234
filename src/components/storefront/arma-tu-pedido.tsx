"use client";

import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/components/storefront/cart-context";
import { ZoomViewer } from "@/components/storefront/zoom-viewer";
import { CollectionBrowser } from "@/components/storefront/collection-browser";
import { CollectionTrail } from "@/components/storefront/collection-trail";
import type { Trail } from "@/lib/collection-trail";
import { copFormat } from "@/lib/pack-pricing";
import { splitStyleFromName, type CardProduct } from "@/components/storefront/product-card";
import { WHOLESALE_FREE_SHIPPING_FROM, WHOLESALE_MIN_POSTALES, WHOLESALE_PACK_SIZE, WHOLESALE_TIERS } from "@/lib/wholesale-pricing";
import type { CollectionCategories } from "@/server/services/collection-categories-service";
import type { PaqueteDe6 } from "@/server/services/storefront-discovery-service";

export type SurtidoItem = CardProduct & { images: string[] };

const SURTIDO_UNITS = WHOLESALE_MIN_POSTALES; // un surtido = 6 de cada uno de 6 diseños = 36 postales

/// Una tarjeta de pedido: la misma para un paquete de 6 (una postal) y para un surtido de 36 (una colección).
type Entry = {
  key: string;
  imageUrl: string | null;
  images: string[];
  title: string;
  style: string | null;
  units: number; // postales que trae cada unidad
  note: string | null;
  qty: number; // unidades en el pedido
  stock: number | null; // postales disponibles
  attributes: Record<string, string>;
  categories?: string[];
  subcategories?: string[];
  add: () => void;
  remove: () => void;
  addLabel: string;
};

/// «Arma tu pedido» (2026-12-22): una sola sección para el mayorista, con dos pestañas —colecciones enteras (surtido de
/// 36: 6 de cada diseño) y paquetes de 6 (una postal)— con las mismas tarjetas, filtros y botón. El precio por postal
/// lo pone el total del pedido.
export function ArmaTuPedido({ paquetes, surtidos, heading = "Arma tu pedido", intro, categories, trail, basePath = "" }: { paquetes: PaqueteDe6[]; surtidos: SurtidoItem[]; heading?: string; intro?: string; /** Colecciones hermanas (como «Explora por» en la tienda). */ trail?: Trail | null; basePath?: string; /** Categorías del menú (primer filtro): orden y a cuáles pertenece cada paquete. */ categories?: CollectionCategories | null }) {
  const { items: cart, addItem, updateQuantity, wholesale } = useCart();
  const [tab, setTab] = useState<"surtidos" | "paquetes">(surtidos.length > 0 ? "surtidos" : "paquetes");
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ key: string; index: number } | null>(null);
  const unit = wholesale?.unit ?? WHOLESALE_TIERS[0].unit;

  // Los atajos de arriba (#pedido-surtidos, #pedido-paquetes) eligen la pestaña.
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash;
      if (h === "#pedido-paquetes" && paquetes.length > 0) setTab("paquetes");
      else if (h === "#pedido-surtidos" && surtidos.length > 0) setTab("surtidos");
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [paquetes.length, surtidos.length]);

  function fail(result: { ok: boolean; error?: string }) {
    setError(result.ok ? null : (result.error ?? "No se pudo agregar."));
  }

  const entries: Entry[] = useMemo(() => {
    if (tab === "paquetes") {
      return paquetes.map((p) => {
        const { title, style } = splitStyleFromName(p.name, p.attributes);
        const qty = cart.find((i) => i.productId === p.id && !i.variantId)?.quantity ?? 0;
        return {
          key: p.id,
          imageUrl: p.imageUrl,
          images: p.images,
          title,
          style,
          units: WHOLESALE_PACK_SIZE,
          note: null,
          qty: qty / WHOLESALE_PACK_SIZE,
          stock: p.stock,
          attributes: p.attributes,
          categories: categories?.byProduct[p.id],
          subcategories: categories?.subByProduct[p.id],
          addLabel: `Agregar paquete de ${WHOLESALE_PACK_SIZE}`,
          add: () => fail(addItem({ productId: p.id, variantId: null, variantLabel: null, slug: p.slug, name: p.name, price: unit, imageUrl: p.imageUrl, stock: p.stock, type: "PHYSICAL", wholesale: true, units: 1 }, WHOLESALE_PACK_SIZE)),
          remove: () => updateQuantity(p.id, null, qty - WHOLESALE_PACK_SIZE),
        };
      });
    }
    return surtidos.flatMap((s) => {
      const v = s.variants?.[0];
      if (!v) return [];
      const label = (s.optionNames ?? []).map((n, idx) => { const val = [v.option1Value, v.option2Value, v.option3Value][idx]; return val ? `${n}: ${val}` : null; }).filter(Boolean).join(" · ");
      const qty = cart.find((i) => i.productId === s.id && i.variantId === v.id)?.quantity ?? 0;
      const attrs = s.attributes ?? {};
      // El estilo va aparte, en rosado: no se repite en el nombre.
      const style = attrs.Estilo?.trim() || null;
      const title = style && s.name.endsWith(` · ${style}`) ? s.name.slice(0, -(` · ${style}`).length) : s.name;
      return [{
        key: s.id,
        imageUrl: v.imageUrl ?? s.imageUrl,
        images: s.images,
        title,
        style,
        units: SURTIDO_UNITS,
        note: `${WHOLESALE_PACK_SIZE} de cada uno de los ${SURTIDO_UNITS / WHOLESALE_PACK_SIZE} diseños`,
        qty,
        stock: v.stock == null ? null : v.stock * SURTIDO_UNITS,
        attributes: attrs,
        categories: categories?.byProduct[s.id],
        subcategories: categories?.subByProduct[s.id],
        addLabel: `Agregar surtido de ${SURTIDO_UNITS}`,
        add: () => fail(addItem({ productId: s.id, variantId: v.id, variantLabel: label, slug: s.slug ?? "", name: s.name, price: v.price ?? s.price, imageUrl: v.imageUrl ?? s.imageUrl, stock: v.stock, type: "PHYSICAL" }, 1)),
        remove: () => updateQuantity(s.id, v.id, qty - 1),
      }];
    });
  }, [tab, paquetes, surtidos, cart, unit, addItem, updateQuantity, categories]);

  const byKey = useMemo(() => new Map(entries.map((e) => [e.key, e])), [entries]);
  // El mismo motor de filtros de la colección de la tienda: columna a la izquierda, categoría y subcategoría, números en vivo.
  const products: CardProduct[] = useMemo(
    () => entries.map((e) => ({ id: e.key, slug: null, name: e.title, price: 0, compareAtPrice: null, imageUrl: e.imageUrl, stock: e.stock, type: "PHYSICAL" as const, attributes: e.attributes, categories: e.categories, subcategories: e.subcategories })),
    [entries],
  );
  const tabBtn = (id: "surtidos" | "paquetes", label: string, hint: string) => (
    <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setError(null); }} className={`rounded-full border px-4 py-2 text-sm font-semibold ${tab === id ? "border-brand-ink bg-brand-ink text-brand-bg" : "border-brand-line bg-brand-surface text-brand-ink hover:bg-brand-accent-soft"}`}>
      {label} <span className="hidden font-normal opacity-80 sm:inline">· {hint}</span>
    </button>
  );
  const detailEntry = detail ? entries.find((e) => e.key === detail.key) : null;

  const renderEntry = (p: CardProduct) => {
    const e = byKey.get(p.id);
    if (!e) return null;
    const maxUnits = e.stock == null ? Infinity : Math.floor(e.stock / e.units);
    return (
      <div key={e.key} className="flex flex-col gap-1.5">
        <button type="button" onClick={() => setDetail({ key: e.key, index: 0 })} aria-label={`Ver ${e.title}`} className="relative block aspect-[2/3] w-full overflow-hidden rounded-md border border-brand-line bg-brand-accent-soft">
          {e.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- foto de la postal o del surtido
            <img src={e.imageUrl} alt={e.title} loading="lazy" className={`h-full w-full ${tab === "surtidos" ? "object-contain" : "object-cover"}`} />
          )}
        </button>
        <button type="button" onClick={() => setDetail({ key: e.key, index: 0 })} className="line-clamp-2 text-left text-sm font-semibold leading-snug text-brand-ink hover:underline">{e.title}</button>
        {e.style && <p className="text-xs text-brand-accent"><span className="font-bold">Estilo:</span> {e.style}</p>}
        <p className="text-sm font-bold text-brand-ink">{e.units} postales · {copFormat(unit * e.units)} <span className="text-[11px] font-normal text-brand-ink-soft">({copFormat(unit)} c/u)</span></p>
        {e.note && <p className="text-[11px] text-brand-ink-soft">{e.note}</p>}
        {e.qty > 0 ? (
          <div className="flex items-center justify-between rounded-md border border-brand-line px-1.5 py-1">
            <button type="button" aria-label={`Quitar uno de ${e.title}`} onClick={e.remove} className="h-7 w-7 rounded-full border border-brand-line text-sm hover:bg-brand-accent-soft">−</button>
            <span className="text-xs font-semibold tabular-nums text-brand-ink">{e.qty * e.units} en tu pedido</span>
            <button type="button" aria-label={`Agregar uno de ${e.title}`} onClick={e.add} disabled={e.qty + 1 > maxUnits} className="h-7 w-7 rounded-full border border-brand-line text-sm hover:bg-brand-accent-soft disabled:opacity-40">+</button>
          </div>
        ) : (
          <button type="button" onClick={e.add} className="w-full bg-brand-button px-2 py-2 text-[11px] font-bold uppercase tracking-wide text-brand-button-text hover:opacity-90">{e.addLabel}</button>
        )}
      </div>
    );
  };

  return (
    <section className="bg-brand-bg">
      <span id="pedido" className="block scroll-mt-24" />
      <span id="pedido-surtidos" className="block scroll-mt-24" />
      <span id="pedido-paquetes" className="block scroll-mt-24" />
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-8">
        <p className="mb-2 font-mono text-xs tracking-widest text-brand-accent">COLECCIÓN</p>
        <h1 className={`${intro ? "mb-2" : "mb-4"} font-display text-2xl font-semibold text-brand-ink`}>{heading}</h1>
        {intro && <p className="mb-5 max-w-2xl text-sm leading-relaxed text-brand-ink-soft">{intro}</p>}
        <ul className="mb-6 flex max-w-3xl flex-wrap gap-x-5 gap-y-1 rounded-xl bg-[#EFE5C8] px-4 py-2 text-xs text-[#4D5A1F] sm:text-sm">
          <li><strong>Mínimo {WHOLESALE_MIN_POSTALES} postales</strong></li>
          <li>Más postales, menos pagas por cada una</li>
          <li><strong>Envío gratis desde {copFormat(WHOLESALE_FREE_SHIPPING_FROM)}</strong></li>
        </ul>
        {trail && <CollectionTrail trail={trail} basePath={basePath} />}
        {surtidos.length > 0 && paquetes.length > 0 && (
          <div role="tablist" className="mb-6 flex flex-wrap gap-2">
            {tabBtn("surtidos", "Colecciones enteras", `${SURTIDO_UNITS} postales`)}
            {tabBtn("paquetes", "Paquetes de 6", "una postal")}
          </div>
        )}
        {products.length === 0 ? (
          <p className="py-12 text-center text-sm text-brand-ink-soft">Todavía no hay nada aquí.</p>
        ) : (
          <CollectionBrowser
            key={tab}
            products={products}
            basePath={basePath}
            renderItem={renderEntry}
            countLabel={tab === "surtidos" ? ["colección", "colecciones"] : ["diseño", "diseños"]}
            categoryOrder={categories?.order}
            subcategoryOrder={categories?.subOrder}
            subcategoryParents={categories?.subParent}
          />
        )}
        {error && <p className="mt-4 text-center text-sm text-red-600">{error}</p>}
        {detailEntry && detail && (() => {
          const e = detailEntry;
          const pics = e.images.length > 0 ? e.images : e.imageUrl ? [e.imageUrl] : [];
          const maxUnits = e.stock == null ? Infinity : Math.floor(e.stock / e.units);
          return (
            <ZoomViewer
              images={pics}
              index={Math.min(detail.index, Math.max(0, pics.length - 1))}
              onIndexChange={(next) => setDetail({ key: e.key, index: next })}
              onClose={() => setDetail(null)}
              alt={e.title}
              footer={
                <div className="space-y-2 bg-brand-surface p-3 text-brand-ink">
                  <p className="font-semibold">{e.title}</p>
                  {e.style && <p className="text-sm text-brand-accent"><span className="font-bold">Estilo:</span> {e.style}</p>}
                  <p className="text-sm font-bold">{e.units} postales · {copFormat(unit * e.units)} <span className="font-normal text-brand-ink-soft">({copFormat(unit)} c/u, baja al sumar más a tu pedido)</span></p>
                  {e.note && <p className="text-xs text-brand-ink-soft">{e.note}</p>}
                  {e.qty > 0 ? (
                    <div className="flex items-center justify-between rounded-md border border-brand-line px-2 py-1.5">
                      <button type="button" aria-label="Quitar uno" onClick={e.remove} className="h-8 w-8 rounded-full border border-brand-line">−</button>
                      <span className="text-sm font-semibold">{e.qty * e.units} en tu pedido</span>
                      <button type="button" aria-label="Agregar uno" onClick={e.add} disabled={e.qty + 1 > maxUnits} className="h-8 w-8 rounded-full border border-brand-line disabled:opacity-40">+</button>
                    </div>
                  ) : (
                    <button type="button" onClick={e.add} className="w-full bg-brand-button px-3 py-3 text-xs font-bold uppercase tracking-wide text-brand-button-text hover:opacity-90">{e.addLabel}</button>
                  )}
                </div>
              }
            />
          );
        })()}
      </div>
    </section>
  );
}

"use client";

import { useState } from "react";
import Link from "@/components/storefront/store-link";
import { useCart } from "@/components/storefront/cart-context";
import { formatCOP } from "@/components/storefront/catalog-templates/types";
import type { SetItem } from "@/server/services/storefront-discovery-service";

type Self = { id: string; slug: string; name: string; shortName: string; imageUrl: string | null; price: number; stock: number | null };

/// «Completa tu serie»: este producto + otros 2 juntos, con un solo botón, como
/// «Comprados juntos frecuentemente» de Amazon. Cada uno al precio de siempre.
export function CompleteSet({ kind, self, items, basePath }: { kind: "postal" | "serie"; self: Self; items: SetItem[]; basePath: string }) {
  const { addItem, openDrawer } = useCart();
  const all = [self, ...items];
  const [chosen, setChosen] = useState<Set<string>>(new Set(all.filter((i) => i.stock == null || i.stock > 0).map((i) => i.id)));
  const picked = all.filter((i) => chosen.has(i.id));
  const total = picked.reduce((sum, i) => sum + i.price, 0);
  const [error, setError] = useState<string | null>(null);

  function addAll() {
    for (const item of picked) {
      const result = addItem({ productId: item.id, variantId: null, variantLabel: null, slug: item.slug, name: item.name, price: item.price, imageUrl: item.imageUrl, stock: item.stock, type: "PHYSICAL" });
      if (!result.ok) {
        setError(result.error);
        return;
      }
    }
    setError(null);
    openDrawer();
  }

  return (
    <section className="max-w-[1600px] mx-auto px-4 sm:px-8 pb-10" aria-labelledby="completa-serie">
      <div className="rounded-xl border border-brand-line bg-brand-surface p-4 sm:p-5">
        <h2 id="completa-serie" className="font-display text-lg font-semibold text-brand-ink">
          {kind === "postal" ? "Completa tu serie" : "Combínala con otra serie"}
        </h2>
        <p className="mb-3 text-sm text-brand-ink-soft">{kind === "postal" ? "Otras postales del mismo estilo, para llevarlas juntas." : "Dos series de temas parecidos, para llevarlas juntas."}</p>
        <div className="flex items-stretch gap-1.5 sm:gap-3">
          {all.map((item, i) => {
            const soldOut = item.stock != null && item.stock <= 0;
            const on = chosen.has(item.id);
            return (
              <div key={item.id} className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
                {i > 0 && <span className="text-xl font-light text-brand-ink-soft" aria-hidden="true">+</span>}
                <label className={`block min-w-0 flex-1 ${soldOut ? "opacity-50" : "cursor-pointer"}`}>
                  <span className="relative block aspect-[2/3] overflow-hidden rounded-md border border-brand-line bg-brand-accent-soft">
                    {item.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element -- foto del producto
                      <img src={item.imageUrl} alt={item.shortName} loading="lazy" className={`h-full w-full object-cover ${on ? "" : "opacity-40"}`} />
                    )}
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={soldOut || (i === 0 && chosen.size === 1)}
                      onChange={() =>
                        setChosen((prev) => {
                          const next = new Set(prev);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          return next;
                        })
                      }
                      aria-label={`Incluir ${item.shortName}`}
                      className="absolute left-1.5 top-1.5 h-5 w-5 accent-[var(--brand-accent)]"
                    />
                  </span>
                  <span className="mt-1.5 block truncate text-[11px] font-medium text-brand-ink sm:text-xs">{i === 0 ? "Este: " : ""}{item.shortName}</span>
                  <span className="block text-[11px] text-brand-ink-soft sm:text-xs">{soldOut ? "Agotado" : formatCOP(item.price)}</span>
                </label>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={addAll}
            disabled={picked.length === 0}
            className="w-full rounded-none bg-brand-button px-4 py-3 text-xs font-bold uppercase tracking-wide text-brand-button-text hover:opacity-90 disabled:opacity-40 sm:w-auto"
          >
            Agregar {picked.length === 1 ? "1" : `los ${picked.length}`} · {formatCOP(total)}
          </button>
          <p className="text-xs text-brand-ink-soft">
            {items.map((i) => (
              <Link key={i.id} href={`${basePath}/${i.slug}`} className="mr-3 underline-offset-2 hover:underline">
                Ver {i.shortName}
              </Link>
            ))}
          </p>
        </div>
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      </div>
    </section>
  );
}

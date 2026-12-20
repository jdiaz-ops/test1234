"use client";

import { useState } from "react";
import { useCart } from "@/components/storefront/cart-context";
import { WholesaleProgress } from "@/components/storefront/wholesale-progress";
import { copFormat } from "@/lib/pack-pricing";
import { WHOLESALE_PACK_SIZE, wholesaleQuote, WHOLESALE_TIERS } from "@/lib/wholesale-pricing";
import type { WholesaleStyle } from "@/server/services/storefront-discovery-service";

/// «Arma tu surtido»: los diseños de la colección (en cada estilo) para pedirlos sueltos, por
/// paquetes de 6 postales del mismo diseño. Se pueden mezclar con surtidos armados y con diseños
/// de otras colecciones y estilos: el precio por postal lo pone el total del pedido.
export function ArmaTuSurtido({ styles, currentLetter }: { styles: WholesaleStyle[]; currentLetter: string }) {
  const { items, addItem, updateQuantity, wholesale, openDrawer } = useCart();
  const [letter, setLetter] = useState(styles.some((s) => s.letter === currentLetter) ? currentLetter : styles[0].letter);
  const [error, setError] = useState<string | null>(null);
  const style = styles.find((s) => s.letter === letter) ?? styles[0];
  const unit = wholesale?.unit ?? WHOLESALE_TIERS[0].unit;
  const inCart = (productId: string) => items.find((i) => i.productId === productId && !i.variantId)?.quantity ?? 0;

  function add(d: WholesaleStyle["designs"][number]) {
    const result = addItem(
      { productId: d.id, variantId: null, variantLabel: null, slug: d.slug, name: `${d.name} · ${style.name}`, price: unit, imageUrl: d.imageUrl, stock: d.stock, type: "PHYSICAL", wholesale: true, units: 1 },
      WHOLESALE_PACK_SIZE,
    );
    setError(result.ok ? null : result.error);
  }

  const preview = wholesale ?? wholesaleQuote([]);
  return (
    <section className="max-w-[1600px] mx-auto px-4 sm:px-8 pb-10" aria-labelledby="arma-surtido">
      <div className="rounded-xl border border-brand-line bg-brand-surface p-4 sm:p-5">
        <h2 id="arma-surtido" className="font-display text-lg font-semibold text-brand-ink">
          Arma tu surtido
        </h2>
        <p className="mb-3 text-sm text-brand-ink-soft">
          Pide solo los diseños que más vendes: paquetes de {WHOLESALE_PACK_SIZE} postales del mismo diseño. Puedes mezclarlos con surtidos y con diseños de otras colecciones y estilos. A más postales en tu pedido, menos pagas por cada una.
        </p>
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Estilo">
          {styles.map((s) => (
            <button
              key={s.letter}
              type="button"
              role="tab"
              aria-selected={s.letter === letter}
              onClick={() => setLetter(s.letter)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium ${s.letter === letter ? "border-brand-ink bg-brand-ink text-brand-bg" : "border-brand-line text-brand-ink hover:border-brand-ink"}`}
            >
              {s.name}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {style.designs.map((d) => {
            const qty = inCart(d.id);
            const soldOut = d.stock != null && d.stock < WHOLESALE_PACK_SIZE;
            return (
              <div key={d.id} className="flex flex-col gap-1.5">
                <div className="relative aspect-[2/3] overflow-hidden rounded-md border border-brand-line bg-brand-accent-soft">
                  {d.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- foto de la postal
                    <img src={d.imageUrl} alt={d.name} loading="lazy" className="h-full w-full object-cover" />
                  )}
                </div>
                <p className="line-clamp-2 text-xs font-medium leading-snug text-brand-ink">{d.name}</p>
                <p className="text-[11px] text-brand-ink-soft">{copFormat(unit)} c/u · paquete de {WHOLESALE_PACK_SIZE}</p>
                {soldOut ? (
                  <p className="text-xs font-semibold text-brand-ink-soft">Agotado</p>
                ) : qty > 0 ? (
                  <div className="flex items-center justify-between rounded-md border border-brand-line px-1.5 py-1">
                    <button type="button" aria-label={`Quitar ${WHOLESALE_PACK_SIZE} de ${d.name}`} onClick={() => updateQuantity(d.id, null, qty - WHOLESALE_PACK_SIZE)} className="h-7 w-7 rounded-full border border-brand-line text-sm hover:bg-brand-accent-soft">
                      −
                    </button>
                    <span className="text-xs font-semibold tabular-nums">{qty} postales</span>
                    <button type="button" aria-label={`Agregar ${WHOLESALE_PACK_SIZE} de ${d.name}`} onClick={() => add(d)} disabled={d.stock != null && qty + WHOLESALE_PACK_SIZE > d.stock} className="h-7 w-7 rounded-full border border-brand-line text-sm hover:bg-brand-accent-soft disabled:opacity-40">
                      +
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => add(d)} className="w-full bg-brand-button px-2 py-2 text-[11px] font-bold uppercase tracking-wide text-brand-button-text hover:opacity-90">
                    Agregar {WHOLESALE_PACK_SIZE}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <div className="mt-4 space-y-3">
          {preview.totalPostales > 0 && <WholesaleProgress quote={preview} />}
          {preview.totalPostales > 0 && (
            <button type="button" onClick={openDrawer} className="w-full bg-brand-button px-4 py-3 text-xs font-bold uppercase tracking-wide text-brand-button-text hover:opacity-90 sm:w-auto">
              Ver mi pedido
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

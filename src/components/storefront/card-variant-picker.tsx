"use client";

import { useState } from "react";
import Link from "@/components/storefront/store-link";
import { useCart } from "@/components/storefront/cart-context";
import type { CardProduct, CardVariant } from "@/components/storefront/product-card";
import { ProductPrice } from "@/components/storefront/product-card";
import { chooseOptionLabel } from "@/lib/variant-choice";
import { codeColor } from "@/lib/variant-colors";
import { copFormat, packQuote, shortOptionValue } from "@/lib/pack-pricing";

function labelFor(product: CardProduct, variant: CardVariant) {
  const names = product.optionNames ?? [];
  return names
    .map((n, idx) => {
      const value = [variant.option1Value, variant.option2Value, variant.option3Value][idx];
      return value ? `${n}: ${value}` : null;
    })
    .filter(Boolean)
    .join(" · ");
}

/// La tarjeta de un producto con variantes: en vez de agregar a ciegas
/// (antes "Agregar al carrito" metía el producto sin tono, como si una
/// placa de 12 esmaltes fuera uno solo), muestra las opciones ahí mismo —
/// cuadritos con la foto de cada tono cuando la tiene, o chips con el
/// nombre — y agrega al carrito la variante elegida con su precio, foto e
/// inventario. Con dos o tres ejes (talla y color) usa selectores. Ver
/// conversación del 2026-10-18 (Beauty Solution, "Gel Polish Rosados").
export function CardVariantPicker({
  product,
  basePath,
  buttonClassName,
}: {
  product: CardProduct;
  basePath: string;
  buttonClassName: string;
}) {
  const { addItem } = useCart();
  const optionNames = product.optionNames ?? [];
  const variants = product.variants ?? [];
  // Con una sola opción posible (el surtido mayorista de 36) ya viene elegida.
  const [selected, setSelected] = useState<Record<number, string>>(() => {
    const only = (product.variants ?? []).length === 1 ? product.variants![0] : null;
    if (!only) return {};
    const initial: Record<number, string> = {};
    [only.option1Value, only.option2Value, only.option3Value].forEach((value, idx) => {
      if (value) initial[idx] = value;
    });
    return initial;
  });
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valueOf = (v: CardVariant, idx: number) => [v.option1Value, v.option2Value, v.option3Value][idx] ?? null;
  const allChosen = optionNames.every((_, idx) => selected[idx]);
  const matched = allChosen ? variants.find((v) => optionNames.every((_, idx) => valueOf(v, idx) === selected[idx])) : undefined;
  const price = matched?.price ?? product.price;
  const soldOut = matched != null && matched.stock != null && matched.stock <= 0;
  const href = `${basePath}/${product.slug}`;

  function add() {
    if (!matched || soldOut) return;
    const result = addItem({
      productId: product.id,
      variantId: matched.id,
      variantLabel: labelFor(product, matched),
      slug: product.slug ?? "",
      name: product.name,
      price,
      compareAtPrice: product.compareAtPrice,
      imageUrl: matched.imageUrl ?? product.imageUrl,
      stock: matched.stock,
      type: product.type,
    });
    if (!result.ok) {
      setError(result.error);
      setTimeout(() => setError(null), 3000);
      return;
    }
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  }

  const singleAxis = optionNames.length === 1;
  // Packs: el precio por postal de cada opción y cuánto se ahorra frente al más chico.
  const packOptions = singleAxis && codeColor(optionNames[0], 0)
    ? variants.flatMap((v) => (valueOf(v, 0) ? [{ value: valueOf(v, 0)!, price: v.price ?? product.price }] : []))
    : [];
  const selectedQuote = packOptions.length > 0 && selected[0] ? packQuote(packOptions.find((o) => o.value === selected[0]) ?? packOptions[0], packOptions) : null;
  const unitPrices = packOptions.map((o) => packQuote(o, packOptions)?.unit).filter((x): x is number => x != null);

  return (
    <div className="flex flex-col gap-1.5">
      <ProductPrice price={price} compareAtPrice={product.compareAtPrice} from={!matched && product.priceFrom} className="text-lg" />
      {packOptions.length > 0 && unitPrices.length > 0 && (
        <p className="min-h-[2.2em] text-xs leading-snug text-brand-ink">
          {selectedQuote ? (
            <>
              <span className="font-semibold">{copFormat(selectedQuote.unit)} c/u</span>
              {selectedQuote.discountPercent > 0 && <span className="font-semibold text-green-700"> · {selectedQuote.discountPercent}% menos que el {selectedQuote.baseLabel}</span>}
            </>
          ) : (
            <>
              <span className="font-semibold">{copFormat(Math.min(...unitPrices))} a {copFormat(Math.max(...unitPrices))} c/u</span>
            </>
          )}
        </p>
      )}
      {singleAxis ? (
        <div className="-mx-0.5 flex gap-1.5 overflow-x-auto px-0.5 pb-1" role="radiogroup" aria-label={optionNames[0]}>
          {variants.map((v, vi) => {
            const value = valueOf(v, 0);
            if (!value) return null;
            const color = codeColor(optionNames[0], vi);
            const isSelected = selected[0] === value;
            const out = v.stock != null && v.stock <= 0;
            return (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                title={out ? `${value} — agotado` : value}
                onClick={() => setSelected({ 0: value })}
                style={color ? { borderColor: color, boxShadow: isSelected ? `0 0 0 2px var(--color-brand-bg, #fff), 0 0 0 4px ${color}` : undefined } : undefined}
                className={
                  v.imageUrl
                    ? `relative h-9 w-9 shrink-0 overflow-hidden rounded-md border-2 ${isSelected ? "border-brand-ink" : "border-brand-line"} ${out ? "opacity-40" : ""}`
                    : `shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                        isSelected ? "bg-brand-button text-brand-button-text border-brand-button" : "border-brand-line text-brand-ink hover:bg-brand-accent-soft"
                      } ${out ? "line-through opacity-50" : ""}`
                }
              >
                {v.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- foto de la variante
                  <img src={v.imageUrl} alt={value} className="h-full w-full object-cover" />
                ) : (
                  value
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {optionNames.map((name, idx) => {
            const values = Array.from(new Set(variants.map((v) => valueOf(v, idx)).filter((x): x is string => Boolean(x))));
            return (
              <select
                key={name}
                value={selected[idx] ?? ""}
                onChange={(e) => setSelected((prev) => ({ ...prev, [idx]: e.target.value }))}
                aria-label={name}
                className="w-full rounded-md border border-brand-line bg-brand-surface px-2 py-1.5 text-xs text-brand-ink"
              >
                <option value="" disabled>
                  {name}
                </option>
                {values.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            );
          })}
        </div>
      )}
      {singleAxis && (
        // Siempre ocupa la misma altura (con o sin opción escogida) para que
        // las tarjetas de una fila no queden desalineadas.
        <p className="min-h-[2.2em] text-[11px] leading-snug text-brand-ink-soft line-clamp-2">
          {selected[0] ? (
            <>
              {optionNames[0]}: <span className="text-brand-ink">{selected[0]}</span>
              {soldOut ? " — agotado" : ""}
            </>
          ) : (
            variants.length > 1 && <>Escoge: {variants.map((v) => shortOptionValue(valueOf(v, 0) ?? "")).filter(Boolean).join(" · ")}</>
          )}
        </p>
      )}
      <div className="mt-auto pt-1">
        {matched ? (
          <button type="button" onClick={add} disabled={soldOut} className={buttonClassName}>
            {soldOut ? "Agotado" : added ? "Agregado ✓" : "Agregar al carrito"}
          </button>
        ) : allChosen ? (
          <p className="text-xs text-brand-ink-soft py-2">Esa combinación no está disponible.</p>
        ) : (
          <Link href={href} className={`${buttonClassName} block text-center`}>
            {chooseOptionLabel(optionNames, selected)}
          </Link>
        )}
        {error && <p className="text-xs text-red-600 mt-1.5">{error}</p>}
      </div>
    </div>
  );
}

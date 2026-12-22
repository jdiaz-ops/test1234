"use client";

import { codeColor } from "@/lib/variant-colors";
import { useMemo, useState, useEffect } from "react";
import { setSelectedVariantImage } from "@/components/storefront/selected-variant-store";
import { QuantityAddToCart } from "@/components/storefront/quantity-add-to-cart";
import { useStorefrontTheme } from "@/components/storefront/storefront-theme-context";
import { chooseOptionLabel } from "@/lib/variant-choice";
import { copFormat, packQuote } from "@/lib/pack-pricing";

export type StorefrontVariant = {
  id: string;
  option1Value: string | null;
  option2Value: string | null;
  option3Value: string | null;
  price: number | null; // null = usa el precio base del producto
  imageUrl: string | null;
  /// Fotos propias de la variante (la galería las muestra al escogerla).
  images?: string[];
  /// null = sin control de inventario.
  stock: number | null;
};

function formatCOP(amount: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(amount);
}

/// Selector de variantes (talla/color/etc.) — un grupo de chips por cada
/// eje en optionNames. Calcula la variante exacta que matchea los valores
/// elegidos (o null si la combinación no existe, ej. "Rojo" no viene en
/// talla "S") y arma el botón de agregar al carrito con su precio/stock
/// real, no el del producto base.
export function VariantPicker({
  productId,
  productSlug,
  productName,
  basePrice,
  baseImageUrl,
  optionNames,
  variants,
  preselect,
}: {
  productId: string;
  productSlug: string;
  productName: string;
  basePrice: number;
  baseImageUrl: string | null;
  optionNames: string[];
  variants: StorefrontVariant[];
  /// Valores que llegan escogidos (nombre de la opción → valor), por el
  /// link de la página: ?Estilo=Óleo.
  preselect?: Record<string, string>;
  /// Ya no se usa (el botón no navega) — queda en el tipo para no tocar a
  /// quien todavía lo manda.
  basePath?: string;
}) {
  // Arranca sin nada elegido — obliga a elegir cada eje antes de poder
  // comprar (evita asumir la primera combinación, que puede estar agotada).
  const [selected, setSelected] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {};
    optionNames.forEach((name, idx) => {
      const wanted = preselect?.[name];
      const key = `option${idx + 1}Value` as "option1Value" | "option2Value" | "option3Value";
      if (wanted && variants.some((v) => v[key] === wanted)) initial[idx] = wanted;
    });
    // Con una sola opción posible (por ejemplo el surtido mayorista de 36) ya viene elegida: no hay nada que escoger.
    if (variants.length === 1) {
      optionNames.forEach((_, idx) => {
        const key = `option${idx + 1}Value` as "option1Value" | "option2Value" | "option3Value";
        const only = variants[0][key];
        if (only) initial[idx] = only;
      });
    }
    return initial;
  });
  const { productDetail } = useStorefrontTheme();

  const valuesByOption = useMemo(() => {
    return optionNames.map((_, idx) => {
      const key = `option${idx + 1}Value` as
        | "option1Value"
        | "option2Value"
        | "option3Value";
      const seen = new Set<string>();
      const values: string[] = [];
      for (const v of variants) {
        const val = v[key];
        if (val && !seen.has(val)) {
          seen.add(val);
          values.push(val);
        }
      }
      return values;
    });
  }, [optionNames, variants]);

  const allChosen = optionNames.every((_, idx) => selected[idx]);
  const matchedVariant = allChosen
    ? variants.find((v) => {
        return optionNames.every((_, idx) => {
          const key = `option${idx + 1}Value` as
            | "option1Value"
            | "option2Value"
            | "option3Value";
          return v[key] === selected[idx];
        });
      })
    : undefined;

  const displayPrice = matchedVariant
    ? (matchedVariant.price ?? basePrice)
    : basePrice;
  const outOfStock = matchedVariant != null && matchedVariant.stock != null && matchedVariant.stock <= 0;
  const isSoldOut = (v: StorefrontVariant) => v.stock != null && v.stock <= 0;
  // "Agotado" antes de elegir solo si no queda ninguna opción con unidades;
  // si quedan, el botón pide elegir (ver variant-choice.ts).
  const allSoldOut = variants.length > 0 && variants.every(isSoldOut);
  const singleAxis = optionNames.length === 1;

  // Un valor está agotado si todas las variantes que lo tienen (con lo ya
  // elegido en los otros ejes) están sin unidades — se marca tachado.
  function valueSoldOut(idx: number, value: string) {
    const key = (i: number) => `option${i + 1}Value` as "option1Value" | "option2Value" | "option3Value";
    const matching = variants.filter((v) => v[key(idx)] === value && optionNames.every((_, other) => other === idx || !selected[other] || v[key(other)] === selected[other]));
    return matching.length > 0 && matching.every(isSoldOut);
  }

  // La galería muestra la foto de la variante elegida (ver
  // selected-variant-store.ts y product-gallery.tsx).
  const matchedImage = matchedVariant?.imageUrl ?? null;
  const galleryKey = (matchedVariant?.images ?? []).join("|");
  useEffect(() => {
    setSelectedVariantImage(productId, matchedImage, galleryKey ? galleryKey.split("|") : []);
  }, [productId, matchedImage, galleryKey]);

  return (
    <div className="space-y-4">
      {optionNames.map((name, idx) => {
        if (!productDetail.variantsAsButtons) {
          return (
            <div key={name}>
              <label className="text-xs font-medium text-brand-ink mb-1.5 block">{name}</label>
              <select
                value={selected[idx] ?? ""}
                onChange={(e) => setSelected((prev) => ({ ...prev, [idx]: e.target.value }))}
                className="input text-sm"
              >
                <option value="" disabled>
                  Elige {name.toLowerCase()}
                </option>
                {valuesByOption[idx].map((value) => (
                  <option key={value} value={value}>
                    {value}
                    {valueSoldOut(idx, value) ? " — agotado" : ""}
                  </option>
                ))}
              </select>
            </div>
          );
        }

        if (codeColor(name, 0)) {
          // Packs: una tarjeta por opción con el precio por postal y cuánto
          // se ahorra frente al Starter, para comparar de un vistazo.
          const options = valuesByOption[idx].map((value) => ({
            value,
            price: variants.find((v) => v[`option${idx + 1}Value` as "option1Value"] === value)?.price ?? basePrice,
          }));
          return (
            <div key={name}>
              <p className="text-xs font-medium text-brand-ink mb-1.5">{name}</p>
              <div className="flex flex-col gap-2" role="radiogroup" aria-label={name}>
                {options.map((option, oi) => {
                  const color = codeColor(name, oi)!;
                  const isSelected = selected[idx] === option.value;
                  const quote = packQuote(option, options);
                  const open = option.value.indexOf(" (");
                  const title = open >= 0 ? option.value.slice(0, open) : option.value;
                  const detail = open >= 0 ? option.value.slice(open + 2, option.value.endsWith(")") ? -1 : undefined) : "";
                  const soldOut = valueSoldOut(idx, option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setSelected((prev) => ({ ...prev, [idx]: option.value }))}
                      style={{
                        borderColor: color,
                        borderWidth: isSelected ? 3 : 1.5,
                        backgroundColor: isSelected ? `${color}2e` : undefined,
                        boxShadow: isSelected ? `0 6px 18px -8px ${color}` : undefined,
                      }}
                      className={`flex items-start gap-3 rounded-xl border-solid px-4 py-3 text-left transition ${isSelected ? "" : "bg-brand-surface opacity-80 hover:opacity-100"} ${soldOut ? "opacity-50" : ""}`}
                    >
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-white"
                        style={{ borderColor: color, backgroundColor: isSelected ? color : "transparent" }}
                      >
                        {isSelected && (
                          <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 8.5l3.2 3L13 4.5" />
                          </svg>
                        )}
                      </span>
                      <span className="flex min-w-0 flex-1 items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-brand-ink">{title}</span>
                          {detail && <span className="block text-xs text-brand-ink-soft">{detail}</span>}
                          {quote && (
                            <span className="mt-1 block text-xs font-semibold" style={{ color }}>
                              {copFormat(quote.unit)} c/u
                            </span>
                          )}
                          {soldOut && <span className="block text-xs text-brand-ink-soft">Agotado</span>}
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-base font-semibold text-brand-ink">{copFormat(option.price)}</span>
                          {quote && quote.discountPercent > 0 && (
                            <>
                              <span className="block text-xs font-semibold text-green-700">
                                {quote.discountPercent}% menos que el {quote.baseLabel}
                              </span>
                              <span className="block text-xs text-brand-ink-soft line-through">{copFormat(quote.fullPrice)}</span>
                            </>
                          )}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        }

        return (
          <div key={name}>
            <p className="text-xs font-medium text-brand-ink mb-1.5">{name}</p>
            <div className="flex flex-wrap gap-2">
              {valuesByOption[idx].map((value) => {
                const isSelected = selected[idx] === value;
                const soldOut = valueSoldOut(idx, value);
                // Sin "foto de la variante de color como botón" (se quitó del
                // editor a pedido de la marca, 2026-10-19): siempre el nombre.
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSelected((prev) => ({ ...prev, [idx]: value }))}
                    title={soldOut ? `${value} — agotado` : value}
                    style={
                      codeColor(name, valuesByOption[idx].indexOf(value))
                        ? { borderColor: codeColor(name, valuesByOption[idx].indexOf(value))!, borderWidth: 2, ...(isSelected ? { backgroundColor: codeColor(name, valuesByOption[idx].indexOf(value))!, color: "#fff" } : {}) }
                        : undefined
                    }
                    className={`text-sm rounded-2xl px-4 py-1.5 border text-left ${
                      isSelected
                        ? "bg-brand-button text-brand-button-text border-brand-button"
                        : "border-brand-line text-brand-ink hover:bg-brand-accent-soft"
                    } ${soldOut ? "line-through opacity-50" : ""}`}
                  >
                    {value}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      <p className="font-mono text-lg text-brand-ink">
        {formatCOP(displayPrice)}
      </p>

      {allChosen && !matchedVariant && (
        <p className="text-sm text-brand-ink-soft">
          Esa combinación no está disponible.
        </p>
      )}
      {matchedVariant && outOfStock && (
        <p className="text-sm text-brand-ink-soft">
          {singleAxis ? `No quedan unidades de ${selected[0]}.` : "No quedan unidades de esa combinación."}
        </p>
      )}

      <QuantityAddToCart
        disabled={!matchedVariant || outOfStock}
        disabledLabel={matchedVariant ? undefined : allChosen ? "No disponible" : chooseOptionLabel(optionNames, selected)}
        product={{
          id: productId,
          slug: productSlug,
          name: productName,
          price: displayPrice,
          imageUrl: matchedVariant?.imageUrl ?? baseImageUrl,
          // Sin elegir todavía no se sabe el inventario: null (no "0", que
          // el botón leía como "Agotado"), salvo que estén todas agotadas.
          stock: matchedVariant ? matchedVariant.stock : allSoldOut ? 0 : null,
          variantId: matchedVariant?.id ?? null,
          variantLabel: matchedVariant
            ? optionNames.map((n, idx) => `${n}: ${selected[idx]}`).join(" · ")
            : null,
        }}
      />
    </div>
  );
}

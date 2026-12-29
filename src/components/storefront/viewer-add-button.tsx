"use client";

import { useState } from "react";
import Link from "@/components/storefront/store-link";
import { useCart } from "@/components/storefront/cart-context";
import { formatCOP } from "@/components/storefront/catalog-templates/types";

export type ViewerProduct = {
  id: string;
  slug: string;
  name: string;
  price: number;
  compareAtPrice?: number | null;
  imageUrl: string | null;
  stock: number | null;
  type: "PHYSICAL" | "SERVICE" | "DIGITAL";
  /// Con opciones (tamaño, color…): hay que elegirla antes de agregar.
  hasVariants?: boolean;
  priceFrom?: boolean;
  /// Las opciones, para elegirlas y agregar sin salir del zoom (en las tarjetas).
  optionNames?: string[];
  variants?: { id: string; option1Value: string | null; option2Value: string | null; option3Value: string | null; price: number | null; imageUrl: string | null; stock: number | null }[];
};


function Stepper({ qty, setQty, max }: { qty: number; setQty: (n: number) => void; max: number }) {
  const btn = "flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl font-bold text-[#3f4c22] ring-1 ring-[#3f4c22]/40 disabled:opacity-40";
  return (
    <div className="mb-2 flex items-center justify-center gap-4" aria-label="Cantidad">
      <button type="button" aria-label="Una menos" disabled={qty <= 1} onClick={() => setQty(Math.max(1, qty - 1))} className={btn}>
        −
      </button>
      <span className="min-w-8 text-center text-lg font-bold text-[#3f4c22]">{qty}</span>
      <button type="button" aria-label="Una más" disabled={qty >= max} onClick={() => setQty(Math.min(max, qty + 1))} className={btn}>
        +
      </button>
    </div>
  );
}

function AddedNote({ n, onClose }: { n: number; onClose: () => void }) {
  const { openDrawer } = useCart();
  if (n <= 0) return null;
  return (
    <p className="mt-2 text-center text-xs text-[#3f4c22]">
      ✓ {n === 1 ? "1 agregada" : `${n} agregadas`} al carrito ·{" "}
      <button
        type="button"
        className="font-bold underline"
        onClick={() => {
          onClose();
          openDrawer();
        }}
      >
        Ver carrito
      </button>
    </p>
  );
}

/// El botón de comprar dentro del visor de fotos (pedido del 2026-12-20): se
/// agrega sin salir del zoom. Si el producto tiene opciones, lleva a elegirlas
/// (en la ficha: sube hasta ellas; en una tarjeta: abre la ficha).
export function ViewerAddButton({ product, href, onClose, onChooseOption }: { product: ViewerProduct; href: string; onClose: () => void; onChooseOption?: () => void }) {
  const { addItem } = useCart();
  const [added, setAdded] = useState(0); // unidades agregadas desde este visor
  const [qty, setQty] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const soldOut = product.stock != null && product.stock <= 0;
  const maxQty = product.stock != null ? Math.max(1, product.stock) : 99;
  const base = "block w-full rounded-lg px-4 py-4 text-center text-sm font-bold uppercase tracking-wide shadow-lg ring-2 ring-white/40";

  if (soldOut) return <p className={`${base} bg-[#3f4c22]/10 text-[#3f4c22]/70`}>Agotado</p>;

  if (product.hasVariants && !onChooseOption && product.variants && product.variants.length > 0) {
    const names = product.optionNames ?? [];
    const rows = product.variants.map((v) => {
      const values = [v.option1Value, v.option2Value, v.option3Value];
      const text = values.filter(Boolean).join(" · ");
      const label = names.map((n, i) => (values[i] ? `${n}: ${values[i]}` : null)).filter(Boolean).join(" · ");
      return { v, text, label, price: v.price ?? product.price, out: v.stock != null && v.stock <= 0 };
    });
    return (
      <div>
        <Stepper qty={qty} setQty={setQty} max={maxQty} />
        <p className="mb-1 text-center text-[11px] font-semibold uppercase tracking-wide text-[#3f4c22]/80">Toca una opción para agregarla</p>
        <div className="flex max-h-44 flex-col gap-1.5 overflow-y-auto">
          {rows.map(({ v, text, label, price, out }) => (
            <button
              key={v.id}
              type="button"
              disabled={out}
              onClick={() => {
                const result = addItem({ productId: product.id, variantId: v.id, variantLabel: label, slug: product.slug, name: product.name, price, compareAtPrice: product.compareAtPrice, imageUrl: v.imageUrl ?? product.imageUrl, stock: v.stock, type: product.type }, qty);
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                setError(null);
                setAdded((n) => n + qty);
              }}
              className="flex w-full items-center justify-between gap-3 rounded-lg bg-brand-button px-4 py-3 text-left text-sm font-bold text-brand-button-text shadow ring-2 ring-white/40 disabled:opacity-50"
            >
              <span>{text}{out ? " · Agotado" : ""}</span>
              <span>{formatCOP(price)}</span>
            </button>
          ))}
        </div>
        {error && <p className="mt-1 text-center text-[11px] text-red-700">{error}</p>}
        <AddedNote n={added} onClose={onClose} />
      </div>
    );
  }

  if (product.hasVariants) {
    const label = `Elegir opción · ${product.priceFrom ? "desde " : ""}${formatCOP(product.price)}`;
    return onChooseOption ? (
      <button
        type="button"
        onClick={() => {
          onClose();
          onChooseOption();
        }}
        className={`${base} bg-brand-button text-brand-button-text`}
      >
        {label}
      </button>
    ) : (
      <Link href={href} onClick={onClose} className={`${base} bg-brand-button text-brand-button-text`}>
        {label}
      </Link>
    );
  }

  return (
    <div>
      <Stepper qty={qty} setQty={setQty} max={maxQty} />
      <button
        type="button"
        onClick={() => {
          const result = addItem({ productId: product.id, variantId: null, variantLabel: null, slug: product.slug, name: product.name, price: product.price, compareAtPrice: product.compareAtPrice, imageUrl: product.imageUrl, stock: product.stock, type: product.type }, qty);
          if (!result.ok) {
            setError(result.error);
            return;
          }
          setError(null);
          setAdded((n) => n + qty);
        }}
        className={`${base} bg-brand-button text-brand-button-text hover:opacity-90`}
      >
        Agregar al carrito · {formatCOP(product.price * qty)}
      </button>
      {error && <p className="mt-1 text-center text-[11px] text-red-700">{error}</p>}
      <AddedNote n={added} onClose={onClose} />
    </div>
  );
}

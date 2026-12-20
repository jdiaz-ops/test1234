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
  imageUrl: string | null;
  stock: number | null;
  type: "PHYSICAL" | "SERVICE" | "DIGITAL";
  /// Con opciones (tamaño, color…): hay que elegirla antes de agregar.
  hasVariants?: boolean;
  priceFrom?: boolean;
};

/// El botón de comprar dentro del visor de fotos (pedido del 2026-12-20): se
/// agrega sin salir del zoom. Si el producto tiene opciones, lleva a elegirlas
/// (en la ficha: sube hasta ellas; en una tarjeta: abre la ficha).
export function ViewerAddButton({ product, href, onClose, onChooseOption }: { product: ViewerProduct; href: string; onClose: () => void; onChooseOption?: () => void }) {
  const { addItem, openDrawer } = useCart();
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const soldOut = product.stock != null && product.stock <= 0;
  const base = "block w-full rounded-lg px-4 py-4 text-center text-sm font-bold uppercase tracking-wide shadow-lg ring-2 ring-white/40";

  if (soldOut) return <p className={`${base} bg-white/15 text-white/70`}>Agotado</p>;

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

  if (added) {
    return (
      <div className="flex gap-2">
        <p className={`${base} flex-1 bg-white/15 text-white`}>Agregado ✓</p>
        <button
          type="button"
          onClick={() => {
            onClose();
            openDrawer();
          }}
          className={`${base} flex-1 bg-brand-button text-brand-button-text`}
        >
          Ver carrito
        </button>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          const result = addItem({ productId: product.id, variantId: null, variantLabel: null, slug: product.slug, name: product.name, price: product.price, imageUrl: product.imageUrl, stock: product.stock, type: product.type });
          if (!result.ok) {
            setError(result.error);
            return;
          }
          setError(null);
          setAdded(true);
          setTimeout(() => setAdded(false), 4000);
        }}
        className={`${base} bg-brand-button text-brand-button-text hover:opacity-90`}
      >
        Agregar al carrito · {formatCOP(product.price)}
      </button>
      {error && <p className="mt-1 text-center text-[11px] text-red-300">{error}</p>}
    </div>
  );
}

"use client";

import Link from "@/components/storefront/store-link";
import { useCart } from "@/components/storefront/cart-context";
import { CartIcon } from "@/components/storefront/mobile-nav-icons";
import { storefrontLogoSrc } from "@/lib/logo-src";
import { splitBrandName } from "@/lib/brand-wordmark";

/// Encabezado de la zona de mayoristas: otro menú que el de la tienda pública, hecho para quien compra para revender.
export const WHOLESALE_NAV = [
  { label: "Inicio", href: "/mayoristas" },
  { label: "Precios por volumen", href: "/mayoristas#precios" },
  { label: "Arma tu pedido", href: "/mayoristas#pedido" },
  { label: "Cómo comprar", href: "/mayoristas#como-comprar" },
  { label: "Contacto", href: "/mayoristas#contacto" },
];

export function WholesaleHeader({ brandSlug, brandName, logoUrl, basePath }: { brandSlug: string; brandName: string; logoUrl: string | null; basePath: string }) {
  const { count, openDrawer } = useCart();
  const name = splitBrandName(brandName);
  const nav = WHOLESALE_NAV.map((n) => ({ ...n, href: `${basePath}${n.href}` }));
  return (
    <header className="sticky top-0 z-10 border-b border-brand-line bg-brand-bg/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center gap-4 px-4 py-3 sm:px-8 sm:py-4">
        <Link href={`${basePath}/mayoristas`} className="flex shrink-0 items-center gap-3">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- logo subido por la marca
            <img src={storefrontLogoSrc(brandSlug, logoUrl) ?? logoUrl} alt={brandName} className="h-9 w-auto object-contain sm:h-11" />
          ) : (
            <span className="font-display text-lg font-semibold text-brand-ink">{name.top}</span>
          )}
          <span className="rounded-full bg-brand-ink px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-brand-bg">Mayoristas</span>
        </Link>
        <nav className="ml-6 hidden flex-1 items-center gap-6 lg:flex" aria-label="Mayoristas">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="whitespace-nowrap text-sm text-brand-ink-soft hover:text-brand-ink">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <Link href={basePath || "/"} className="whitespace-nowrap rounded-full border border-brand-line px-3 py-1.5 text-xs font-semibold text-brand-ink hover:bg-brand-accent-soft sm:text-sm">
            <span className="hidden sm:inline">Ir a la tienda →</span>
            <span className="sm:hidden">Tienda →</span>
          </Link>
          <button type="button" onClick={openDrawer} aria-label={count > 0 ? `Mi pedido, ${count} productos` : "Mi pedido"} className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-brand-ink hover:bg-brand-accent-soft">
            <CartIcon className="h-6 w-6" />
            {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand-accent font-mono text-[10px] text-white">{count}</span>}
          </button>
        </div>
      </div>
      <nav className="flex gap-5 overflow-x-auto border-t border-brand-line px-4 py-2 text-sm [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden" aria-label="Mayoristas">
        {nav.map((n) => (
          <Link key={n.href} href={n.href} className="shrink-0 whitespace-nowrap text-brand-ink-soft hover:text-brand-ink">
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

"use client";

import { Fragment } from "react";
import Link from "@/components/storefront/store-link";
import { usePathname } from "next/navigation";
import type { ThemeConfig } from "@/lib/brand-theme";
import { resolveStoreLink } from "@/lib/resolve-store-link";
import { useCart } from "@/components/storefront/cart-context";
import { MOBILE_NAV_DEFAULT_ICONS } from "./mobile-nav-icons";
import { openWholesaleConditions } from "./wholesale-conditions";

/// Navegador flotante fijo abajo, solo en celular (tipo app nativa) —
/// Inicio/Categorías/Carrito por defecto, personalizable en Diseño →
/// "Navegador móvil". Vive en el layout de la vitrina (se ve en toda la
/// tienda), no en cada página. Ver conversación del 2026-09-14.
export function MobileBottomNav({
  config,
  basePath,
  conditions = false,
}: {
  config: ThemeConfig["mobileNav"];
  basePath: string;
  /// Botón «Condiciones» (mayoristas) justo antes del carrito.
  conditions?: boolean;
}) {
  const pathname = usePathname();
  const { openDrawer, count } = useCart();
  const visible = config.items
    .map((item, i) => ({ ...item, index: i }))
    .filter((item) => item.enabled);
  // En el checkout no va (como en Shopify): tapaba los campos y distrae
  // de terminar la compra. Ver conversación del 2026-10-01.
  const inCheckout = pathname === `${basePath}/checkout` || pathname.endsWith("/checkout");
  if (!config.enabled || visible.length === 0 || inCheckout) return null;

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 h-16 border-t border-brand-line bg-brand-surface flex sm:hidden"
      aria-label="Navegación"
    >
      {visible.map((item) => {
        const isCartItem = item.url === "/carrito";
        const href = resolveStoreLink(item.url, basePath);
        // El ítem "Carrito" (el link que apunta a /carrito, sin importar
        // en qué posición lo dejó la marca) abre el drawer en vez de
        // navegar — mismo criterio que el botón del header, ver
        // conversación del 2026-09-14.
        const isCart = item.url === "/carrito";
        // La home es el único caso donde hace falta match exacto — el
        // resto (categorías/lo que sea) usa startsWith para que siga
        // marcado activo en sub-páginas (ej. /coleccion/{slug} cuenta
        // como "Categorías").
        const isHome = href === basePath || href === `${basePath}/`;
        const active = isHome ? pathname === href || pathname === `${basePath}/` : pathname.startsWith(href);
        const Icon = MOBILE_NAV_DEFAULT_ICONS[item.index] ?? MOBILE_NAV_DEFAULT_ICONS[0];
        // El ícono del carrito lleva el mismo numerito de artículos que el
        // botón del encabezado (ver store-header.tsx) — la marca notó que
        // abajo no salía. Ver conversación del 2026-09-30.
        const content = (
          <>
            <span className="relative inline-flex">
              {item.iconUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- ícono subido por la marca
                <img src={item.iconUrl} alt="" className="w-5 h-5 object-contain" />
              ) : (
                <Icon />
              )}
              {isCart && count > 0 && (
                <span className="absolute -top-2 -right-2.5 bg-brand-accent text-white text-[10px] rounded-full w-[18px] h-[18px] flex items-center justify-center font-mono leading-none">
                  {count}
                </span>
              )}
            </span>
            <span className="text-[10px] font-medium leading-none truncate max-w-[72px]">
              {item.label}
            </span>
          </>
        );
        const className = `flex-1 flex flex-col items-center justify-center gap-0.5 ${
          active ? "text-brand-accent" : "text-brand-ink-soft"
        }`;
        const conditionsButton =
          conditions && isCartItem ? (
            <button key="condiciones" type="button" onClick={openWholesaleConditions} className="flex-1 flex flex-col items-center justify-center gap-0.5 text-brand-ink-soft">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v5M12 8h.01" />
              </svg>
              <span className="text-[10px] font-medium leading-none">Condiciones</span>
            </button>
          ) : null;
        return isCart ? (
          <Fragment key={item.index}>
            {conditionsButton}
            <button type="button" onClick={openDrawer} className={className}>
              {content}
            </button>
          </Fragment>
        ) : (
          <Link key={item.index} href={href} className={className}>
            {content}
          </Link>
        );
      })}
    </nav>
  );
}

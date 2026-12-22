"use client";

import { usePathname } from "next/navigation";

/// La zona de mayoristas (/mayoristas) es una tienda aparte dentro de la marca: tiene su propio encabezado y su
/// propio pie de página. Estos dos envoltorios deciden, según la dirección, qué se ve en cada zona.
/// Pedido del 2026-12-22.
export function isWholesalePath(pathname: string): boolean {
  return /(^|\/)mayoristas(\/|$)/.test(pathname);
}

/// Lo que solo es de la tienda pública (barra de anuncios, pie de página, barra de abajo del celular, ventana de promoción).
export function HideInWholesale({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (isWholesalePath(pathname)) return null;
  return <>{children}</>;
}

/// Lo que solo es de la zona de mayoristas.
export function ShowInWholesale({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (!isWholesalePath(pathname)) return null;
  return <>{children}</>;
}

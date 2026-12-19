"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/// Avisa a la tienda qué colección o producto está mirando quien ya dejó su
/// correo (marketing automático: correos de «miró y no compró»). No pinta nada
/// y falla en silencio; sin la cookie del suscrito el servidor no guarda nada.
export function InterestTracker({ brandSlug }: { brandSlug: string }) {
  const pathname = usePathname();
  useEffect(() => {
    const path = window.location.pathname;
    if (!/^\/(coleccion\/[^/]+|[^/]+)$/.test(path)) return;
    const timer = setTimeout(() => {
      fetch(`/api/tienda/${encodeURIComponent(brandSlug)}/interes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path }),
        keepalive: true,
      }).catch(() => undefined);
    }, 4000);
    return () => clearTimeout(timer);
  }, [pathname, brandSlug]);
  return null;
}

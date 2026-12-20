"use client";

import { useEffect, useState } from "react";
import { StoreImage } from "@/components/storefront/store-image";
import { useStorefrontTheme } from "@/components/storefront/storefront-theme-context";
import { fitForAspect } from "@/lib/card-photo-fit";

const FRAME_CLASS = { square: "aspect-square", portrait: "aspect-[4/5]", tall: "aspect-[2/3]" } as const;

/// La foto de la tarjeta de producto, con la misma forma en todas las
/// tarjetas: la que eligió la marca en Diseño → Página de colecciones, o
/// en "Automática" la que más usan sus fotos (el layout de la tienda ya la
/// trae resuelta, ver photo-shape-service.ts). Lo que sobre de una foto de
/// otra forma se recorta parejo, centrado; con imageFit "contain" se ve
/// completa, y con "auto" completa solo la que es mucho más alta que el
/// marco (ver card-photo-fit.ts). Ver conversación del 2026-10-19 ("las
/// imágenes se cortan") y del 2026-12-19 (postales 2:3).
///
/// Con `frame` y `fit` (postales y series de La Palmera Viajera, pedido del 2026-12-20) la forma
/// la fija la tarjeta: la postal (2:3) llena un marco alargado 2:3 sin franjas.
export function CardPhoto({ src, alt, sizes, frame: forcedFrame, fit: forcedFit }: { src: string | null; alt: string; sizes: string; frame?: "tall" | "portrait"; fit?: "cover" | "contain" }) {
  const { imageRatio, imageFit } = useStorefrontTheme().productListing;
  const frame = forcedFrame ? FRAME_CLASS[forcedFrame] : imageRatio === "portrait" ? FRAME_CLASS.portrait : FRAME_CLASS.square;
  const [measured, setMeasured] = useState<"cover" | "contain">("cover");

  useEffect(() => {
    if (imageFit !== "auto" || !src) return;
    let cancelled = false;
    const img = new window.Image();
    img.onload = () => !cancelled && setMeasured(fitForAspect(img.naturalWidth, img.naturalHeight));
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [imageFit, src]);

  const fit = forcedFit ?? (imageFit === "contain" ? "contain" : imageFit === "auto" ? measured : "cover");
  return (
    <div className={`relative w-full ${frame}`}>
      {src && <StoreImage src={src} alt={alt} className={fit === "contain" ? "object-contain" : "object-cover"} sizes={sizes} />}
    </div>
  );
}

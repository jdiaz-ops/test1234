"use client";

import { useRef, useState } from "react";
import { StoreImage } from "@/components/storefront/store-image";
import { ZoomViewer } from "@/components/storefront/zoom-viewer";
import { ViewerAddButton, type ViewerProduct } from "@/components/storefront/viewer-add-button";
import { useSelectedVariantGallery, useSelectedVariantImage } from "@/components/storefront/selected-variant-store";

/// Galería simple: foto grande + tira de miniaturas debajo (clic para
/// cambiar la principal). Con una sola foto (o ninguna) se ve igual que
/// antes, sin miniaturas. Con `productId`, al elegir una variante en el
/// selector salta a la foto de esa variante (ver selected-variant-store.ts).
export function ProductGallery({
  images: productImages,
  alt,
  productId,
  portrait = false,
  cart,
}: {
  images: string[];
  alt: string;
  productId?: string;
  /// Fotos verticales 4:5 (Diseño → Listado → Forma de las fotos): el
  /// cuadro de la foto grande tiene esa forma y no deja franjas blancas a
  /// los lados.
  portrait?: boolean;
  /// Para poner «Agregar al carrito» dentro del visor de zoom.
  cart?: ViewerProduct;
}) {
  const variantImage = useSelectedVariantImage(productId);
  // Una variante con sus propias fotos (cada pack de La Palmera Viajera) las
  // muestra en lugar de las del producto.
  const variantGallery = useSelectedVariantGallery(productId);
  const baseImages = variantGallery.length > 0 ? variantGallery : productImages;
  // Una variante con foto que no está entre las del producto se muestra
  // igual, de primera.
  const images = variantImage && !baseImages.includes(variantImage) ? [variantImage, ...baseImages] : baseImages;
  const [active, setActive] = useState(0);
  // Cambió el juego de fotos (otra variante con sus propias fotos): vuelve a la primera.
  const galleryKey = variantGallery.join("|");
  const [seenGalleryKey, setSeenGalleryKey] = useState(galleryKey);
  if (galleryKey !== seenGalleryKey) {
    setSeenGalleryKey(galleryKey);
    setActive(0);
  }
  // Cambió la variante elegida: la foto grande pasa a la suya. Se guarda
  // la última vista para reaccionar solo al cambio (y dejar que después
  // la compradora navegue las miniaturas a su gusto).
  const [seenVariantImage, setSeenVariantImage] = useState<string | null>(null);
  if (variantImage !== seenVariantImage) {
    setSeenVariantImage(variantImage);
    const index = variantImage ? images.indexOf(variantImage) : -1;
    if (index >= 0) setActive(index);
  }

  // Deslizar la foto grande de lado (celular): a la izquierda pasa a la
  // siguiente, a la derecha a la anterior. El deslizado vertical sigue
  // moviendo la página (touch-action: pan-y).
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(null);
  // Zoom: tocar la foto grande abre el visor a pantalla completa (zoom-viewer.tsx),
  // donde se acerca con dos dedos o tocando dos veces.
  const [zoomOpen, setZoomOpen] = useState(false);
  const justSwiped = useRef(false);
  const go = (delta: number) => {
    setActive((i) => (i + delta + images.length) % images.length);
  };
  function onTouchEnd(e: React.TouchEvent) {
    if (!touchStart || images.length < 2) return;
    const dx = e.changedTouches[0].clientX - touchStart.x;
    const dy = e.changedTouches[0].clientY - touchStart.y;
    setTouchStart(null);
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    justSwiped.current = true;
    setTimeout(() => (justSwiped.current = false), 350);
    go(dx < 0 ? 1 : -1);
  }
  if (images.length === 0) {
    return <div className={`w-full ${portrait ? "aspect-[4/5]" : "aspect-square"} bg-brand-accent-soft rounded-2xl`} />;
  }

  // En celular: foto grande y la tira de miniaturas debajo, deslizable de
  // lado (un producto importado de Shopify puede traer 20+ fotos y sin
  // esto la fila empujaba el ancho de toda la página). En computador las
  // miniaturas van en columna a la izquierda de la foto, como en la
  // tienda Shopify de referencia. Ver conversación del 2026-09-30.
  return (
    <div className={`min-w-0 flex flex-col sm:flex-row-reverse gap-3 ${portrait ? "-mx-4 sm:mx-0" : ""}`}>
      <div className="flex-1 min-w-0">
        <div
          className={`relative w-full ${portrait ? "aspect-[3/4] sm:aspect-[4/5] bg-brand-bg" : "aspect-square bg-brand-surface"} touch-pan-y`}
          onTouchStart={(e) => setTouchStart({ x: e.touches[0].clientX, y: e.touches[0].clientY })}
          onTouchEnd={onTouchEnd}
          onClick={() => {
            if (!justSwiped.current) setZoomOpen(true);
          }}
          role="button"
          tabIndex={0}
          aria-label="Ampliar la foto"
          onKeyDown={(e) => e.key === "Enter" && setZoomOpen(true)}
        >
          <StoreImage
            key={images[active] ?? images[0]}
            src={images[active] ?? images[0]}
            alt={alt}
            className="object-contain cursor-zoom-in"
            sizes="(min-width: 640px) 45vw, 100vw"
            priority={active === 0}
          />
          <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white">
            Toca para ampliar y acercar
          </span>
        </div>
      </div>
      {images.length > 1 && (
        // Miniaturas al estilo Amazon: en computador una columna angosta a la
        // izquierda (hasta 7, la última con «+N»), sin barra de desplazamiento;
        // pasar el mouse cambia la foto grande. En celular, una tira deslizable.
        <div
          className={`flex sm:flex-col gap-2 ${portrait ? "px-4 sm:px-0" : ""} overflow-x-auto sm:overflow-visible pb-1 sm:pb-0 shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
        >
          {images.map((url, idx) => {
            const hiddenOnDesktop = images.length > 7 && idx >= 6;
            return (
              <button
                key={url + idx}
                type="button"
                onClick={() => setActive(idx)}
                onMouseEnter={() => window.matchMedia("(hover: hover) and (min-width: 640px)").matches && setActive(idx)}
                aria-label={`Ver la foto ${idx + 1}`}
                className={`h-14 w-14 shrink-0 overflow-hidden rounded-md border-2 transition sm:h-16 sm:w-16 ${hiddenOnDesktop ? "sm:hidden" : ""} ${
                  idx === active ? "border-brand-ink shadow-md" : "border-brand-line opacity-80 hover:border-brand-ink hover:opacity-100"
                }`}
              >
                <span className="relative block h-full w-full">
                  <StoreImage src={url} alt="" className="object-cover" sizes="64px" />
                </span>
              </button>
            );
          })}
          {images.length > 7 && (
            <button
              type="button"
              onClick={() => {
                setActive(6);
                setZoomOpen(true);
              }}
              aria-label={`Ver las ${images.length - 6} fotos restantes`}
              className="relative hidden h-16 w-16 shrink-0 overflow-hidden rounded-md border-2 border-brand-line sm:block"
            >
              <span className="relative block h-full w-full">
                <StoreImage src={images[6]} alt="" className="object-cover" sizes="64px" />
              </span>
              <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-sm font-semibold text-white">+{images.length - 6}</span>
            </button>
          )}
        </div>
      )}
      {zoomOpen && (
        <ZoomViewer
          images={images}
          index={active}
          onIndexChange={setActive}
          onClose={() => setZoomOpen(false)}
          alt={alt}
          footer={
            cart && (
              <ViewerAddButton
                product={cart}
                href=""
                onClose={() => setZoomOpen(false)}
                onChooseOption={() => setTimeout(() => document.getElementById("pdp-cta-sentinel")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50)}
              />
            )
          }
        />
      )}
    </div>
  );
}

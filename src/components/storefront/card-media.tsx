"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "@/components/storefront/store-link";
import { CardPhoto } from "@/components/storefront/card-photo";
import { useCart } from "@/components/storefront/cart-context";
import { ZoomViewer } from "@/components/storefront/zoom-viewer";
import { ViewerAddButton, type ViewerProduct } from "@/components/storefront/viewer-add-button";

/// Las fotos de cada producto, pedidas una sola vez y guardadas mientras la
/// página siga abierta.
const photoCache = new Map<string, Promise<string[]>>();
function loadPhotos(brandSlug: string, productId: string): Promise<string[]> {
  const key = `${brandSlug}/${productId}`;
  let pending = photoCache.get(key);
  if (!pending) {
    pending = fetch(`/api/tienda/${encodeURIComponent(brandSlug)}/fotos?id=${encodeURIComponent(productId)}`)
      .then((res) => (res.ok ? (res.json() as Promise<{ images?: string[] }>) : { images: [] }))
      .then((data) => data.images ?? [])
      .catch(() => {
        photoCache.delete(key);
        return [];
      });
    photoCache.set(key, pending);
  }
  return pending;
}

/// La foto de la tarjeta de producto en las colecciones (pedido del 2026-12-20):
/// se desliza de lado para ver las otras fotos (portada, qué incluye, escritorio…)
/// y un botón la abre a pantalla completa con zoom, sin entrar a la ficha. Las
/// fotos extra se piden la primera vez que alguien toca o pasa el mouse, así la
/// página de la colección no carga cientos de fotos que nadie va a ver.
export function CardMedia({
  productId,
  href,
  src,
  alt,
  sizes,
  cart,
  shape,
  children,
}: {
  productId: string;
  href: string;
  src: string | null;
  alt: string;
  sizes: string;
  /// Para poner «Agregar al carrito» dentro del visor de zoom.
  cart?: ViewerProduct;
  /// Forma de la foto: postal (2:3 llena el marco) o serie/surtido (4:5, tarjeta ancha).
  shape?: "postal" | "listing";
  /// Etiquetas sobre la foto (oferta, agotado).
  children?: ReactNode;
}) {
  const { brandSlug } = useCart();
  const [images, setImages] = useState<string[]>(src ? [src] : []);
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState(false);
  const started = useRef(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  function ensure() {
    if (started.current || !src) return;
    started.current = true;
    void loadPhotos(brandSlug, productId).then((all) => {
      if (all.length > 1) setImages(all[0] === src ? all : [src, ...all.filter((u) => u !== src)]);
    });
  }
  const move = (delta: number) => setIndex((i) => Math.min(images.length - 1, Math.max(0, i + delta)));

  function onTouchEnd(e: React.TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start || images.length < 2) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    swiped.current = true;
    setTimeout(() => (swiped.current = false), 350);
    move(dx < 0 ? 1 : -1);
  }

  const current = images[index] ?? src;
  return (
    <div className="group/media relative" onPointerEnter={ensure}>
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        className="relative block touch-pan-y bg-brand-accent-soft"
        onTouchStart={(e: React.TouchEvent) => {
          ensure();
          touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={onTouchEnd}
        onClickCapture={(e: React.MouseEvent) => {
          if (swiped.current) e.preventDefault();
        }}
      >
        <CardPhoto
          src={current}
          alt={alt}
          sizes={shape === "listing" ? "(min-width: 1024px) 400px, 100vw" : sizes}
          {...(shape ? { frame: shape === "postal" ? "tall" : "portrait", fit: index === 0 ? "cover" : "contain" } : {})}
        />
        {children}
      </Link>
      {src && (
        <button
          type="button"
          aria-label={`Ver ${alt} en grande`}
          onClick={() => {
            ensure();
            setViewer(true);
          }}
          className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/70"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M20 20l-4.2-4.2M11 8.5v5M8.5 11h5" />
          </svg>
        </button>
      )}
      {images.length > 1 && (
        <>
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center gap-1.5" aria-hidden="true">
            {images.slice(0, 8).map((_, i) => (
              <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === index ? "bg-white shadow" : "bg-white/50"}`} />
            ))}
          </div>
          <button type="button" aria-label="Foto anterior" onClick={() => move(-1)} disabled={index === 0} className="absolute left-1.5 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-lg text-brand-ink opacity-0 shadow transition group-hover/media:opacity-100 disabled:hidden sm:flex">
            ‹
          </button>
          <button type="button" aria-label="Foto siguiente" onClick={() => move(1)} disabled={index === images.length - 1} className="absolute right-1.5 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-lg text-brand-ink opacity-0 shadow transition group-hover/media:opacity-100 disabled:hidden sm:flex">
            ›
          </button>
        </>
      )}
      {viewer && images.length > 0 && <ZoomViewer images={images} index={Math.min(index, images.length - 1)} onIndexChange={setIndex} onClose={() => setViewer(false)} alt={alt} footer={cart && <ViewerAddButton product={cart} href={href} onClose={() => setViewer(false)} />} />}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/components/storefront/store-link";
import { StoreImage } from "@/components/storefront/store-image";

export type HeroSlide = {
  imageUrl: string;
  title: string;
  text: string;
  buttonText: string;
  /// Ya resuelto con el prefijo de la tienda.
  href: string | null;
};

/// Banner: una diapositiva sin texto ni botón es una imagen horizontal 16:9 con
/// el texto y el botón ya dentro de la imagen; toda la imagen es el link. El
/// título no se pinta: solo sirve de texto alternativo (alt).
export function isBannerSlide(slide: HeroSlide): boolean {
  return !slide.text.trim() && !slide.buttonText.trim();
}

/// Carrusel de portada: imágenes verticales 4:5 que dejan libre el 30% de
/// abajo; ahí va, sobre el fondo de la tienda, el título, el texto y el botón
/// (en HTML, no dentro de la foto). Se desliza con el dedo (scroll-snap), pasa
/// solo cada 6 s (salvo con «reducir movimiento») y muestra «1 / 3» y puntos.
/// Pedido del 2026-12-19, inspirado en Astral Ancestral.
export function HeroSlides({ slides, background, textColor }: { slides: HeroSlide[]; background: string; textColor: string }) {
  const wide = slides.length > 0 && slides.every(isBannerSlide);
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const paused = useRef(false);

  function goTo(i: number) {
    const box = scroller.current;
    if (!box) return;
    box.scrollTo({ left: i * box.clientWidth, behavior: "smooth" });
  }

  useEffect(() => {
    if (slides.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      const box = scroller.current;
      if (!box || paused.current) return;
      const next = (Math.round(box.scrollLeft / box.clientWidth) + 1) % slides.length;
      box.scrollTo({ left: next * box.clientWidth, behavior: "smooth" });
    }, wide ? 5500 : 6000);
    return () => clearInterval(id);
  }, [slides.length, wide]);

  if (slides.length === 0) return null;
  return (
    <section aria-roledescription="carrusel" aria-label="Portada" className={`mx-auto w-full ${wide ? "max-w-[1440px]" : "max-w-[640px]"}`}>
      <div className="relative">
        <div
          ref={scroller}
          onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          onPointerDown={() => (paused.current = true)}
          onPointerUp={() => setTimeout(() => (paused.current = false), 4000)}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, i) =>
            isBannerSlide(slide) ? (
              <div key={i} className="relative aspect-[16/9] w-full shrink-0 snap-center" aria-roledescription="diapositiva" aria-label={`${i + 1} de ${slides.length}`}>
                {slide.href ? (
                  <Link href={slide.href} className="absolute inset-0 block">
                    <StoreImage src={slide.imageUrl} alt={slide.title || `Banner ${i + 1}`} className="object-cover" sizes="(min-width: 1440px) 1440px, 100vw" priority={i === 0} />
                  </Link>
                ) : (
                  <StoreImage src={slide.imageUrl} alt={slide.title || `Banner ${i + 1}`} className="object-cover" sizes="(min-width: 1440px) 1440px, 100vw" priority={i === 0} />
                )}
              </div>
            ) : (
            <div key={i} className="relative aspect-[4/5] w-full shrink-0 snap-center" aria-roledescription="diapositiva" aria-label={`${i + 1} de ${slides.length}`}>
              <StoreImage src={slide.imageUrl} alt={slide.title} className="object-cover" sizes="(min-width: 640px) 640px, 100vw" priority={i === 0} />
              <div className="absolute inset-x-0 bottom-0 flex h-[30%] flex-col justify-center px-5 py-2 text-left" style={{ backgroundColor: `color-mix(in srgb, ${background} 94%, transparent)`, color: textColor }}>
                <h2 className="font-display text-2xl font-semibold leading-tight sm:text-3xl">{slide.title}</h2>
                {slide.text && <p className="mt-1 line-clamp-2 text-sm leading-snug opacity-90 sm:text-base">{slide.text}</p>}
                {slide.buttonText && slide.href && (
                  <Link href={slide.href} className="mt-2.5 inline-block self-start rounded-full bg-brand-button px-6 py-2 text-sm font-bold tracking-wide text-brand-button-text hover:opacity-90">
                    {slide.buttonText}
                  </Link>
                )}
              </div>
            </div>
            ),
          )}
        </div>
        {wide && slides.length > 1 && (
          <>
            <button type="button" onClick={() => goTo((index - 1 + slides.length) % slides.length)} aria-label="Banner anterior" className="absolute left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-xl text-brand-ink shadow hover:bg-white md:flex">‹</button>
            <button type="button" onClick={() => goTo((index + 1) % slides.length)} aria-label="Banner siguiente" className="absolute right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-xl text-brand-ink shadow hover:bg-white md:flex">›</button>
          </>
        )}
        {!wide && slides.length > 1 && (
          <span className="pointer-events-none absolute right-3 top-3 rounded-full px-3 py-1 text-xs font-bold tabular-nums" style={{ backgroundColor: `color-mix(in srgb, ${background} 90%, transparent)`, color: textColor }}>
            {index + 1} / {slides.length}
          </span>
        )}
      </div>
      {slides.length > 1 && (
        <div className="flex items-center justify-center gap-2 py-3">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Ir a la imagen ${i + 1}`}
              aria-current={i === index}
              className="flex h-6 w-6 items-center justify-center"
            >
              <span className={`block h-2.5 w-2.5 rounded-full border-[1.5px] border-brand-ink ${i === index ? "bg-brand-ink" : ""}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/// Fila que se desliza de lado, sin la barra gris del navegador: una línea fina con el color de la marca
/// que muestra cuánto falta, y flechas redondas para quien usa mouse (en el celular se desliza con el dedo).
export function ScrollRow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState({ width: 100, left: 0, scrollable: false, atStart: true, atEnd: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 2) return setThumb({ width: 100, left: 0, scrollable: false, atStart: true, atEnd: true });
    const width = Math.max(12, (el.clientWidth / el.scrollWidth) * 100);
    const left = (el.scrollLeft / max) * (100 - width);
    setThumb({ width, left, scrollable: true, atStart: el.scrollLeft <= 2, atEnd: el.scrollLeft >= max - 2 });
  }, []);

  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update]);

  const go = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: "smooth" });
  const arrow = "absolute top-[38%] hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-brand-line bg-brand-surface text-brand-ink shadow-md hover:bg-brand-accent-soft sm:flex";

  return (
    <div className="relative">
      <div ref={ref} onScroll={update} className={`${className} [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
        {children}
      </div>
      {thumb.scrollable && (
        <>
          {!thumb.atStart && (
            <button type="button" onClick={() => go(-1)} aria-label="Ver anteriores" className={`${arrow} left-2`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" /></svg>
            </button>
          )}
          {!thumb.atEnd && (
            <button type="button" onClick={() => go(1)} aria-label="Ver más" className={`${arrow} right-2`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9.5 5.5L16 12l-6.5 6.5" /></svg>
            </button>
          )}
          <div className="mx-auto mt-1 h-[3px] w-24 overflow-hidden rounded-full bg-brand-line/60" aria-hidden="true">
            <div className="h-full rounded-full bg-brand-accent transition-[margin] duration-100" style={{ width: `${thumb.width}%`, marginLeft: `${thumb.left}%` }} />
          </div>
        </>
      )}
    </div>
  );
}

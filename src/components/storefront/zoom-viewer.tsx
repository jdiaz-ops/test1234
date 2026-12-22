"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { clamp, clampPan, distance, DOUBLE_TAP_SCALE, MAX_SCALE, midpoint, MIN_SCALE, zoomAround } from "@/lib/zoom-math";

type View = { scale: number; tx: number; ty: number };
const FIT: View = { scale: 1, tx: 0, ty: 0 };

/// Visor de fotos a pantalla completa para el celular (pedido del 2026-12-20):
/// se abre con un toque y ahí mismo se acerca con dos dedos o tocando dos
/// veces, se mueve con un dedo, se pasa de foto deslizando (sin zoom) o con
/// las miniaturas, y se cierra deslizando hacia abajo, con la X o con Esc.
export function ZoomViewer({
  images,
  index,
  onIndexChange,
  onClose,
  alt,
  footer,
}: {
  images: string[];
  index: number;
  onIndexChange: (next: number) => void;
  onClose: () => void;
  alt: string;
  /// Algo fijo abajo, como el botón de agregar al carrito.
  footer?: ReactNode;
}) {
  const [view, setView] = useState<View>(FIT);
  const [touching, setTouching] = useState(false);
  // El visor vive en el <body>, fuera de los colores de la tienda: se copian de donde se abrió.
  const probe = useRef<HTMLSpanElement>(null);
  const [brandVars, setBrandVars] = useState<CSSProperties>({});
  useEffect(() => {
    if (!probe.current) return;
    const computed = getComputedStyle(probe.current);
    const vars: Record<string, string> = {};
    for (const name of ["--brand-button", "--brand-button-text", "--brand-accent", "--brand-bg", "--brand-ink"]) {
      const value = computed.getPropertyValue(name).trim();
      if (value) vars[name] = value;
    }
    setBrandVars(vars as CSSProperties);
  }, []);
  const viewRef = useRef<View>(FIT);
  const stage = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; view: View; mid: { x: number; y: number } } | null>(null);
  const drag = useRef<{ x: number; y: number; view: View; at: number; moved: boolean } | null>(null);
  const lastTap = useRef({ at: 0, x: 0, y: 0 });

  const apply = useCallback((next: View) => {
    viewRef.current = next;
    setView(next);
  }, []);
  const sizes = () => {
    const box = stage.current?.getBoundingClientRect();
    return { box: { w: box?.width ?? 0, h: box?.height ?? 0 }, image: { w: img.current?.offsetWidth ?? 0, h: img.current?.offsetHeight ?? 0 } };
  };
  const place = useCallback(
    (scale: number, tx: number, ty: number) => {
      const { box, image } = sizes();
      apply({ scale, ...clampPan(scale, tx, ty, image, box) });
    },
    [apply],
  );
  // Punto de un evento relativo al centro del cuadro.
  const rel = (clientX: number, clientY: number) => {
    const rect = stage.current!.getBoundingClientRect();
    return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 };
  };

  const go = useCallback(
    (delta: number) => {
      apply(FIT);
      onIndexChange((index + delta + images.length) % images.length);
    },
    [apply, images.length, index, onIndexChange],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && images.length > 1) go(1);
      else if (e.key === "ArrowLeft" && images.length > 1) go(-1);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [go, images.length, onClose]);

  function onPointerDown(e: React.PointerEvent) {
    // Un botón dentro del cuadro (flechas, +/−) recibe su clic: sin esto el cuadro «captura» el puntero y el clic se pierde.
    if ((e.target as HTMLElement).closest("button")) return;
    stage.current?.setPointerCapture(e.pointerId);
    setTouching(true);
    pointers.current.set(e.pointerId, rel(e.clientX, e.clientY));
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: distance(a, b), view: viewRef.current, mid: midpoint(a, b) };
      drag.current = null;
    } else if (pointers.current.size === 1) {
      drag.current = { x: e.clientX, y: e.clientY, view: viewRef.current, at: Date.now(), moved: false };
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, rel(e.clientX, e.clientY));
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const start = pinch.current;
      const mid = midpoint(a, b);
      const scale = clamp(start.view.scale * (distance(a, b) / start.dist), MIN_SCALE, MAX_SCALE);
      // El punto entre los dedos al empezar sigue bajo los dedos, aunque se muevan.
      const cx = (start.mid.x - start.view.tx) / start.view.scale;
      const cy = (start.mid.y - start.view.ty) / start.view.scale;
      place(scale, mid.x - cx * scale, mid.y - cy * scale);
      return;
    }
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 8) d.moved = true;
    if (d.view.scale > 1) place(d.view.scale, d.view.tx + dx, d.view.ty + dy);
  }

  function onPointerUp(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    const wasPinch = pinch.current != null;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) setTouching(false);
    if (pointers.current.size < 2) pinch.current = null;
    if (wasPinch) {
      drag.current = null;
      if (viewRef.current.scale < 1.05) apply(FIT);
      return;
    }
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const now = Date.now();
    if (!d.moved && now - d.at < 300) {
      // Con mouse, un clic acerca (o aleja) donde se hizo clic.
      if (e.pointerType === "mouse") {
        const cur = viewRef.current;
        if (cur.scale > 1.05) apply(FIT);
        else {
          const z = zoomAround(rel(e.clientX, e.clientY), cur, DOUBLE_TAP_SCALE);
          place(z.scale, z.tx, z.ty);
        }
        return;
      }
      // Un toque; dos seguidos y cerca: acerca o aleja.
      const last = lastTap.current;
      if (now - last.at < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40) {
        lastTap.current = { at: 0, x: 0, y: 0 };
        const cur = viewRef.current;
        if (cur.scale > 1.05) apply(FIT);
        else {
          const z = zoomAround(rel(e.clientX, e.clientY), cur, DOUBLE_TAP_SCALE);
          place(z.scale, z.tx, z.ty);
        }
      } else {
        lastTap.current = { at: now, x: e.clientX, y: e.clientY };
      }
      return;
    }
    if (d.view.scale > 1.05) return; // con zoom, mover es mover la foto
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3 && images.length > 1) go(dx < 0 ? 1 : -1);
    else if (dy > 110 && Math.abs(dy) > Math.abs(dx) * 1.3) onClose();
  }

  function onWheel(e: React.WheelEvent) {
    const cur = viewRef.current;
    const z = zoomAround(rel(e.clientX, e.clientY), cur, cur.scale * Math.exp(-e.deltaY * 0.002));
    if (z.scale <= 1.02) apply(FIT);
    else place(z.scale, z.tx, z.ty);
  }

  const zoomed = view.scale > 1.05;
  // En el body, para que ninguna tarjeta o carrusel con transformaciones lo recorte.
  return (
    <>
      <span ref={probe} hidden />
      {createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-[#efe6cf] text-[#3f4c22] lg:flex-row lg:items-center lg:justify-center" style={brandVars} role="dialog" aria-modal="true" aria-label={alt}>
      <div className="flex min-h-0 flex-1 flex-col lg:h-full lg:w-[calc((100vh-7rem)*0.8)] lg:flex-none">
      <div className="flex items-center justify-between px-4 py-3 text-[#3f4c22]">
        <span className="text-sm tabular-nums">
          {index + 1} / {images.length}
        </span>
        <button type="button" onClick={onClose} className="rounded-full bg-[#3f4c22]/12 px-4 py-1.5 text-sm font-medium hover:bg-[#3f4c22]/20" aria-label="Cerrar">
          Cerrar ✕
        </button>
      </div>
      <div
        ref={stage}
        className="relative flex min-h-0 flex-1 select-none items-center justify-center overflow-hidden"
        style={{ touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- foto a tamaño completo para el zoom */}
        <img
          ref={img}
          key={images[index]}
          src={images[index]}
          alt={alt}
          draggable={false}
          className={`max-h-full max-w-full object-contain drop-shadow-[0_8px_20px_rgba(0,0,0,0.25)] ${zoomed ? "cursor-grab" : "cursor-zoom-in"}`}
          style={{ transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`, transition: touching ? "none" : "transform 160ms ease-out" }}
        />
        <div className="absolute bottom-3 right-3 z-10 hidden items-center gap-1 rounded-full bg-[#3f4c22]/15 p-1 text-[#3f4c22] sm:flex">
          <button type="button" aria-label="Alejar" onClick={() => { const z = zoomAround({ x: 0, y: 0 }, viewRef.current, viewRef.current.scale / 1.5); if (z.scale <= 1.02) apply(FIT); else place(z.scale, z.tx, z.ty); }} className="h-8 w-8 rounded-full text-lg leading-none hover:bg-[#3f4c22]/20">−</button>
          <button type="button" aria-label="Acercar" onClick={() => { const z = zoomAround({ x: 0, y: 0 }, viewRef.current, viewRef.current.scale * 1.5); place(z.scale, z.tx, z.ty); }} className="h-8 w-8 rounded-full text-lg leading-none hover:bg-[#3f4c22]/20">+</button>
        </div>
        {images.length > 1 && !zoomed && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Foto anterior" className="absolute left-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-[#3f4c22]/15 px-3 py-2 text-xl text-[#3f4c22] hover:bg-[#3f4c22]/25 sm:block">
              ‹
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Foto siguiente" className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-[#3f4c22]/15 px-3 py-2 text-xl text-[#3f4c22] hover:bg-[#3f4c22]/25 sm:block">
              ›
            </button>
          </>
        )}
      </div>
      <p className="hidden px-4 pb-3 pt-2 text-center text-[11px] text-[#3f4c22]/60 lg:block">{zoomed ? "Arrastra para mover · clic o rueda para alejar" : "Clic en la foto o rueda del mouse para acercar · flechas del teclado para cambiar de foto"}</p>
      </div>
      {/* Computador: la compra a la derecha, junto a la foto grande. Celular: abajo, como siempre. */}
      <div className="flex flex-col lg:w-[400px] lg:shrink-0 lg:h-full lg:justify-start lg:gap-4 lg:overflow-y-auto lg:p-4 lg:pl-2 lg:pt-16">
      {footer && <div className="px-4 pt-2 lg:rounded-xl lg:p-0 lg:[&>*]:rounded-xl lg:[&>*]:p-5">{footer}</div>}
      <p className="px-4 pb-1 pt-2 text-center text-[11px] text-[#3f4c22]/60 lg:hidden">{zoomed ? "Arrastra para mover · toca dos veces para alejar" : "Pellizca o toca dos veces para acercar · desliza para ver más"}</p>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-3 pb-4 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible lg:px-0 lg:pb-0 [&::-webkit-scrollbar]:hidden">
          {images.map((url, i) => (
            <button
              key={url + i}
              type="button"
              onClick={() => {
                apply(FIT);
                onIndexChange(i);
              }}
              aria-label={`Ver la foto ${i + 1}`}
              className={`h-12 w-12 shrink-0 overflow-hidden lg:h-16 lg:w-16 rounded-md border-2 ${i === index ? "border-[#3f4c22]" : "border-[#3f4c22]/20 opacity-70"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura del visor */}
              <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />
            </button>
          ))}
        </div>
      )}
      </div>
    </div>,
    document.body,
      )}
    </>
  );
}

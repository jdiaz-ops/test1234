"use client";

import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/storefront/cart-context";
import { copFormat } from "@/lib/pack-pricing";
import { WHOLESALE_FREE_SHIPPING_FROM, WHOLESALE_MIN_POSTALES, WHOLESALE_TIERS } from "@/lib/wholesale-pricing";

/// Los hitos del pedido mayorista, en el orden en que se van alcanzando (con el precio de $2.500 el envío
/// gratis llega a las 60 postales, antes del segundo precio). `at` es en postales, solo para dibujar el avance.
const MILESTONES = [
  { at: WHOLESALE_MIN_POSTALES, label: `${WHOLESALE_MIN_POSTALES}`, sub: "mínimo" },
  { at: Math.ceil(WHOLESALE_FREE_SHIPPING_FROM / WHOLESALE_TIERS[0].unit), label: copFormat(WHOLESALE_FREE_SHIPPING_FROM), sub: "envío gratis" },
  { at: WHOLESALE_TIERS[1].from, label: `${WHOLESALE_TIERS[1].from}`, sub: copFormat(WHOLESALE_TIERS[1].unit) },
  { at: WHOLESALE_TIERS[2].from, label: `${WHOLESALE_TIERS[2].from}`, sub: copFormat(WHOLESALE_TIERS[2].unit) },
];
const POS = [20, 40, 60, 80]; // % de la línea donde se dibuja cada hito

/// El widget «Mi pedido» de la página de mayoristas (pedido del 2026-12-22): cerrado es un círculo con el avance
/// y las postales que llevas; en computador, al pasar el mouse, se estira en una pastilla con el total; al tocarlo
/// abre el panel con la escala. Se abre solo unos segundos al alcanzar una meta y se cierra con un toque.
export function WholesaleOrderBar() {
  const { wholesale, openDrawer } = useCart();
  const total = wholesale?.totalPostales ?? 0;
  const subtotal = wholesale?.subtotal ?? 0;
  const freeShip = subtotal >= WHOLESALE_FREE_SHIPPING_FROM;
  const [open, setOpen] = useState(false);

  const reached = [total >= MILESTONES[0].at, freeShip, total >= MILESTONES[2].at, total >= MILESTONES[3].at];
  const reachedCount = reached.filter(Boolean).length;

  // Se abre solo, unos segundos, cuando se alcanza una meta nueva (no al cargar la página).
  const previous = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (previous.current !== null && reachedCount > previous.current) {
      setOpen(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setOpen(false), 6000);
    }
    previous.current = reachedCount;
  }, [reachedCount]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function toggle() {
    if (timer.current) clearTimeout(timer.current);
    setOpen((o) => !o);
  }

  // Avance dibujado: tramo a tramo entre hitos.
  let percent = 0;
  const points = [{ at: 0, pos: 0 }, ...MILESTONES.map((m, i) => ({ at: m.at, pos: POS[i] })), { at: MILESTONES[3].at + 36, pos: 100 }];
  for (let i = 1; i < points.length; i++) {
    if (total >= points[i].at) percent = points[i].pos;
    else {
      percent = points[i - 1].pos + ((total - points[i - 1].at) / (points[i].at - points[i - 1].at)) * (points[i].pos - points[i - 1].pos);
      break;
    }
  }
  percent = Math.max(0, Math.min(100, percent));

  const meets = wholesale?.meetsMinimum ?? false;
  const messages: string[] = [];
  if (total === 0) messages.push(`Pedido mínimo: ${WHOLESALE_MIN_POSTALES} postales (${copFormat(WHOLESALE_MIN_POSTALES * WHOLESALE_TIERS[0].unit)}). Con 6 paquetes de 6 o un surtido ya puedes pagar.`);
  else if (!meets) messages.push(`Te ${wholesale!.missingToMinimum === 1 ? "falta" : "faltan"} ${wholesale!.missingToMinimum} postales para poder pagar.`);
  else {
    messages.push("✔ Pedido mínimo cumplido");
    messages.push(freeShip ? "✔ Tu envío es gratis" : `→ ${copFormat(WHOLESALE_FREE_SHIPPING_FROM - subtotal)} más: envío gratis`);
    messages.push(wholesale!.next ? `→ ${wholesale!.next.missing} postales más: ${copFormat(wholesale!.next.unit)} c/u` : `✔ Ya tienes el mejor precio (${copFormat(wholesale!.unit)} c/u)`);
  }

  return (
    <div className="fixed bottom-[76px] right-3 z-30 flex flex-col items-end gap-2 sm:bottom-5 sm:right-5" aria-live="polite">
      {open && (
        <div role="dialog" aria-label="Mi pedido" className="w-[min(300px,calc(100vw-24px))] rounded-2xl border border-brand-line bg-brand-surface p-4 shadow-[0_12px_30px_rgba(0,0,0,0.25)]">
          <div className="flex items-center justify-between">
            <p className="font-display text-base font-semibold text-brand-ink">Mi pedido</p>
            <button type="button" onClick={toggle} aria-label="Cerrar" className="flex h-7 w-7 items-center justify-center rounded-full border border-brand-line text-sm text-brand-ink hover:bg-brand-accent-soft">×</button>
          </div>
          <p className="mt-1 flex justify-between text-sm text-brand-ink">
            <span>{total} postales</span>
            <strong>{copFormat(subtotal)}</strong>
          </p>
          <div className="relative mx-1 mb-9 mt-5 h-2 rounded-full bg-brand-line" aria-hidden="true">
            <div className="absolute inset-y-0 left-0 rounded-full bg-brand-accent transition-[width] duration-300" style={{ width: `${percent}%` }} />
            {MILESTONES.map((m, i) => (
              <div key={m.sub + m.label} className="absolute -top-1 flex -translate-x-1/2 flex-col items-center" style={{ left: `${POS[i]}%` }}>
                <span className={`h-4 w-4 rounded-full border-2 ${reached[i] ? "border-brand-accent bg-brand-accent" : "border-brand-line bg-brand-surface"}`} />
                <span className="mt-1 text-center text-[10px] leading-tight text-brand-ink-soft">
                  <span className="block font-semibold text-brand-ink">{m.label}</span>
                  {m.sub}
                </span>
              </div>
            ))}
          </div>
          <div className="space-y-0.5 text-sm text-brand-ink">
            {messages.map((m) => (
              <p key={m}>{m}</p>
            ))}
          </div>
          {total > 0 && (
            <button type="button" onClick={() => { setOpen(false); openDrawer(); }} className="mt-3 w-full rounded-full bg-brand-button px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-brand-button-text hover:opacity-90">
              Ver pedido y pagar
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={`Mi pedido: ${total} postales`}
        className="group flex items-center gap-0 rounded-full border border-brand-line bg-brand-surface p-1 shadow-[0_8px_22px_rgba(0,0,0,0.25)] transition-[gap,padding] duration-200 hover:gap-2 hover:pr-3"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: `conic-gradient(var(--brand-accent) ${percent}%, var(--brand-line) 0)` }}>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-surface text-xs font-bold text-brand-ink">{total}</span>
        </span>
        <span className="hidden max-w-0 overflow-hidden whitespace-nowrap text-left text-xs leading-tight text-brand-ink opacity-0 transition-all duration-200 group-hover:max-w-[180px] group-hover:opacity-100 [@media(hover:hover)]:block">
          <strong className="block text-sm">Mi pedido · {copFormat(subtotal)}</strong>
          Toca para ver el avance
        </span>
      </button>
    </div>
  );
}

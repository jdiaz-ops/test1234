"use client";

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

/// La barra fija «Mi pedido» de la página de mayoristas (pedido del 2026-12-22): siempre dice cuánto llevas,
/// cuánto pagas y qué te falta para el mínimo, el envío gratis y el siguiente precio.
export function WholesaleOrderBar() {
  const { wholesale, openDrawer } = useCart();
  const total = wholesale?.totalPostales ?? 0;
  const subtotal = wholesale?.subtotal ?? 0;
  const freeShip = subtotal >= WHOLESALE_FREE_SHIPPING_FROM;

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
  const reached = [total >= MILESTONES[0].at, freeShip, total >= MILESTONES[2].at, total >= MILESTONES[3].at];

  let main: string;
  let next: string;
  if (total === 0) {
    main = `Tu pedido: pedido mínimo de ${WHOLESALE_MIN_POSTALES} postales`;
    next = `Con 6 paquetes de 6 o un surtido ya puedes pagar (${copFormat(WHOLESALE_MIN_POSTALES * WHOLESALE_TIERS[0].unit)}).`;
  } else if (!wholesale!.meetsMinimum) {
    main = `${total} postales · ${copFormat(subtotal)}`;
    next = `Te ${wholesale!.missingToMinimum === 1 ? "falta" : "faltan"} ${wholesale!.missingToMinimum} postales para poder pagar.`;
  } else {
    main = `${total} postales · ${copFormat(subtotal)}`;
    const parts = [
      freeShip ? "Tu envío es gratis" : `te faltan ${copFormat(WHOLESALE_FREE_SHIPPING_FROM - subtotal)} para envío gratis`,
      wholesale!.next ? `${wholesale!.next.missing} postales más para ${copFormat(wholesale!.next.unit)} c/u` : `ya tienes el mejor precio (${copFormat(wholesale!.unit)} c/u)`,
    ];
    next = parts.join(" · ");
    next = next.charAt(0).toUpperCase() + next.slice(1);
  }

  return (
    <div className="pointer-events-none sticky bottom-[72px] z-30 px-2 pb-2 sm:bottom-2 sm:px-6" aria-live="polite">
      <div className="pointer-events-auto mx-auto max-w-4xl rounded-2xl border border-brand-line bg-brand-surface px-4 pb-3 pt-2 shadow-[0_-6px_20px_rgba(0,0,0,0.18)]">
        <div className="relative mx-1 mb-9 mt-5 h-2 rounded-full bg-brand-line" aria-hidden="true">
          <div className="absolute inset-y-0 left-0 rounded-full bg-brand-accent transition-[width] duration-300" style={{ width: `${percent}%` }} />
          {MILESTONES.map((m, i) => (
            <div key={m.sub + m.label} className="absolute -top-1 flex -translate-x-1/2 flex-col items-center" style={{ left: `${POS[i]}%` }}>
              <span className={`h-4 w-4 rounded-full border-2 ${reached[i] ? "border-brand-accent bg-brand-accent" : "border-brand-line bg-brand-surface"}`} />
              <span className="mt-1 text-center text-[10px] leading-tight text-brand-ink-soft sm:text-xs">
                <span className="block font-semibold text-brand-ink">{m.label}</span>
                {m.sub}
              </span>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-brand-ink">{main}</p>
            <p className="text-xs text-brand-ink-soft sm:text-sm">{next}</p>
          </div>
          {total > 0 && (
            <button type="button" onClick={openDrawer} className="shrink-0 rounded-full bg-brand-button px-4 py-2 text-xs font-bold uppercase tracking-wide text-brand-button-text hover:opacity-90">
              Ver pedido
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

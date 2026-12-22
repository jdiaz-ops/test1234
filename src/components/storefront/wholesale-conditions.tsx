"use client";

import { useEffect, useState } from "react";
import {
  WHOLESALE_FREE_SHIPPING_FROM,
  WHOLESALE_MIN_POSTALES,
  WHOLESALE_PACK_SIZE,
  WHOLESALE_TIERS,
} from "@/lib/wholesale-pricing";

/// «Condiciones» de mayoristas: una ventana (en el celular sube desde abajo; en el computador va al centro) con lo
/// que todo mayorista pregunta. La abre un botón de la barra de abajo del celular y del menú del computador, sin
/// cambiar de página. Pedido del 2026-12-22.
const EVENT = "wholesale-conditions:open";

export function openWholesaleConditions() {
  window.dispatchEvent(new Event(EVENT));
}

const money = (n: number) => `$${n.toLocaleString("es-CO")}`;

/// El botón «Condiciones» del menú del computador.
export function WholesaleConditionsLink({ className }: { className?: string }) {
  return (
    <button type="button" onClick={openWholesaleConditions} className={className}>
      Condiciones
    </button>
  );
}

export function WholesaleConditionsDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  const close = () => setOpen(false);

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="cond-mayoristas-titulo">
      <button type="button" aria-label="Cerrar" onClick={close} className="absolute inset-0 bg-black/45 cursor-default" />
      <div className="relative w-full sm:w-[26rem] max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-brand-bg text-brand-ink shadow-2xl px-5 pt-3 pb-6 sm:px-6 sm:pt-6">
        <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-brand-line sm:hidden" />
        <button
          type="button"
          onClick={close}
          aria-label="Cerrar"
          className="absolute top-3 right-3 sm:top-4 sm:right-4 flex h-8 w-8 items-center justify-center rounded-full bg-brand-surface text-brand-ink-soft hover:text-brand-ink"
        >
          ✕
        </button>
        <h2 id="cond-mayoristas-titulo" className="pr-10 text-lg font-semibold text-brand-ink">
          Condiciones para mayoristas
        </h2>
        <ul className="mt-4 space-y-4 text-sm">
          <li>
            <p className="font-semibold">Desde {WHOLESALE_MIN_POSTALES} postales</p>
            <p className="text-brand-ink-soft">
              Postales sueltas en paquetes de {WHOLESALE_PACK_SIZE} del mismo diseño; colecciones enteras de {WHOLESALE_MIN_POSTALES}.
            </p>
          </li>
          <li>
            <p className="font-semibold">Mientras más llevas, menos pagas</p>
            <p className="text-brand-ink-soft">
              {WHOLESALE_TIERS.map((t, i) => (
                <span key={t.from}>
                  {i > 0 && " · "}
                  <b className="text-brand-accent">{t.from}{i === WHOLESALE_TIERS.length - 1 ? "+" : ""}</b> {money(t.unit)}
                </span>
              ))}{" "}
              por postal
            </p>
          </li>
          <li>
            <p className="font-semibold">Envío gratis desde {money(WHOLESALE_FREE_SHIPPING_FROM)}</p>
            <p className="text-brand-ink-soft">Y con número de guía para seguir tu pedido.</p>
          </li>
          <li>
            <p className="font-semibold">Pagas con tarjeta, PSE o Nequi</p>
            <p className="text-brand-ink-soft">Seguro, desde la misma tienda.</p>
          </li>
        </ul>
        <button type="button" onClick={close} className="mt-6 w-full rounded-full bg-brand-ink py-2.5 text-sm font-semibold text-brand-bg">
          Entendido
        </button>
      </div>
    </div>
  );
}

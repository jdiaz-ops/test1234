import { copFormat } from "@/lib/pack-pricing";
import { WHOLESALE_FREE_SHIPPING_FROM, WHOLESALE_MIN_POSTALES, WHOLESALE_TIERS, type WholesaleQuote } from "@/lib/wholesale-pricing";

/// El resumen del pedido mayorista: cuántas postales lleva, a cuánto sale cada una y cuánto le
/// falta para el siguiente precio (o para el pedido mínimo).
export function WholesaleProgress({ quote }: { quote: WholesaleQuote }) {
  if (quote.totalPostales === 0) return null;
  const top = WHOLESALE_TIERS[WHOLESALE_TIERS.length - 1].from;
  const percent = Math.min(100, Math.round((quote.totalPostales / (quote.next ? quote.totalPostales + quote.next.missing : top)) * 100));
  return (
    <div className="rounded-lg border border-brand-line bg-brand-accent-soft p-3 text-sm" role="status">
      <p className="font-semibold text-brand-ink">
        {quote.totalPostales} postales · {quote.meetsMinimum ? `${copFormat(quote.unit)} cada una` : "pedido mayorista"}
      </p>
      {!quote.meetsMinimum ? (
        <p className="mt-1 text-brand-ink">
          El pedido mínimo es de {WHOLESALE_MIN_POSTALES} postales. Te {quote.missingToMinimum === 1 ? "falta" : "faltan"} <strong>{quote.missingToMinimum}</strong> para poder pagar.
        </p>
      ) : quote.next ? (
        <p className="mt-1 text-brand-ink">
          Te {quote.next.missing === 1 ? "falta" : "faltan"} <strong>{quote.next.missing}</strong> postales para pagar <strong>{copFormat(quote.next.unit)}</strong> cada una.
        </p>
      ) : (
        <p className="mt-1 text-brand-ink">Ya tienes el mejor precio: {copFormat(quote.unit)} cada postal.</p>
      )}
      {quote.meetsMinimum && (
        <p className="mt-1 text-xs text-brand-ink-soft">
          {quote.subtotal >= WHOLESALE_FREE_SHIPPING_FROM ? "Tu envío es gratis." : `Envío gratis desde ${copFormat(WHOLESALE_FREE_SHIPPING_FROM)}: te faltan ${copFormat(WHOLESALE_FREE_SHIPPING_FROM - quote.subtotal)}.`}
        </p>
      )}
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand-line" aria-hidden="true">
        <div className="h-full rounded-full bg-brand-accent" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

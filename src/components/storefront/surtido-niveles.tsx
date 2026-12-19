import type { CardProduct } from "@/components/storefront/product-card";
import { copFormat, packQuote } from "@/lib/pack-pricing";

/// Los niveles del surtido mayorista, arriba de la colección Mayoristas: el
/// pedido es autoservicio por la web, así que el precio por postal de cada
/// nivel se ve de entrada. Sale de las opciones del primer surtido de la
/// colección (productos con Tipo «Mayoristas»); si no hay, no pinta nada.
export function SurtidoNiveles({ products }: { products: CardProduct[] }) {
  const pack = products.find((p) => p.attributes?.Tipo === "Mayoristas" && (p.variants?.length ?? 0) >= 2);
  if (!pack?.variants) return null;
  const options = pack.variants
    .filter((v) => v.option1Value)
    .map((v) => ({ value: v.option1Value as string, price: v.price ?? pack.price }));
  const quotes = options.map((o) => ({ option: o, quote: packQuote(o, options) })).filter((x) => x.quote);
  if (quotes.length < 2) return null;
  return (
    <section aria-label="Niveles del surtido mayorista" className="mb-6 rounded-md bg-brand-accent-soft px-4 py-4 text-brand-ink">
      <p className="text-sm font-semibold">Para hoteles, hostales y tiendas. Compra directo aquí.</p>
      <ul className="mt-3 grid grid-cols-3 gap-2 text-center">
        {quotes.map(({ option, quote }) => (
          <li key={option.value}>
            <span className="block text-xl font-semibold leading-none">{quote!.units}</span>
            <span className="block text-xs text-brand-ink-soft">postales</span>
            <span className="mt-1 block text-sm font-semibold">{copFormat(quote!.unit)} c/u</span>
            {quote!.discountPercent > 0 && <span className="block text-xs font-semibold text-green-700">{quote!.discountPercent}% menos</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

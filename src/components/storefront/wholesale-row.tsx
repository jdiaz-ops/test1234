import Link from "@/components/storefront/store-link";
import { ScrollRow } from "@/components/storefront/scroll-row";

export type WholesaleRowCard = { key: string; imageUrl: string | null; title: string; price: string };

/// Una fila que se desliza de lado (como «Una colección, una pared» de la tienda): tarjetas de colecciones
/// enteras o de paquetes de 6, y al final un recuadro que lleva a verlas todas.
export function WholesaleRow({ title, text, cards, href, endLabel, contain = false }: { title: string; text: string; cards: WholesaleRowCard[]; href: string; endLabel: string; contain?: boolean }) {
  if (cards.length === 0) return null;
  return (
    <section className="mx-auto max-w-[1600px] px-4 pt-10 sm:px-8">
      <h2 className="font-display text-xl font-semibold text-brand-ink sm:text-2xl">{title}</h2>
      <p className="mb-4 text-sm text-brand-ink-soft">{text}</p>
      <ScrollRow className="flex gap-3 overflow-x-auto">
        {cards.map((c) => (
          <Link key={c.key} href={href} className="block w-36 shrink-0 sm:w-44">
            <div className="aspect-[2/3] overflow-hidden rounded-md border border-brand-line bg-brand-accent-soft">
              {c.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- foto de la postal o del surtido
                <img src={c.imageUrl} alt={c.title} loading="lazy" className={`h-full w-full ${contain ? "object-contain" : "object-cover"}`} />
              )}
            </div>
            <p className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug text-brand-ink">{c.title}</p>
            <p className="text-xs font-bold text-brand-accent">{c.price}</p>
          </Link>
        ))}
        <Link href={href} className="flex w-36 shrink-0 items-center justify-center rounded-md bg-[#EFE5C8] p-4 text-center text-sm font-bold text-[#4D5A1F] sm:w-44">
          {endLabel}
        </Link>
      </ScrollRow>
    </section>
  );
}

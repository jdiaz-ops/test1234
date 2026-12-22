import Link from "@/components/storefront/store-link";
import { ScrollRow } from "@/components/storefront/scroll-row";

export type WholesaleRowCard = { key: string; imageUrl: string | null; title: string; style?: string | null; /** Línea de abajo: precio (postales sueltas) o una frase (colecciones enteras). */ price: string | null };

/// Una fila como «Una colección, una pared» de la tienda: título y frase centrados, recuadros rosados con la imagen
/// al centro, nombre y precio debajo, y una fila que se desliza de lado con línea fina y flechas. Al final, un
/// recuadro y un enlace para verlas todas. Pedido del 2026-12-22.
export function WholesaleRow({ title, text, cards, href, endLabel, contain = false }: { title: string; text: string; cards: WholesaleRowCard[]; href: string; endLabel: string; contain?: boolean }) {
  if (cards.length === 0) return null;
  // Un surtido es una lámina vertical 4:5 con las 6 postales; una postal suelta es 2:3.
  const frame = contain ? "aspect-[4/5] w-[72%]" : "aspect-[2/3] w-[46%]";
  const cell = "w-[44%] shrink-0 snap-start sm:w-[26%] lg:w-[15.5%]";
  return (
    <section>
      <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-8 sm:py-12">
        <div className="mx-auto mb-6 max-w-2xl text-center">
          <h2 className="font-display text-2xl font-semibold text-brand-ink sm:text-3xl">{title}</h2>
          <p className="mt-1 text-sm text-brand-ink-soft sm:text-base">{text}</p>
        </div>
        <ScrollRow className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:gap-5 sm:px-0">
          {cards.map((c) => (
            <Link key={c.key} href={href} className={`block hover:opacity-90 ${cell}`} aria-label={c.title}>
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="flex w-full justify-center rounded-xl bg-brand-accent-soft py-5 sm:py-7">
                  <div className={`relative overflow-hidden rounded-sm shadow-lg ${frame}`}>
                    {c.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element -- foto de la postal o del surtido
                      <img src={c.imageUrl} alt={c.title} loading="lazy" className={`h-full w-full ${contain ? "object-contain" : "object-cover"}`} />
                    )}
                  </div>
                </div>
                <div>
                  <p className="font-display text-lg font-semibold leading-tight text-brand-ink sm:text-xl">{c.title}</p>
                  {c.style && <p className="mt-1 text-xs font-semibold text-brand-accent sm:text-sm">Estilo: {c.style}</p>}
                  {c.price && <p className="mt-0.5 text-xs text-brand-ink-soft sm:text-sm">{c.price}</p>}
                </div>
              </div>
            </Link>
          ))}
          <Link href={href} className={cell} aria-label={endLabel}>
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="relative flex w-full justify-center rounded-xl border border-brand-accent/40 bg-brand-accent-soft py-5 sm:py-7">
                <div className={frame} aria-hidden="true" />
                <span className="absolute inset-0 flex items-center justify-center px-3 text-center font-display text-base font-semibold leading-snug text-brand-ink sm:text-lg">{endLabel}</span>
              </div>
            </div>
          </Link>
        </ScrollRow>
        <p className="mt-4 text-center">
          <Link href={href} className="text-sm font-semibold text-brand-accent hover:underline sm:text-base">{endLabel}</Link>
        </p>
      </div>
    </section>
  );
}

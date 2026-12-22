import Link from "@/components/storefront/store-link";
import { PostcardBand } from "@/components/storefront/postcard-band";
import { StoreImage } from "@/components/storefront/store-image";
import { copFormat } from "@/lib/pack-pricing";
import { PalmeraConCocos } from "@/components/storefront/storefront-sections";
import { WHOLESALE_FREE_SHIPPING_FROM, WHOLESALE_MIN_POSTALES, WHOLESALE_TIERS } from "@/lib/wholesale-pricing";

type Tile = { imageUrl: string | null; title: string; text: string; link: string; cta: string; external?: boolean };

/// La página de mayoristas con la estructura de la portada (pedido del 2026-12-22): franja de postales,
/// atajos con una postal por recuadro, niveles de precio a la vista y, abajo, cómo se pide y un cierre.
/// Los precios salen de WHOLESALE_TIERS: son los mismos que cobra el servidor.
export function WholesaleIntro({ basePath, images, tiles }: { basePath: string; images: string[]; tiles: Tile[] }) {
  return (
    <>
      {images.length >= 4 && <PostcardBand images={images} title="Más de mil postales de Colombia para surtir tu negocio" background="#EFE5C8" />}
      <section className="bg-brand-bg">
        <div className="mx-auto max-w-[1600px] px-4 py-10 text-center sm:px-8 sm:py-14">
          <h1 className="font-display text-2xl font-semibold text-brand-ink sm:text-4xl">¿Qué necesitas para tu vitrina?</h1>
          <p className="mt-1 text-sm text-brand-ink-soft sm:text-base">Para hoteles, hostales y tiendas que quieren contar el país.</p>
          <p className="mx-auto mt-3 inline-block rounded-full border border-brand-accent/50 bg-brand-accent-soft px-4 py-1.5 text-sm font-semibold text-brand-ink">
            Desde {WHOLESALE_MIN_POSTALES} postales · Envío gratis desde {copFormat(WHOLESALE_FREE_SHIPPING_FROM)}
          </p>
          <div className="mx-auto mt-6 grid max-w-5xl grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {tiles.map((t) => {
              const body = (
                <div className="flex flex-col items-center gap-2 text-center">
                  <div className="flex w-full justify-center rounded-xl bg-brand-accent-soft py-5 sm:py-7">
                    <div className="relative aspect-[2/3] w-[46%] overflow-hidden rounded-sm shadow-lg">
                      {t.imageUrl && <StoreImage src={t.imageUrl} alt={t.title} className="object-cover" sizes="(min-width: 1024px) 12vw, 25vw" />}
                    </div>
                  </div>
                  <p className="font-display text-lg font-semibold leading-tight text-brand-ink sm:text-xl">{t.title}</p>
                  <p className="text-xs text-brand-ink-soft sm:text-sm">{t.text}</p>
                  <p className="text-xs font-semibold text-brand-accent sm:text-sm">{t.cta}</p>
                </div>
              );
              return t.external ? (
                <a key={t.title} href={t.link} target="_blank" rel="noopener noreferrer" className="block hover:opacity-90">{body}</a>
              ) : (
                <Link key={t.title} href={t.link.startsWith("#") ? t.link : `${basePath}${t.link}`} className="block hover:opacity-90">{body}</Link>
              );
            })}
          </div>
        </div>
      </section>
      <WholesaleStoryPrices />
    </>
  );
}

/// La historia de la Palmera y los precios por volumen en una sola franja compacta (pedido del 2026-12-22): la
/// palmera al lado del texto, una escala 36 → 72 → 144+ con el precio por postal, y una línea con lo que da confianza.
function WholesaleStoryPrices() {
  const labels = ["para empezar", "para surtir bien", "el mejor precio"];
  return (
    <section id="precios" className="scroll-mt-28 bg-[#EFE5C8] text-[#4D5A1F]">
      <div className="mx-auto max-w-3xl px-4 py-7 text-center sm:px-8 sm:py-9">
        <div className="mx-auto flex max-w-2xl items-center justify-center gap-3 text-left sm:gap-4">
          <PalmeraConCocos className="h-[46px] w-auto shrink-0 sm:h-[60px]" />
          <div>
            <h2 className="font-display text-base font-semibold leading-tight sm:text-xl">Lo que encontré en el camino</h2>
            <p className="mt-1 text-xs leading-snug opacity-85 sm:text-sm">
              Viajo, miro, encuentro. Lo que me hace sentir algo en el camino te lo traigo en postales, para que tú se lo ofrezcas a quien pasa por tu puerta: para decorar, guardar y regalar. Me llaman la Palmera Viajera.
            </p>
          </div>
        </div>
        <div className="mx-auto mt-5 border-t border-[#4D5A1F]/20 pt-5">
          <h3 className="font-display text-lg font-semibold sm:text-2xl">Mientras más llevas, menos pagas por cada postal</h3>
          {/* Computador: una línea con tres paradas. Celular: tres filas. */}
          <div className="relative mx-auto mt-5 hidden max-w-xl justify-between sm:flex">
            <div className="absolute left-[16%] right-[16%] top-6 h-1 rounded bg-gradient-to-r from-brand-accent to-[#4D5A1F]" aria-hidden="true" />
            {WHOLESALE_TIERS.map((tier, i) => (
              <div key={tier.from} className="relative flex flex-1 flex-col items-center">
                <span className={`flex h-12 w-12 items-center justify-center rounded-full border-[3px] bg-[#FBF7EA] font-display text-sm font-semibold ${i === WHOLESALE_TIERS.length - 1 ? "border-[#4D5A1F]" : "border-brand-accent"}`}>
                  {tier.from}{i === WHOLESALE_TIERS.length - 1 ? "+" : ""}
                </span>
                <span className="mt-1 text-sm font-bold">{copFormat(tier.unit)} c/u</span>
                <span className="text-xs opacity-70">{labels[i]}</span>
              </div>
            ))}
          </div>
          <div className="mx-auto mt-3 flex max-w-sm flex-col gap-1.5 sm:hidden">
            {WHOLESALE_TIERS.map((tier, i) => (
              <div key={tier.from} className="flex items-baseline gap-1.5 rounded-lg bg-[#FBF7EA] px-3 py-1.5 text-left">
                <span className="font-display text-lg font-semibold">{tier.from}{i === WHOLESALE_TIERS.length - 1 ? "+" : ""}</span>
                <span className="text-xs opacity-80">postales</span>
                <span className="ml-auto text-sm font-bold">{copFormat(tier.unit)} c/u</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs font-semibold sm:text-sm">Envío gratis desde {copFormat(WHOLESALE_FREE_SHIPPING_FROM)} · Pago con tarjeta, PSE o Nequi · Más de mil diseños para escoger</p>
        </div>
      </div>
    </section>
  );
}

export function WholesaleOutro({ instagramHandle }: { instagramHandle: string | null }) {
  const steps = [
    { title: "1 · Escoge", text: "Surtidos o postales sueltas." },
    { title: "2 · Suma 36 o más", text: "Con 36 postales ya puedes comprar." },
    { title: "3 · Paga y recibe", text: "Tarjeta, PSE o Nequi, con número de guía." },
  ];
  const handle = instagramHandle?.replace(/^@/, "");
  return (
    <>
      <section id="como-comprar" className="mt-12 scroll-mt-28 bg-brand-accent-soft">
        <div className="mx-auto max-w-4xl px-4 py-10 text-center sm:px-8 sm:py-14">
          <h2 className="font-display text-2xl font-semibold text-brand-ink sm:text-3xl">Así de fácil</h2>
          <p className="mt-1 text-sm text-brand-ink-soft sm:text-base">Compras directo aquí, sin cotizaciones.</p>
          <div className="mt-6 grid gap-3 text-left sm:grid-cols-3 sm:gap-5">
            {steps.map((s) => (
              <div key={s.title} className="rounded-xl border border-brand-line bg-brand-surface p-4">
                <p className="font-display text-lg font-semibold text-brand-ink">{s.title}</p>
                <p className="text-sm text-brand-ink-soft">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      {handle && (
        <section className="bg-brand-ink text-brand-bg">
          <div className="mx-auto max-w-2xl px-4 py-10 text-center sm:px-8 sm:py-14">
            <h2 className="font-display text-2xl font-semibold sm:text-3xl">¿Dudas o un pedido grande?</h2>
            <p className="mt-1 text-sm opacity-90 sm:text-base">Escríbeme y lo armamos juntos.</p>
            <a href={`https://instagram.com/${handle}`} target="_blank" rel="noopener noreferrer" className="mt-5 inline-block rounded-full bg-brand-bg px-6 py-2.5 text-sm font-semibold text-brand-ink hover:opacity-90">
              Escribir por Instagram
            </a>
          </div>
        </section>
      )}
    </>
  );
}

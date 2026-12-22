import Link from "@/components/storefront/store-link";
import { PostcardBand } from "@/components/storefront/postcard-band";
import { StoreImage } from "@/components/storefront/store-image";
import { copFormat } from "@/lib/pack-pricing";
import { WHOLESALE_FREE_SHIPPING_FROM, WHOLESALE_MIN_POSTALES, WHOLESALE_TIERS } from "@/lib/wholesale-pricing";

type Tile = { imageUrl: string | null; title: string; text: string; link: string; cta: string; external?: boolean };

/// La página de mayoristas con la estructura de la portada (pedido del 2026-12-22): franja de postales,
/// atajos con una postal por recuadro, niveles de precio a la vista y, abajo, cómo se pide y un cierre.
/// Los precios salen de WHOLESALE_TIERS: son los mismos que cobra el servidor.
export function WholesaleIntro({ basePath, images, tiles }: { basePath: string; images: string[]; tiles: Tile[] }) {
  return (
    <>
      {images.length >= 4 && <PostcardBand images={images} title="Postales al por mayor" background="#EFE5C8" />}
      <section className="bg-brand-bg">
        <div className="mx-auto max-w-[1600px] px-4 py-10 text-center sm:px-8 sm:py-14">
          <h1 className="font-display text-2xl font-semibold text-brand-ink sm:text-4xl">¿Qué necesitas para tu vitrina?</h1>
          <p className="mt-1 text-sm text-brand-ink-soft sm:text-base">Para hoteles, hostales y tiendas</p>
          <p className="mx-auto mt-3 inline-block rounded-full border border-brand-accent/50 bg-brand-accent-soft px-4 py-1.5 text-sm font-semibold text-brand-ink">
            Pedido mínimo: {WHOLESALE_MIN_POSTALES} postales · Envío gratis desde {copFormat(WHOLESALE_FREE_SHIPPING_FROM)}
          </p>
          <div className="mx-auto mt-6 grid max-w-5xl grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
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
      <section className="bg-[#EFE5C8] text-[#4D5A1F]">
        <div className="mx-auto max-w-3xl px-4 py-10 text-center sm:px-8 sm:py-14">
          <h2 className="font-display text-2xl font-semibold sm:text-3xl">Tu pedido crece, tu precio baja</h2>
          <p className="mt-1 text-sm opacity-80 sm:text-base">Mezcla surtidos y postales sueltas: todo suma.</p>
          <div className="mt-6 grid grid-cols-3 gap-3 sm:gap-5">
            {WHOLESALE_TIERS.map((tier, i) => {
              const labels = ["Pedido mínimo", "Para surtir bien", "El mejor precio"];
              return (
                <div key={tier.from} className={`rounded-2xl border bg-[#FBF7EA] px-2 py-4 sm:py-6 ${i === 0 ? "border-2 border-brand-accent" : "border-brand-line"}`}>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-brand-accent">{labels[i]}</p>
                  <p className="mt-1 font-display text-3xl font-semibold leading-none sm:text-4xl">{tier.from}</p>
                  <p className="text-xs opacity-70">{i === WHOLESALE_TIERS.length - 1 ? "o más postales" : "postales"}</p>
                  <p className="mt-2 text-sm font-bold sm:text-base">{copFormat(tier.unit)} c/u</p>
                  <p className="text-xs opacity-70">{i === WHOLESALE_TIERS.length - 1 ? "desde " : ""}{copFormat(tier.from * tier.unit)}</p>
                </div>
              );
            })}
          </div>
          <p className="mt-5 text-sm font-semibold">Envío gratis desde {copFormat(WHOLESALE_FREE_SHIPPING_FROM)}</p>
        </div>
      </section>
      <div id="surtidos" className="scroll-mt-24 bg-brand-bg pt-10 text-center sm:pt-14">
        <h2 className="font-display text-2xl font-semibold text-brand-ink sm:text-3xl">Elige tus surtidos</h2>
        <p className="mt-1 text-sm text-brand-ink-soft sm:text-base">Mezcla los que quieras: sumas postales y baja el precio.</p>
      </div>
    </>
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
      <section className="mt-12 bg-brand-accent-soft">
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

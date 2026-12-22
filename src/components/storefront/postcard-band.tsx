/// Franja de postales que se deslizan solas en dos cintas de sentidos contrarios, con tamaños e inclinaciones
/// distintos y un rótulo fijo en el centro. Es para dar contexto y mostrar variedad: no lleva enlaces.
/// La usan el inicio y la página de mayoristas.
export function PostcardBand({ images, title, mobileTitle, background }: { images: string[]; title?: string; mobileTitle?: string; background?: string }) {
  const half = Math.ceil(images.length / 2);
  const rows = [images.slice(0, half), images.slice(half)];
  const looks = [
    { h: "h-[84px] sm:h-[126px]", r: -3, y: 0 },
    { h: "h-[64px] sm:h-[96px]", r: 2, y: 6 },
    { h: "h-[96px] sm:h-[142px]", r: -1.5, y: 0 },
    { h: "h-[70px] sm:h-[104px]", r: 4, y: 0 },
    { h: "h-[78px] sm:h-[118px]", r: -4, y: 4 },
  ];
  const mask = "linear-gradient(90deg, transparent, #000 7%, #000 93%, transparent)";
  return (
    <section className="relative isolate overflow-hidden py-4 sm:py-6" style={{ backgroundColor: background || undefined }}>
      <style>{`@keyframes lpv-slide{to{transform:translateX(-50%)}}.lpv-track{animation:lpv-slide var(--t,60s) linear infinite}@media (hover:hover){.lpv-track:hover{animation-play-state:paused}}@media (prefers-reduced-motion:reduce){.lpv-track{animation-duration:calc(var(--t,60s) * 3)}}`}</style>
      <div className="flex flex-col gap-2 sm:gap-3">
        {rows.map((row, ri) => (
          <div key={ri} className="overflow-hidden" style={{ WebkitMaskImage: mask, maskImage: mask }} aria-hidden="true">
            <div className="lpv-track flex w-max items-center gap-3 pr-3 sm:gap-5 sm:pr-5" style={{ ["--t" as string]: ri === 0 ? "170s" : "200s", animationDirection: ri === 1 ? "reverse" : "normal" }}>
              {/* Seis vueltas de la fila (dos mitades iguales de tres): la mitad ya es más ancha que cualquier pantalla y la cinta nunca se queda sin postales. */}
              {Array.from({ length: 6 }, () => row).flat().map((src, i) => {
                const look = looks[((i % row.length) + ri * 2) % looks.length];
                return (
                  // eslint-disable-next-line @next/next/no-img-element -- cinta decorativa de fotos de postales
                  <img key={i} src={src} alt="" loading="lazy" draggable={false} className={`${look.h} aspect-[2/3] w-auto shrink-0 rounded-[3px] object-cover shadow-lg`} style={{ transform: `rotate(${look.r}deg) translateY(${look.y}px)` }} />
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {title && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 max-w-[86vw] rounded-3xl border border-brand-line bg-brand-bg px-4 py-1.5 text-center font-display text-sm leading-snug text-brand-ink shadow-xl sm:max-w-none sm:whitespace-nowrap sm:rounded-full sm:px-6 sm:py-2 sm:text-lg">
          <span className="hidden sm:inline">{title}</span>
          <span className="sm:hidden">{mobileTitle || title}</span>
        </div>
      )}
    </section>
  );
}

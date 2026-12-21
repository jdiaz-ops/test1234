import Link from "@/components/storefront/store-link";
import { formatCOP } from "@/components/storefront/catalog-templates/types";
import type { KitOption, SiblingGroup } from "@/server/services/product-sibling-service";

/// "Tono: FACILITA · ¿Buscas otro tono de Salmón y Naranjas?" — los demás
/// productos del mismo grupo como cuadritos con su foto, dentro de la
/// página del producto (como las variaciones de Amazon), para saltar
/// entre tonos sin volver a la colección. Ver conversación del 2026-10-18.
/// "otro tono", "otra talla": el artículo según el eje.
const FEMININE_AXES = new Set(["cantidad", "talla", "opción", "opcion", "referencia", "presentación", "presentacion", "fragancia", "medida"]);

/// El cuadrito del kit («Colección de 6») junto a las otras opciones.
function KitTile({ kit, basePath, tall, saving }: { kit: KitOption; basePath: string; tall?: boolean; saving?: number }) {
  if (tall) {
    // La colección entera con el mismo tamaño alargado que las postales (pedido del 2026-12-21).
    return (
      <div role="listitem" className="w-[7.5rem] shrink-0 snap-start sm:w-32">
        <Link
          href={`${basePath}/${kit.slug}${kit.query ? `?${kit.query}` : ""}`}
          className={`relative block aspect-[2/3] overflow-hidden rounded-md border-[3px] border-brand-accent bg-brand-accent-soft hover:border-brand-ink ${kit.soldOut ? "opacity-50" : ""}`}
          title={kit.soldOut ? `${kit.name} — agotado` : kit.name}
        >
          {kit.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- foto del kit
            <img src={kit.imageUrl} alt={kit.name} className="h-full w-full object-contain" />
          )}
          {saving != null && saving > 0 && (
            <span className="absolute inset-x-0 bottom-0 bg-brand-accent px-1 py-0.5 text-center text-[10px] font-bold uppercase tracking-wide text-white">Ahorras {formatCOP(saving)}</span>
          )}
        </Link>
        <span className="mt-1 block text-center text-[12px] font-bold leading-tight text-brand-accent">Llévate las 6 postales</span>
        <span className="block text-center text-[11px] leading-tight text-brand-ink-soft">{formatCOP(kit.price)}</span>
      </div>
    );
  }
  return (
    <div role="listitem" className="w-20 shrink-0">
      <Link
        href={`${basePath}/${kit.slug}${kit.query ? `?${kit.query}` : ""}`}
        className={`block overflow-hidden rounded-md border-2 border-brand-accent bg-brand-accent-soft hover:border-brand-ink ${kit.soldOut ? "opacity-50" : ""}`}
        title={kit.soldOut ? `${kit.name} — agotado` : kit.name}
      >
        {kit.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto del kit
          <img src={kit.imageUrl} alt={kit.name} className="h-20 w-20 object-cover" />
        ) : (
          <span className="flex h-20 w-20 items-center justify-center px-1 text-center text-[10px] leading-tight text-brand-ink">Serie de 6 postales</span>
        )}
      </Link>
      <span className="mt-1 block text-center text-[11px] font-semibold leading-tight text-brand-accent">Colección completa de 6</span>
    </div>
  );
}

/// Solo el kit, cuando la postal no tiene otras opciones.
export function KitOnly({ kit, basePath }: { kit: KitOption; basePath: string }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-brand-ink-soft">¿Quieres la colección completa?</p>
      <div className="flex gap-2" role="list">
        <KitTile kit={kit} basePath={basePath} />
      </div>
    </div>
  );
}

export function SiblingProducts({ siblings, basePath, kit }: { siblings: SiblingGroup; basePath: string; kit?: KitOption | null }) {
  const axis = siblings.axis || "Opción";
  const feminine = FEMININE_AXES.has(axis.toLowerCase());
  // Postales de La Palmera Viajera (con la colección entera al lado): título «Otros estilos» y fotos alargadas.
  const tall = Boolean(kit);
  const unit = siblings.items.find((i) => i.current)?.price ?? siblings.items[0]?.price ?? 0;
  const saving = kit ? unit * 6 - kit.price : undefined;
  return (
    <div className="space-y-2">
      {tall ? (
        <div>
          <p className="font-display text-xl font-semibold leading-tight text-brand-ink">Otros estilos</p>
          <p className="text-sm text-brand-ink-soft">
            {siblings.group} en {siblings.items.length} estilos distintos, todos a {formatCOP(unit)}. Estás viendo <span className="font-semibold text-brand-ink">{siblings.current}</span>.
          </p>
        </div>
      ) : (
        <>
          <p className="text-sm text-brand-ink">
            {axis}: <span className="font-semibold">{siblings.current}</span>
          </p>
          <p className="text-xs text-brand-ink-soft">
            ¿Buscas {feminine ? "otra" : "otro"} {axis.toLowerCase()} de {siblings.group}? Estas son las demás opciones:
          </p>
        </>
      )}
      <div className={`-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 ${tall ? "snap-x snap-mandatory gap-2.5" : ""}`} role="list" aria-label={`Otras opciones de ${siblings.group} (${axis.toLowerCase()})`}>
        {kit && <KitTile kit={kit} basePath={basePath} tall={tall} saving={saving} />}
        {siblings.items.map((item) => {
          const box = item.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- foto del producto hermano
            <img src={item.imageUrl} alt={item.value} className={tall ? "aspect-[2/3] w-full object-cover" : "h-20 w-20 object-cover"} />
          ) : (
            <span className={`flex items-center justify-center px-1 text-center text-[10px] leading-tight text-brand-ink ${tall ? "aspect-[2/3] w-full" : "h-20 w-20"}`}>
              {item.value}
            </span>
          );
          const frame = `block overflow-hidden rounded-md border-2 bg-brand-accent-soft ${
            item.current ? "border-brand-ink" : "border-brand-line hover:border-brand-ink"
          } ${item.soldOut ? "opacity-50" : ""}`;
          return (
            <div key={item.id} role="listitem" className={tall ? "w-[7.5rem] shrink-0 snap-start sm:w-32" : "w-20 shrink-0"}>
              {item.current ? (
                <span className={frame} aria-current="true" title={item.value}>
                  {box}
                </span>
              ) : (
                <Link href={`${basePath}/${item.slug}`} className={frame} title={item.soldOut ? `${item.value} — agotado` : item.value}>
                  {box}
                </Link>
              )}
              <span className={`mt-1 block text-center text-[11px] leading-tight ${item.current ? "font-semibold text-brand-ink" : "text-brand-ink-soft"}`}>
                {item.value}
              </span>
              <span className="block text-center text-[11px] leading-tight text-brand-ink-soft">{item.soldOut ? "Agotado" : formatCOP(item.price)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

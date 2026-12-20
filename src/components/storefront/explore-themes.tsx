import Link from "@/components/storefront/store-link";
import { ProductCard, toCardProduct } from "@/components/storefront/product-card";
import type { ExploreCollection } from "@/server/services/storefront-discovery-service";

/// «Explora otras temáticas»: debajo de los productos similares, otras
/// colecciones (de otros motivos) para quien llegó por uno y se anima con
/// otro. Pedido del 2026-12-20.
export function ExploreThemes({ collections, basePath }: { collections: ExploreCollection[]; basePath: string }) {
  if (collections.length === 0) return null;
  return (
    <section className="max-w-[1600px] mx-auto px-4 sm:px-8 pb-16" aria-labelledby="explorar-tematicas">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="explorar-tematicas" className="font-display text-lg font-semibold text-brand-ink">
            Explora otras temáticas
          </h2>
          <p className="text-sm text-brand-ink-soft">Llegaste por una y quizá te enamora otra.</p>
        </div>
        <Link href={`${basePath}/coleccion`} className="text-sm font-medium text-brand-accent hover:underline">
          Ver todas las colecciones →
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {collections.map((c) => (
          <Link
            key={c.id}
            href={`${basePath}/coleccion/${c.slug}`}
            className="group block overflow-hidden rounded-xl border border-brand-line bg-brand-surface"
          >
            <div className="relative aspect-square overflow-hidden bg-brand-accent-soft">
              {c.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- foto de la colección
                <img
                  src={c.imageUrl}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              )}
            </div>
            <p className="truncate px-2 py-2.5 text-center text-sm font-medium text-brand-ink">{c.name}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

/// Lo mismo en la parte mayorista: surtidos de otros motivos.
export function ExploreSurtidos({ products, basePath }: { products: Parameters<typeof toCardProduct>[0][]; basePath: string }) {
  if (products.length === 0) return null;
  return (
    <section className="max-w-[1600px] mx-auto px-4 sm:px-8 pb-16" aria-labelledby="explorar-surtidos">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="explorar-surtidos" className="font-display text-lg font-semibold text-brand-ink">
            Explora otras temáticas
          </h2>
          <p className="text-sm text-brand-ink-soft">Surtidos de otros motivos para tu tienda u hotel.</p>
        </div>
        <Link href={`${basePath}/coleccion/mayoristas`} className="text-sm font-medium text-brand-accent hover:underline">
          Ver todos los surtidos →
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {products.map((p) => (
          <ProductCard key={p.id} product={toCardProduct(p)} basePath={basePath} />
        ))}
      </div>
    </section>
  );
}

/// «También te puede gustar» al final de una colección: productos del mismo motivo.
export function CollectionSimilar({ products, basePath }: { products: Parameters<typeof toCardProduct>[0][]; basePath: string }) {
  if (products.length === 0) return null;
  return (
    <section className="max-w-[1600px] mx-auto px-4 sm:px-8 pb-12" aria-labelledby="coleccion-similares">
      <h2 id="coleccion-similares" className="mb-1 font-display text-lg font-semibold text-brand-ink">
        También te puede gustar
      </h2>
      <p className="mb-4 text-sm text-brand-ink-soft">Del mismo motivo, en otras colecciones.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {products.map((p) => (
          <ProductCard key={p.id} product={toCardProduct(p)} basePath={basePath} />
        ))}
      </div>
    </section>
  );
}

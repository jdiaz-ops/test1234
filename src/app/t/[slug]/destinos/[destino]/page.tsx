import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/storefront/store-link";
import { toCardProduct } from "@/components/storefront/product-card";
import { StoreHeader } from "@/components/storefront/store-header";
import { CollectionBrowser } from "@/components/storefront/collection-browser";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { getDestinationPage } from "@/server/services/destination-service";
import { getStoreBasePath } from "@/lib/store-base-path";
import { EndSearchBand } from "@/components/storefront/end-search-band";
import { storeCanonical } from "@/lib/store-url";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; destino: string }> }): Promise<Metadata> {
  const { slug, destino } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) return {};
  const page = await getDestinationPage(brand.id, destino);
  if (!page) return {};
  return {
    title: `Postales de ${page.name} — ${brand.companyName}`,
    description: `Postales de ${page.name}: lugares, iglesias, santos y fiestas, en todas las colecciones y estilos.`,
    alternates: storeCanonical(brand, `/destinos/${destino}`),
  };
}

/// Página de un destino (Cartagena, Tunja, Boyacá…): todas las postales con esa
/// etiqueta, de cualquier colección y estilo, con enlace a su colección de
/// origen. La postal suelta se compra aquí; la serie de 6 y el surtido siguen
/// siendo por colección.
export default async function DestinationPage({ params }: { params: Promise<{ slug: string; destino: string }> }) {
  const { slug, destino } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();
  const page = await getDestinationPage(brand.id, destino);
  if (!page) notFound();
  const [menuItems, basePath] = await Promise.all([listStorefrontMenuForShoppers(brand.id), getStoreBasePath(slug)]);

  return (
    <div className="min-h-screen bg-brand-bg">
      <StoreHeader brandSlug={slug} brandName={brand.companyName} logoUrl={brand.logoUrl} basePath={basePath} menuItems={menuItems} />
      <div className="max-w-[1600px] mx-auto px-4 sm:px-8 py-10">
        <p className="font-mono text-xs text-brand-accent tracking-widest mb-2">DESTINO</p>
        <h1 className="font-display text-2xl font-semibold text-brand-ink mb-2">Postales de {page.name}</h1>
        {page.collections.length > 0 && (
          <p className="mb-6 text-sm text-brand-ink-soft">
            De las colecciones:{" "}
            {page.collections.map((c, i) => (
              <span key={c.slug}>
                {i > 0 && " · "}
                <Link href={`${basePath}/coleccion/${c.slug}`} className="underline hover:text-brand-ink">{c.name}</Link>
              </span>
            ))}
          </p>
        )}
        {/* Solo postales sueltas: las series y los surtidos viven en sus colecciones (pedido del 2026-12-22). */}
        <CollectionBrowser basePath={basePath} products={page.products.filter((p) => !["Serie", "Kit", "Surtido", "Pack"].includes(String((p.attributes as Record<string, unknown> | null)?.Tipo ?? ""))).map((p) => toCardProduct(p))} />
        <p className="mt-8 text-sm text-brand-ink-soft">
          Cada postal se compra suelta. Si prefieres una serie de 6, mira{" "}
          <Link href={`${basePath}/coleccion/series-de-6`} className="underline hover:text-brand-ink">Series de 6 postales</Link>.{" "}
          <Link href={`${basePath}/destinos`} className="underline hover:text-brand-ink">Ver todos los destinos</Link>
        </p>
      </div>
      <EndSearchBand brandId={brand.id} basePath={basePath} />
    </div>
  );
}

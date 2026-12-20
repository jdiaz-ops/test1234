import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/storefront/store-link";
import { StoreHeader } from "@/components/storefront/store-header";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { listPublicDestinations } from "@/server/services/destination-service";
import { getStoreBasePath } from "@/lib/store-base-path";
import { storeCanonical } from "@/lib/store-url";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) return {};
  return { title: `Destinos — ${brand.companyName}`, alternates: storeCanonical(brand, "/destinos") };
}

/// Todos los destinos con postales a la venta, ciudades primero y departamentos después.
export default async function DestinationsIndexPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();
  const [destinations, menuItems, basePath] = await Promise.all([listPublicDestinations(brand.id), listStorefrontMenuForShoppers(brand.id), getStoreBasePath(slug)]);
  const group = (kind: string, title: string) => {
    const list = destinations.filter((d) => d.kind === kind);
    if (list.length === 0) return null;
    return (
      <section className="mb-8">
        <h2 className="mb-3 text-sm font-semibold text-brand-ink">{title}</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((d) => (
            <li key={d.slug}>
              <Link href={`${basePath}/destinos/${d.slug}`} className="block rounded-md bg-brand-accent-soft px-4 py-3 text-brand-ink hover:opacity-90">
                <span className="block font-display text-lg font-semibold">{d.name}</span>
                <span className="text-xs text-brand-ink-soft">{d.count} {d.count === 1 ? "postal" : "postales"}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );
  };
  return (
    <div className="min-h-screen bg-brand-bg">
      <StoreHeader brandSlug={slug} brandName={brand.companyName} logoUrl={brand.logoUrl} basePath={basePath} menuItems={menuItems} />
      <div className="max-w-[1600px] mx-auto px-4 sm:px-8 py-10">
        <p className="font-mono text-xs text-brand-accent tracking-widest mb-2">POSTALES POR LUGAR</p>
        <h1 className="font-display text-2xl font-semibold text-brand-ink mb-6">Destinos</h1>
        {destinations.length === 0 ? <p className="text-sm text-brand-ink-soft">Pronto habrá destinos para recorrer.</p> : (<>{group("ciudad", "Ciudades")}{group("departamento", "Departamentos")}{group("region", "Regiones")}</>)}
      </div>
    </div>
  );
}

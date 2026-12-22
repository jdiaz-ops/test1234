import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/storefront/store-link";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { getStoreBasePath } from "@/lib/store-base-path";
import { StoreHeader } from "@/components/storefront/store-header";
import { wholesaleMenu } from "@/lib/wholesale-menu";
import { WholesaleOrderBar } from "@/components/storefront/wholesale-order-bar";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  return { title: brand ? `Destinos al por mayor — ${brand.companyName}` : "Destinos" };
}

/// Los destinos de la tienda de mayoristas: una lista de lugares (Cartagena, Santa Marta…), cada uno con sus postales
/// en paquetes de 6. Sale del mismo menú «Destinos» de la tienda.
export default async function WholesaleDestinationsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();
  const [basePath, menu] = await Promise.all([getStoreBasePath(slug), listStorefrontMenuForShoppers(brand.id)]);
  const items = wholesaleMenu(menu);
  const destinos = (items.find((i) => i.label === "Destinos")?.children ?? []).filter((c) => c.url !== "#");
  return (
    <div className="min-h-screen bg-brand-bg">
      <StoreHeader brandSlug={slug} brandName={brand.companyName} logoUrl={brand.logoUrl} basePath={basePath} menuItems={items} wholesale />
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-8 sm:py-14">
        <h1 className="text-center font-display text-2xl font-semibold text-brand-ink sm:text-3xl">Destinos</h1>
        <p className="mx-auto mt-1 max-w-xl text-center text-sm text-brand-ink-soft sm:text-base">Escoge el lugar y mira sus postales en paquetes de 6.</p>
        <div className="mx-auto mt-8 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {destinos.map((d) => (
            <Link key={d.id} href={`${basePath}${d.url}`} className="rounded-xl border border-brand-line bg-brand-surface px-4 py-5 text-center font-display text-lg font-semibold text-brand-ink hover:bg-brand-accent-soft">
              {d.label}
            </Link>
          ))}
        </div>
      </div>
      <WholesaleOrderBar />
    </div>
  );
}

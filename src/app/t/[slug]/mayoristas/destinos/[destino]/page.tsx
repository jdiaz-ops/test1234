import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { getStorefrontTheme } from "@/server/services/brand-theme-service";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { getStoreBasePath } from "@/lib/store-base-path";
import { StoreHeader } from "@/components/storefront/store-header";
import { wholesaleMenu } from "@/lib/wholesale-menu";
import { ArmaTuPedido } from "@/components/storefront/arma-tu-pedido";
import { EndSearchBand } from "@/components/storefront/end-search-band";
import { WholesaleOrderBar } from "@/components/storefront/wholesale-order-bar";
import { getWholesaleCatalog, paquetesDe } from "@/server/services/wholesale-catalog-service";
import { getDestinationPage } from "@/server/services/destination-service";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; destino: string }> }): Promise<Metadata> {
  const { slug, destino } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) return {};
  const page = await getDestinationPage(brand.id, destino);
  return { title: page ? `Postales de ${page.name} al por mayor — ${brand.companyName}` : `Al por mayor — ${brand.companyName}` };
}

/// Un destino (Cartagena, Santa Marta…) en la tienda de mayoristas: sus postales sueltas en paquetes de 6.
export default async function WholesaleDestinationPage({ params }: { params: Promise<{ slug: string; destino: string }> }) {
  const { slug, destino } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();
  const theme = await getStorefrontTheme(brand.id);
  const [basePath, menu, catalog, page] = await Promise.all([
    getStoreBasePath(slug),
    listStorefrontMenuForShoppers(brand.id),
    getWholesaleCatalog(brand.id, theme.productListing.showSoldOut),
    getDestinationPage(brand.id, destino),
  ]);
  if (!page) notFound();
  const paquetes = paquetesDe(catalog.paquetes, page.products.map((p) => p.id));
  if (paquetes.length === 0) notFound();
  return (
    <div className="min-h-screen bg-brand-bg">
      <StoreHeader brandSlug={slug} brandName={brand.companyName} logoUrl={brand.logoUrl} basePath={basePath} menuItems={wholesaleMenu(menu)} wholesale />
      <ArmaTuPedido basePath={basePath} paquetes={paquetes} surtidos={[]} heading={`Postales de ${page.name}`} intro="Paquetes de 6 postales del mismo diseño. Mezcla los que quieras: a más postales, menos pagas por cada una." />
      <EndSearchBand brandId={brand.id} basePath={basePath} searchPath={`${basePath}/mayoristas/buscar`} />
      <WholesaleOrderBar />
    </div>
  );
}

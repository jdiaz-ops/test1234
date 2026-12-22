import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { StoreHeader } from "@/components/storefront/store-header";
import { StorefrontSections } from "@/components/storefront/storefront-sections";
import { getStoreBasePath } from "@/lib/store-base-path";
import { listEnabledStorefrontSections } from "@/server/services/storefront-section-service";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { getStorefrontTheme } from "@/server/services/brand-theme-service";
import { storeCanonical, publicStoreUrl } from "@/lib/store-url";
import { JsonLd } from "@/components/storefront/json-ld";
import { organizationJsonLd, websiteJsonLd } from "@/lib/seo-jsonld";
import { storeDescription, storeHomeTitle, storeShare } from "@/lib/store-share";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) return {};
  const title = storeHomeTitle(brand);
  const description = storeDescription(brand);
  return {
    title,
    description,
    openGraph: storeShare(brand),
    alternates: storeCanonical(brand, "/"),
  };
}

export default async function StorefrontCatalogPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();

  const [basePath, sections, menuItems, theme] = await Promise.all([
    getStoreBasePath(slug),
    listEnabledStorefrontSections(brand.id),
    listStorefrontMenuForShoppers(brand.id),
    getStorefrontTheme(brand.id),
  ]);

  const storeUrl = publicStoreUrl(brand);
  return (
    <div className="min-h-screen bg-brand-bg">
      {storeUrl && (
        <JsonLd
          data={[
            organizationJsonLd({ name: brand.companyName, url: storeUrl, logoUrl: brand.logoUrl, description: storeDescription(brand), sameAs: brand.instagramHandle ? [`https://www.instagram.com/${brand.instagramHandle.replace(/^@/, "")}`] : [] }),
            websiteJsonLd({ name: storeHomeTitle(brand), url: storeUrl }),
          ]}
        />
      )}
      <StoreHeader
        brandSlug={slug}
        brandName={brand.companyName}
        logoUrl={brand.logoUrl}
        basePath={basePath}
        menuItems={menuItems}
      />
      {/* Diseño → Página de inicio es el único lugar para agregar o quitar
          elementos de la home — la descripción de la marca y el catálogo
          ya no viven fijos acá, son secciones más (TEXT / PRODUCT_CATALOG).
          Ver conversación del 2026-09-15. */}
      <StorefrontSections
        sections={sections.map((s) => ({ id: s.id, type: s.type, config: s.config }))}
        brandId={brand.id}
        basePath={basePath}
        instagramHandle={brand.instagramHandle}
        template={brand.storefrontTemplate}
        productsPerRow={theme.productListing.productsPerRow}
        showSoldOut={theme.productListing.showSoldOut}
      />
    </div>
  );
}

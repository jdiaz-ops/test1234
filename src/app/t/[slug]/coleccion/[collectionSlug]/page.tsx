import { toCardProduct } from "@/components/storefront/product-card";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { CollectionTrail } from "@/components/storefront/collection-trail";
import { collectionTrail } from "@/lib/collection-trail";
import { fallbackCollectionTarget } from "@/server/services/storefront-redirect-service";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { getPublicBrandCollection } from "@/server/services/brand-collection-service";
import { getStorefrontTheme } from "@/server/services/brand-theme-service";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { StoreHeader } from "@/components/storefront/store-header";
import { SurtidoNiveles } from "@/components/storefront/surtido-niveles";
import { CollectionBrowser } from "@/components/storefront/collection-browser";
import { CollectionSimilar, ExploreThemes } from "@/components/storefront/explore-themes";
import { getCollectionRecommendations } from "@/server/services/storefront-discovery-service";
import { StoreCountdown } from "@/components/storefront/store-countdown";
import { DEFAULT_COUNTDOWN_TEXT } from "@/lib/countdown";
import { getCollectionCategories } from "@/server/services/collection-categories-service";
import { EndSearchBand } from "@/components/storefront/end-search-band";
import { getStoreBasePath } from "@/lib/store-base-path";
import { stripHtml } from "@/lib/sanitize-html";
import { storeCanonical, publicStoreUrl } from "@/lib/store-url";
import { JsonLd } from "@/components/storefront/json-ld";
import { breadcrumbJsonLd, collectionJsonLd } from "@/lib/seo-jsonld";
import { storeShare } from "@/lib/store-share";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; collectionSlug: string }>;
}): Promise<Metadata> {
  const { slug, collectionSlug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) return {};
  const collection = await getPublicBrandCollection(brand.id, collectionSlug);
  if (!collection) return {};
  const title = `${collection.name} — ${brand.companyName}`;
  const description = collection.description ? stripHtml(collection.description) : undefined;
  return {
    title,
    description,
    openGraph: storeShare(brand, { title, description, image: collection.imageUrl }),
    alternates: storeCanonical(brand, `/coleccion/${collection.slug}`),
  };
}

/// Página pública de una colección — el grid completo de sus productos,
/// no solo la vista previa de 8 que muestra la sección "Colección
/// destacada" de la home. Enlazada desde CATEGORY_BANNERS y desde
/// cualquier link manual del menú (/coleccion/{slug}).
export default async function StorefrontCollectionPage({
  params,
}: {
  params: Promise<{ slug: string; collectionSlug: string }>;
}) {
  const { slug, collectionSlug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();

  const theme = await getStorefrontTheme(brand.id);
  const collection = await getPublicBrandCollection(brand.id, collectionSlug, { showSoldOut: theme.productListing.showSoldOut });
  if (!collection) {
    // Link a una colección que ya no tiene ese slug: se resuelve por los
    // redirects viejos, por nombre o por parecido; si no, a todas las
    // categorías (ver fallbackCollectionTarget).
    const target = await fallbackCollectionTarget(brand.id, collectionSlug);
    if (target) permanentRedirect(`${await getStoreBasePath(slug)}${target}`);
    notFound();
  }

  // «Mayoristas» ya no es una colección más de la tienda: tiene su propia zona (/mayoristas).
  if (collection.slug === "mayoristas") permanentRedirect(`${await getStoreBasePath(slug)}/mayoristas`);

  const [menuItems, basePath, recommendations] = await Promise.all([
    listStorefrontMenuForShoppers(brand.id),
    getStoreBasePath(slug),
    getCollectionRecommendations(brand.id, collection.slug, { showSoldOut: theme.productListing.showSoldOut }),
  ]);

  // En las colecciones de postales (todas menos «Series de 6 postales» y «Mayoristas») van solo las postales
  // sueltas: las series y los surtidos viven en sus propias colecciones. Pedido del 2026-12-22.
  const keepsBundles = ["series-de-6", "kits-de-6"].includes(collection.slug);
  const isBundle = (attributes: unknown) => ["Serie", "Kit", "Surtido", "Pack"].includes(String((attributes as Record<string, unknown> | null)?.Tipo ?? ""));
  const products = collection.products.map((p) => p.product).filter((p) => keepsBundles || !isBundle(p.attributes));
  const trail = collectionTrail(menuItems, collection.slug);
  const categories = await getCollectionCategories(brand.id, menuItems, collection.slug);
  const cardProducts = products.map((p) => ({ ...toCardProduct(p), categories: categories?.byProduct[p.id], subcategories: categories?.subByProduct[p.id] }));
  // Cuenta regresiva de la marca (ej. hasta cuándo van unos precios
  // especiales): solo mientras no haya terminado.
  const countdownEndsAt = collection.countdownEndsAt && collection.countdownEndsAt > new Date() ? collection.countdownEndsAt : null;

  const storeUrl = publicStoreUrl(brand);
  return (
    <div className="min-h-screen bg-brand-bg">
      {storeUrl && (
        <JsonLd
          data={[
            collectionJsonLd({
              name: collection.name,
              url: `${storeUrl}/coleccion/${collection.slug}`,
              description: collection.description ? stripHtml(collection.description) : null,
              image: collection.imageUrl,
              items: products.filter((p) => p.slug).map((p) => ({ name: p.name, url: `${storeUrl}/${p.slug}`, image: p.imageUrl })),
            }),
            breadcrumbJsonLd([
              { name: brand.companyName, url: storeUrl },
              { name: collection.name, url: `${storeUrl}/coleccion/${collection.slug}` },
            ]),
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
      {/* Banner de borde a borde, con versión para celular si la marca la
          subió. Ver conversación del 2026-10-02. */}
      {collection.bannerUrl && (
        <picture className="block w-full bg-brand-accent-soft">
          {collection.bannerMobileUrl && <source media="(max-width: 639px)" srcSet={collection.bannerMobileUrl} />}
          <img src={collection.bannerUrl} alt={collection.name} className="block w-full h-auto" />
        </picture>
      )}
      {!collection.bannerUrl && collection.bannerMobileUrl && (
        // Solo subió el de celular: se usa en todos los tamaños.
        // eslint-disable-next-line @next/next/no-img-element -- banner subido por la marca
        <img src={collection.bannerMobileUrl} alt={collection.name} className="block w-full h-auto sm:max-h-[60vh] sm:object-cover" />
      )}
      <div className={`max-w-[1600px] mx-auto px-4 sm:px-8 py-10`}>
        {(
          <>
        {!collection.bannerUrl && !collection.bannerMobileUrl && (
          <p className="font-mono text-xs text-brand-accent tracking-widest mb-2">
            COLECCIÓN
          </p>
        )}
        <h1 className="font-display text-2xl font-semibold text-brand-ink mb-2">
          {collection.name}
        </h1>
        {collection.description ? (
          <p className="text-sm text-brand-ink-soft mb-8 max-w-2xl whitespace-pre-line leading-relaxed">{collection.description}</p>
        ) : (
          <div className="mb-6" />
        )}
        {trail && <CollectionTrail trail={trail} basePath={basePath} />}
        {countdownEndsAt && (
          <StoreCountdown endsAt={countdownEndsAt.toISOString()} text={collection.countdownText?.trim() || DEFAULT_COUNTDOWN_TEXT} />
        )}
          </>
        )}

        {products.length === 0 ? (
          <p className="text-sm text-brand-ink-soft text-center py-16">
            Todavía no hay productos en esta colección.
          </p>
        ) : (
          <>
            {<SurtidoNiveles products={cardProducts} />}
            {<CollectionBrowser basePath={basePath} products={cardProducts} categoryOrder={categories?.order} subcategoryOrder={categories?.subOrder} subcategoryParents={categories?.subParent} />}
          </>
        )}
      </div>
      <CollectionSimilar products={recommendations.similar} basePath={basePath} />
      <ExploreThemes collections={recommendations.explore} basePath={basePath} />
      <EndSearchBand brandId={brand.id} basePath={basePath} />
    </div>
  );
}

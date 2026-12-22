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
import { getStoreBasePath } from "@/lib/store-base-path";
import { stripHtml } from "@/lib/sanitize-html";
import { storeCanonical } from "@/lib/store-url";
import { storeShare } from "@/lib/store-share";
import { prisma } from "@/lib/prisma";
import { WholesaleOrderBar } from "@/components/storefront/wholesale-order-bar";
import { ArmaTuPedido, type SurtidoItem } from "@/components/storefront/arma-tu-pedido";
import { getWholesalePaquetes } from "@/server/services/storefront-discovery-service";
import { WHOLESALE_PACK_SIZE } from "@/lib/wholesale-pricing";
import { WholesaleIntro, WholesaleOutro } from "@/components/storefront/wholesale-landing";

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

  const [menuItems, basePath, recommendations] = await Promise.all([
    listStorefrontMenuForShoppers(brand.id),
    getStoreBasePath(slug),
    getCollectionRecommendations(brand.id, collection.slug, { showSoldOut: theme.productListing.showSoldOut }),
  ]);

  // En las colecciones de postales (todas menos «Series de 6 postales» y «Mayoristas») van solo las postales
  // sueltas: las series y los surtidos viven en sus propias colecciones. Pedido del 2026-12-22.
  const keepsBundles = ["series-de-6", "kits-de-6", "mayoristas"].includes(collection.slug);
  const isBundle = (attributes: unknown) => ["Serie", "Kit", "Surtido", "Pack"].includes(String((attributes as Record<string, unknown> | null)?.Tipo ?? ""));
  const products = collection.products.map((p) => p.product).filter((p) => keepsBundles || !isBundle(p.attributes));
  const trail = collectionTrail(menuItems, collection.slug);
  // «Mayoristas» se arma como la portada: franja de postales, atajos, niveles de precio, surtidos y cierre.
  const isWholesale = collection.slug === "mayoristas";
  let wholesaleTiles: { imageUrl: string | null; title: string; text: string; link: string; cta: string; external?: boolean }[] = [];
  let bandImages: string[] = [];
  let surtidos: SurtidoItem[] = [];
  const paquetes = isWholesale ? await getWholesalePaquetes(brand.id, WHOLESALE_PACK_SIZE, { showSoldOut: theme.productListing.showSoldOut }) : [];
  if (isWholesale) {
    const montaje = (await prisma.storefrontSection.findMany({ where: { brandId: brand.id, type: "CUSTOM_BLOCK" } })).find((x) => (x.config as { name?: string } | null)?.name === "Montaje de postales");
    bandImages = ((montaje?.config as { items?: { imageUrl?: string }[] } | null)?.items ?? []).map((i) => i.imageUrl ?? "").filter(Boolean);
    const surtidoProducts = products.filter((p) => (p.attributes as Record<string, unknown> | null)?.Tipo === "Mayoristas");
    const photos = await prisma.productImage.findMany({ where: { productId: { in: surtidoProducts.map((p) => p.id) } }, orderBy: { position: "asc" }, select: { productId: true, url: true } });
    const byProduct = new Map<string, string[]>();
    for (const ph of photos) byProduct.set(ph.productId, [...(byProduct.get(ph.productId) ?? []), ph.url].slice(0, 8));
    surtidos = surtidoProducts.map((p) => ({ ...toCardProduct(p), images: byProduct.get(p.id) ?? [] })).filter((p) => (p.variants?.length ?? 0) > 0);
    const surtido = products.find((p) => (p.attributes as Record<string, unknown> | null)?.Tipo === "Mayoristas");
    const handle = brand.instagramHandle?.replace(/^@/, "");
    wholesaleTiles = [
      { imageUrl: surtido?.imageUrl ?? null, title: "Colecciones enteras", text: "Surtidos de 36: 6 de cada diseño, listos para exhibir", link: "#pedido-surtidos", cta: "Ver colecciones →" },
      ...(paquetes.length > 0 ? [{ imageUrl: bandImages[1] ?? null, title: "Postales sueltas", text: "Escoge tus diseños, en paquetes de 6 del mismo diseño", link: "#pedido-paquetes", cta: "Armar mi surtido →" }] : []),
      ...(handle ? [{ imageUrl: bandImages[3] ?? null, title: "Escríbeme", text: "Por Instagram, para pedidos grandes", link: `https://instagram.com/${handle}`, cta: `@${handle} →`, external: true }] : []),
    ];
  }
  // Cuenta regresiva de la marca (ej. hasta cuándo van unos precios
  // especiales): solo mientras no haya terminado.
  const countdownEndsAt = collection.countdownEndsAt && collection.countdownEndsAt > new Date() ? collection.countdownEndsAt : null;

  return (
    <div className="min-h-screen bg-brand-bg">
      <StoreHeader
        brandSlug={slug}
        brandName={brand.companyName}
        logoUrl={brand.logoUrl}
        basePath={basePath}
        menuItems={menuItems}
      />
      {/* Banner de borde a borde, con versión para celular si la marca la
          subió. Ver conversación del 2026-10-02. */}
      {isWholesale && <WholesaleIntro basePath={basePath} images={bandImages} tiles={wholesaleTiles} />}
      {!isWholesale && collection.bannerUrl && (
        <picture className="block w-full bg-brand-accent-soft">
          {collection.bannerMobileUrl && <source media="(max-width: 639px)" srcSet={collection.bannerMobileUrl} />}
          <img src={collection.bannerUrl} alt={collection.name} className="block w-full h-auto" />
        </picture>
      )}
      {!isWholesale && !collection.bannerUrl && collection.bannerMobileUrl && (
        // Solo subió el de celular: se usa en todos los tamaños.
        // eslint-disable-next-line @next/next/no-img-element -- banner subido por la marca
        <img src={collection.bannerMobileUrl} alt={collection.name} className="block w-full h-auto sm:max-h-[60vh] sm:object-cover" />
      )}
      <div className={`max-w-[1600px] mx-auto px-4 sm:px-8 ${isWholesale ? "py-6" : "py-10"}`}>
        {!isWholesale && (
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
            {!isWholesale && <SurtidoNiveles products={products.map((p) => toCardProduct(p))} />}
            {!isWholesale && <CollectionBrowser basePath={basePath} products={products.map((p) => toCardProduct(p))} />}
          </>
        )}
      </div>
      {isWholesale && (paquetes.length > 0 || surtidos.length > 0) && <ArmaTuPedido paquetes={paquetes} surtidos={surtidos} />}
      {isWholesale && <WholesaleOutro instagramHandle={brand.instagramHandle} />}
      {isWholesale && <WholesaleOrderBar />}
      <CollectionSimilar products={recommendations.similar} basePath={basePath} />
      <ExploreThemes collections={recommendations.explore} basePath={basePath} />
    </div>
  );
}

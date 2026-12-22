import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { getStorefrontTheme } from "@/server/services/brand-theme-service";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { getStoreBasePath } from "@/lib/store-base-path";
import { StoreHeader } from "@/components/storefront/store-header";
import { withSurtidoCategories } from "@/lib/wholesale-categories";
import { collectionTrail } from "@/lib/collection-trail";
import { wholesaleMenu, wholesaleTrail } from "@/lib/wholesale-menu";
import { ArmaTuPedido } from "@/components/storefront/arma-tu-pedido";
import { EndSearchBand } from "@/components/storefront/end-search-band";
import { WholesaleOrderBar } from "@/components/storefront/wholesale-order-bar";
import { getCollectionCategories } from "@/server/services/collection-categories-service";
import { getWholesaleCatalog, paquetesDe } from "@/server/services/wholesale-catalog-service";
import { getPublicBrandCollection } from "@/server/services/brand-collection-service";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; collectionSlug: string }> }): Promise<Metadata> {
  const { slug, collectionSlug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) return {};
  return { title: `Al por mayor · ${titleOf(collectionSlug) ?? "Colección"} — ${brand.companyName}` };
}

function titleOf(slug: string): string | null {
  if (slug === "todas") return "Todas las postales";
  if (slug === "colecciones-enteras") return "Colecciones enteras";
  return null;
}

/// Una colección en la tienda de mayoristas: sus postales sueltas en paquetes de 6, con los mismos filtros de la
/// tienda. Las colecciones enteras (surtidos de 36) no se mezclan con las postales sueltas: tienen su propia
/// página, «colecciones-enteras». Pedido del 2026-12-22.
export default async function WholesaleCollectionPage({ params }: { params: Promise<{ slug: string; collectionSlug: string }> }) {
  const { slug, collectionSlug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();
  const theme = await getStorefrontTheme(brand.id);
  const showSoldOut = theme.productListing.showSoldOut;
  const [basePath, menu, catalog] = await Promise.all([getStoreBasePath(slug), listStorefrontMenuForShoppers(brand.id), getWholesaleCatalog(brand.id, showSoldOut)]);
  if (["mayoristas", "series-de-6", "kits-de-6"].includes(collectionSlug)) redirect(`${basePath}/mayoristas`);

  // «Todas» y «Colecciones enteras» filtran por las categorías de primer nivel del menú (Naturaleza, Religiosas, Destinos…).
  const menuSlug = ["todas", "colecciones-enteras"].includes(collectionSlug) ? "todas-las-postales" : collectionSlug;
  const baseCategories = await getCollectionCategories(brand.id, menu, menuSlug);
  let heading = titleOf(collectionSlug);
  let intro: string | undefined;
  let paquetes = catalog.paquetes;
  let surtidos = catalog.surtidos;
  if (collectionSlug === "colecciones-enteras") {
    paquetes = [];
    intro = "Surtidos de 36 postales: 6 de cada uno de los 6 diseños de la colección, listos para exhibir.";
  } else if (collectionSlug === "todas") {
    surtidos = [];
  } else {
    const collection = await getPublicBrandCollection(brand.id, collectionSlug, { showSoldOut });
    if (!collection) notFound();
    heading = collection.name;
    paquetes = paquetesDe(catalog.paquetes, collection.products.map((p) => p.product.id));
    surtidos = [];
    if (paquetes.length === 0) notFound();
  }

  const categories = withSurtidoCategories(baseCategories, catalog.paquetes, catalog.surtidos);

  return (
    <div className="min-h-screen bg-brand-bg">
      <StoreHeader brandSlug={slug} brandName={brand.companyName} logoUrl={brand.logoUrl} basePath={basePath} menuItems={wholesaleMenu(menu)} wholesale />
      <ArmaTuPedido paquetes={paquetes} surtidos={surtidos} categories={categories} basePath={basePath} trail={collectionSlug === "colecciones-enteras" ? null : wholesaleTrail(collectionTrail(menu, menuSlug))} heading={heading ?? "Colección"} intro={intro} />
      <EndSearchBand brandId={brand.id} basePath={basePath} searchPath={`${basePath}/mayoristas/buscar`} />
      <WholesaleOrderBar />
    </div>
  );
}

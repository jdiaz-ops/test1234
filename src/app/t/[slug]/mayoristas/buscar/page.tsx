import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { getStorefrontTheme } from "@/server/services/brand-theme-service";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { getStoreBasePath } from "@/lib/store-base-path";
import { StoreHeader } from "@/components/storefront/store-header";
import { wholesaleMenu } from "@/lib/wholesale-menu";
import { ArmaTuPedido } from "@/components/storefront/arma-tu-pedido";
import { WholesaleOrderBar } from "@/components/storefront/wholesale-order-bar";
import { getWholesaleCatalog, searchWholesale } from "@/server/services/wholesale-catalog-service";
import { logEmptySearch } from "@/server/services/store-search-service";
import { SearchRequestForm } from "@/components/storefront/search-request-form";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  return { title: brand ? `Buscar al por mayor — ${brand.companyName}` : "Buscar" };
}

/// Buscador de la tienda de mayoristas: solo busca entre lo que se vende por mayor (paquetes de 6 y colecciones
/// enteras). Si no hay nada, anota la palabra y deja que la persona cuente su idea (marcada «Mayorista»).
export default async function WholesaleSearchPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }) {
  const { slug } = await params;
  const { q = "" } = await searchParams;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();
  const theme = await getStorefrontTheme(brand.id);
  const [basePath, menu, catalog] = await Promise.all([getStoreBasePath(slug), listStorefrontMenuForShoppers(brand.id), getWholesaleCatalog(brand.id, theme.productListing.showSoldOut)]);
  const found = searchWholesale(catalog, q);
  const total = found.paquetes.length + found.surtidos.length;
  if (q.trim() && total === 0) await logEmptySearch(brand.id, q);
  return (
    <div className="min-h-screen bg-brand-bg">
      <StoreHeader brandSlug={slug} brandName={brand.companyName} logoUrl={brand.logoUrl} basePath={basePath} menuItems={wholesaleMenu(menu)} wholesale />
      {q.trim() && total > 0 ? (
        <ArmaTuPedido basePath={basePath} paquetes={found.paquetes} surtidos={found.surtidos} heading={`Resultados para "${q}"`} intro={`${total} resultado${total === 1 ? "" : "s"} entre los paquetes de 6 y las colecciones enteras.`} />
      ) : (
        <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
          <form action={`${basePath}/mayoristas/buscar`} method="GET" role="search" className="flex gap-2">
            <input type="search" name="q" defaultValue={q} placeholder="Buscar" autoFocus={!q} className="min-w-0 flex-1 rounded-full border border-brand-line bg-brand-surface px-4 py-2.5 text-sm text-brand-ink" />
            <button type="submit" className="rounded-full bg-brand-ink px-5 py-2 text-sm font-bold text-brand-bg">Buscar</button>
          </form>
          {q.trim() ? (
            <>
              <h1 className="font-display text-2xl font-semibold text-brand-ink">Todavía no tengo postales de &quot;{q}&quot;</h1>
              <p className="text-sm text-brand-ink-soft">Gracias por contármelo: así sé qué te falta para tu vitrina.</p>
              <SearchRequestForm brandSlug={slug} term={q} wholesale />
            </>
          ) : (
            <p className="text-sm text-brand-ink-soft">Escribe una palabra para buscar entre los paquetes y las colecciones.</p>
          )}
        </div>
      )}
      <WholesaleOrderBar />
    </div>
  );
}
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { getStorefrontTheme } from "@/server/services/brand-theme-service";
import { getStoreBasePath } from "@/lib/store-base-path";
import { storeCanonical } from "@/lib/store-url";
import { storeShare } from "@/lib/store-share";
import { prisma } from "@/lib/prisma";
import { WholesaleOrderBar } from "@/components/storefront/wholesale-order-bar";
import { WholesaleIntro, WholesaleOutro } from "@/components/storefront/wholesale-landing";
import { CustomBlockSection } from "@/components/storefront/storefront-sections";
import type { CustomBlockConfig } from "@/lib/storefront-sections";
import { splitStyleFromName } from "@/components/storefront/product-card";
import { shuffled } from "@/lib/shuffle";
import { StoreHeader } from "@/components/storefront/store-header";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { wholesaleMenu } from "@/lib/wholesale-menu";
import { getWholesaleCatalog, getWholesaleThemeTiles, getWholesaleValuesBlock, getWholesaleSearchBlock } from "@/server/services/wholesale-catalog-service";
import { WholesaleRow } from "@/components/storefront/wholesale-row";
import { WholesaleSearchBand } from "@/components/storefront/wholesale-search-band";
import { copFormat } from "@/lib/pack-pricing";
import { WHOLESALE_TIERS } from "@/lib/wholesale-pricing";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) return {};
  const title = `Postales al por mayor — ${brand.companyName}`;
  const description = "Postales para hoteles, hostales y tiendas: pedido mínimo de 36 postales, precios por volumen y envío gratis desde $150.000.";
  return { title, description, openGraph: storeShare(brand, { title, description }), alternates: storeCanonical(brand, "/mayoristas") };
}

/// Portada de la tienda de mayoristas (B2B), armada como la de la tienda pública: franja de postales, cuadros por
/// tema, una fila de colecciones enteras y otra de paquetes de 6, buscador y cierre. Pedido del 2026-12-22.
/// Los productos son los mismos de la tienda; cambia cómo se muestran y se venden.
export default async function WholesalePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();
  const theme = await getStorefrontTheme(brand.id);
  const [basePath, menu, catalog, themeTiles, values, searchBlock] = await Promise.all([
    getStoreBasePath(slug),
    listStorefrontMenuForShoppers(brand.id),
    getWholesaleCatalog(brand.id, theme.productListing.showSoldOut),
    getWholesaleThemeTiles(brand.id),
    getWholesaleValuesBlock(brand.id),
    getWholesaleSearchBlock(brand.id),
  ]);
  const { paquetes, surtidos } = catalog;
  const montaje = (await prisma.storefrontSection.findMany({ where: { brandId: brand.id, type: "CUSTOM_BLOCK" } })).find((x) => (x.config as { name?: string } | null)?.name === "Montaje de postales");
  const bandImages = ((montaje?.config as { items?: { imageUrl?: string }[] } | null)?.items ?? []).map((i) => i.imageUrl ?? "").filter(Boolean);
  const first = WHOLESALE_TIERS[0].unit;
  const tiles = themeTiles.length > 0 ? themeTiles : [{ imageUrl: surtidos[0]?.imageUrl ?? null, title: "Colecciones enteras", text: "Surtidos de 36", link: "/mayoristas/coleccion/colecciones-enteras", cta: "Ver colecciones →" }];

  return (
    <div className="min-h-screen bg-brand-bg">
      <StoreHeader brandSlug={slug} brandName={brand.companyName} logoUrl={brand.logoUrl} basePath={basePath} menuItems={wholesaleMenu(menu)} wholesale />
      <WholesaleIntro basePath={basePath} images={bandImages} tiles={tiles} afterTiles={values ? <CustomBlockSection config={values as unknown as CustomBlockConfig} basePath={basePath} /> : null} />
      <WholesaleRow
        title="Colecciones enteras"
        text="Surtidos de 36: 6 de cada uno de los 6 diseños, listos para exhibir"
        cards={shuffled(surtidos).slice(0, 12).map((s) => ({ key: s.id, imageUrl: s.imageUrl, ...splitStyleFromName(s.name, s.attributes ?? {}), price: `36 postales · ${copFormat(first * 36)}` }))}
        href={`${basePath}/mayoristas/coleccion/colecciones-enteras`}
        endLabel="Ver todas las colecciones →"
        contain
      />
      <WholesaleRow
        title="Postales sueltas"
        text="Escoge tus diseños, en paquetes de 6 del mismo diseño"
        cards={shuffled(paquetes).slice(0, 12).map((p) => ({ key: p.id, imageUrl: p.imageUrl, ...splitStyleFromName(p.name, p.attributes), price: `Paquete de 6 · ${copFormat(first * 6)}` }))}
        href={`${basePath}/mayoristas/coleccion/todas`}
        endLabel="Ver todas las postales →"
      />
      {searchBlock ? (
        <CustomBlockSection config={searchBlock as unknown as CustomBlockConfig} basePath={basePath} searchPath={`${basePath}/mayoristas/buscar`} />
      ) : (
        <WholesaleSearchBand basePath={basePath} />
      )}
      <WholesaleOutro instagramHandle={brand.instagramHandle} />
      <WholesaleOrderBar />
    </div>
  );
}

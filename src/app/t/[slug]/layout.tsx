import { PoweredByBadge } from "@/components/storefront/powered-by-badge";
import { AdPixels } from "@/components/storefront/ad-pixels";
import { AnnouncementBar } from "@/components/storefront/announcement-bar";
import { StoreFooter } from "@/components/storefront/store-footer";
import { HideInWholesale, ShowInWholesale } from "@/components/storefront/wholesale-zone";
import { wholesaleMobileNavUrl } from "@/lib/wholesale-menu";
import { WholesaleConditionsDialog } from "@/components/storefront/wholesale-conditions";
import { WholesaleFooter } from "@/components/storefront/wholesale-footer";
import { HideInCheckout } from "@/components/storefront/hide-in-checkout";
import { PromoPopup } from "@/components/storefront/promo-popup";
import { InterestTracker } from "@/components/storefront/interest-tracker";
import { WhatsAppFloat } from "@/components/storefront/whatsapp-float";
import { MobileBottomNav } from "@/components/storefront/mobile-bottom-nav";
import { CartProvider } from "@/components/storefront/cart-context";
import { CartDrawer } from "@/components/storefront/cart-drawer";
import { StorefrontThemeProvider } from "@/components/storefront/storefront-theme-context";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { storeDescription, storeShare } from "@/lib/store-share";
import { resolveSlugRedirect } from "@/server/services/brand-store-config-service";
import { ROOT_DOMAIN } from "@/lib/subdomain";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { listStorePages } from "@/server/services/store-page-service";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { getStorefrontTheme } from "@/server/services/brand-theme-service";
import { resolvePhotoShape } from "@/server/services/photo-shape-service";
import { getStoreBasePath } from "@/lib/store-base-path";
import {
  themeToCssVars,
  roundedDataAttr,
  buildGoogleFontsUrl,
  sanitizeCustomCss,
} from "@/lib/brand-theme";

/// Envuelve TODA la vitrina pública de una marca — acá se aplica el tema
/// publicado (colores/tipografía vía variables CSS, sin tocar un solo
/// componente de abajo), la barra de anuncio, el footer (nuevo, no
/// existía) y el pop-up promocional. Ver conversación del 2026-09-14,
/// recorrido completo del editor de diseño de Tiendanube — esto es el
/// motor que aplica lo que se configura en /marca/tienda/diseno.
/// La pestaña del navegador muestra el ícono de la marca (o su logo), no
/// el de Marcolini. El favicon.ico de Marcolini vive en public/ (no en
/// app/) justamente para que esto lo pueda reemplazar: el de app/ se pega
/// en todas las páginas sin importar lo que diga acá.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) return {};
  const icon = brand.faviconUrl || brand.logoUrl;
  // Lo que comparte cualquier página de la tienda que no traiga el suyo
  // (sin esto heredaba el de Marcolini, ver store-share.ts).
  return {
    description: storeDescription(brand),
    openGraph: storeShare(brand),
    // Verificación de dueño en Google Search Console y Pinterest (se activa al poner la clave en Vercel).
    verification: {
      ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
      other: {
        ...(process.env.PINTEREST_SITE_VERIFICATION ? { "p:domain_verify": process.env.PINTEREST_SITE_VERIFICATION } : {}),
        // Verificación del dominio en Meta (código público, no es un secreto). Solo la marca dueña del dominio.
        ...(slug === "lapalmeraviajera" ? { "facebook-domain-verification": "h3hau1zkwo0nssvr42f7mwf7vdqbwo" } : {}),
      },
    },
    ...(icon ? { icons: { icon, apple: icon } } : {}),
  };
}

export default async function StorefrontLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);

  // Sin marca (slug inválido) — el page.tsx correspondiente llama
  // notFound(), pero el layout igual se renderiza por encima de ese
  // boundary, así que queda un fallback simple sin tema ni footer.
  if (!brand) {
    // ¿Es un link viejo de una tienda a la que se le cambió el link? Lleva
    // a la misma página en el link nuevo. Ver BrandSlugRedirect.
    const newSlug = await resolveSlugRedirect(slug);
    if (newSlug) {
      const path = (await headers()).get("x-marcolini-path") ?? "/";
      redirect(`https://${newSlug}.${ROOT_DOMAIN}${path.startsWith("/") ? path : "/"}`);
    }
    return (
      <>
        {children}
        <PoweredByBadge />
      </>
    );
  }

  const [savedTheme, menuItemsRaw, basePath, pagesRaw] = await Promise.all([
    getStorefrontTheme(brand.id),
    listStorefrontMenuForShoppers(brand.id),
    getStoreBasePath(slug),
    listStorePages(brand.id),
  ]);
  // Forma de las fotos en "Automática": la que más usan las fotos de la
  // tienda (medida y guardada aparte, ver photo-shape-service.ts).
  const theme =
    savedTheme.productListing.imageRatio === "auto"
      ? { ...savedTheme, productListing: { ...savedTheme.productListing, imageRatio: resolvePhotoShape(brand) } }
      : savedTheme;
  const menuItems = menuItemsRaw;
  // Las páginas propias (políticas, quiénes somos) van en la segunda
  // columna del pie de página — ver StoreFooter.
  const pages = pagesRaw.map((p) => ({ title: p.title, slug: p.slug }));

  const cssVars = themeToCssVars(theme);
  const fontsUrl = buildGoogleFontsUrl([
    theme.typography.headingFont,
    theme.typography.bodyFont,
    ...(theme.announcementBar.font ? [theme.announcementBar.font] : []),
  ]);
  const customCss = theme.customCss ? sanitizeCustomCss(theme.customCss) : "";

  return (
    <>
      {fontsUrl && <link rel="stylesheet" href={fontsUrl} />}
      {customCss && <style dangerouslySetInnerHTML={{ __html: customCss }} />}
      {/* Píxeles de Meta/TikTok de la marca, si los configuró (Configuración
          → Píxeles de anuncios). */}
      <AdPixels
        metaPixelId={brand.metaPixelId}
        tiktokPixelId={brand.tiktokPixelId}
        googleAnalyticsId={brand.googleAnalyticsId}
      />
      <StorefrontThemeProvider theme={theme}>
        {/* Un solo CartProvider para toda la vitrina — antes cada página
            armaba el suyo, duplicado; acá arriba lo pueden usar tanto el
            contenido (children) como el navegador móvil y el drawer del
            carrito, que viven al mismo nivel. Ver conversación del
            2026-09-14 (carrito en drawer, no navega a /carrito). */}
        <CartProvider brandSlug={slug}>
          {/* Todo lo de la tienda vive dentro de este contenedor, que es el
              que aplica los colores y letras de la marca (cssVars). Antes el
              panel del carrito y el sello "Creado con Marcolini" quedaban
              afuera: salían con los colores por defecto de Marcolini (rosado)
              y, debajo del contenido, se veía una franja de ese fondo. Ver
              conversación del 2026-10-01.
              overflow-x-clip: si algo queda más ancho que la pantalla (una
              tabla o una palabra larga en una descripción, CSS de la marca),
              se corta acá en vez de dejar mover la página de lado en el
              celular (2026-10-19). A diferencia de overflow-hidden no rompe
              el encabezado pegado arriba. */}
          <div
            data-storefront-root
            data-rounded={roundedDataAttr(theme)}
            style={cssVars as React.CSSProperties}
            className={`min-h-screen overflow-x-clip bg-brand-bg ${theme.mobileNav.enabled ? "pb-16 sm:pb-0" : ""}`}
          >
            <HideInWholesale>
              <AnnouncementBar config={theme.announcementBar} colors={theme.colors} />
            </HideInWholesale>
            {children}
            <ShowInWholesale>
              <WholesaleFooter basePath={basePath} brandSlug={slug} brandName={brand.companyName} logoUrl={brand.logoUrl} phone={brand.phone} instagramHandle={brand.instagramHandle} />
            </ShowInWholesale>
            <HideInWholesale>
            <HideInCheckout>
              <StoreFooter
                config={theme.footer}
                colors={theme.colors}
                phone={brand.phone}
                websiteUrl={brand.websiteUrl}
                instagramHandle={brand.instagramHandle}
                tiktokHandle={brand.tiktokHandle}
                menuItems={menuItems}
                pages={pages}
                basePath={basePath}
                brandSlug={slug}
                brandName={brand.companyName}
                logoUrl={brand.logoUrl}
              />
            </HideInCheckout>
            </HideInWholesale>
            <HideInWholesale>
              <PromoPopup config={theme.popup} brandSlug={slug} />
            </HideInWholesale>
            <InterestTracker brandSlug={slug} />
            <HideInCheckout>
              <WhatsAppFloat config={theme.whatsapp} aboveBottomNav={theme.mobileNav.enabled} />
            </HideInCheckout>
            <HideInWholesale>
              <MobileBottomNav config={theme.mobileNav} basePath={basePath} />
            </HideInWholesale>
            <ShowInWholesale>
              <MobileBottomNav conditions config={{ ...theme.mobileNav, items: theme.mobileNav.items.map((i) => ({ ...i, url: wholesaleMobileNavUrl(i.url) })) }} basePath={basePath} />
              <WholesaleConditionsDialog />
            </ShowInWholesale>
            <PoweredByBadge />
            <CartDrawer brandSlug={slug} basePath={basePath} />
          </div>
        </CartProvider>
      </StorefrontThemeProvider>
    </>
  );
}

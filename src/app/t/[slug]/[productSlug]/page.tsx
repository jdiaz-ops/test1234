import type { Metadata } from "next";
import { TrackViewContent } from "@/components/storefront/pixel-events";
import { notFound, permanentRedirect } from "next/navigation";
import { resolveRedirect } from "@/server/services/storefront-redirect-service";
import {
  getStorefrontBrand,
  getStorefrontProduct,
  getRelatedProducts,
  findStorefrontProductByShopifyHandle,
} from "@/server/services/store-order-service";
import { StoreHeader } from "@/components/storefront/store-header";
import { QuantityAddToCart } from "@/components/storefront/quantity-add-to-cart";
import { ProductReviews, Stars } from "@/components/storefront/product-reviews";
import { getProductReviews } from "@/server/services/product-review-service";
import { REVIEWS_ENABLED } from "@/lib/features";
import { VariantPicker } from "@/components/storefront/variant-picker";
import { ProductGallery } from "@/components/storefront/product-gallery";
import { FloatingAddToCartBar } from "@/components/storefront/floating-add-to-cart-bar";
import { PurchaseQuantityProvider } from "@/components/storefront/purchase-quantity";
import { ProductCard, ProductPrice, toCardProduct } from "@/components/storefront/product-card";
import { getStoreBasePath } from "@/lib/store-base-path";
import { sanitizeProductDescription, stripHtml } from "@/lib/sanitize-html";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { getStorefrontTheme } from "@/server/services/brand-theme-service";
import { getKitOption, getSiblingProducts } from "@/server/services/product-sibling-service";
import { codeColor } from "@/lib/variant-colors";
import { getFreeShippingThreshold } from "@/server/services/shipping-zone-service";
import { KitOnly, SiblingProducts } from "@/components/storefront/sibling-products";
import { ExploreSurtidos, ExploreThemes } from "@/components/storefront/explore-themes";
import { CompleteSet } from "@/components/storefront/complete-set";
import { ArmaTuSurtido } from "@/components/storefront/arma-tu-surtido";
import { ProductHighlights } from "@/components/storefront/product-highlights";
import { SectionNav } from "@/components/storefront/section-nav";
import { parseLpv } from "@/lib/palmera-afinidad";
import { readProductAttributes } from "@/lib/product-attributes";
import { getCompleteSet, getWholesaleDesigns, getExploreCollections, getExploreSurtidos, getThematicRelated } from "@/server/services/storefront-discovery-service";
import { TRUST_ICON_OPTIONS } from "@/lib/brand-theme";
import { storeCanonical } from "@/lib/store-url";
import { storeShare } from "@/lib/store-share";
import { StoreCountdown } from "@/components/storefront/store-countdown";
import { DEFAULT_PRODUCT_COUNTDOWN_TEXT } from "@/lib/countdown";
import { IconCheck } from "@/components/marketing/icons";
import { JsonLd } from "@/components/storefront/json-ld";
import { breadcrumbJsonLd, productJsonLd } from "@/lib/seo-jsonld";
import { publicStoreUrl } from "@/lib/store-url";
import { listShippingZones } from "@/server/services/shipping-zone-service";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; productSlug: string }>;
}): Promise<Metadata> {
  const { slug, productSlug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) return {};
  const product = await getStorefrontProduct(brand.id, productSlug);
  if (!product) return {};
  const title = `${product.name} — ${brand.companyName}`;
  const description = product.description ? stripHtml(product.description) : undefined;
  return {
    title,
    description,
    // Al compartir el producto (o en un anuncio que lleva a él): su
    // nombre, su descripción y su foto.
    openGraph: storeShare(brand, {
      title,
      description,
      image: product.images[0]?.url ?? product.imageUrl,
    }),
    alternates: storeCanonical(brand, `/${product.slug ?? productSlug}`),
  };
}

export default async function StorefrontProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; productSlug: string }>;
  /// Con ?Estilo=Óleo (el nombre de la opción y su valor) la variante llega
  /// ya escogida: así «Colección de 6» desde una postal en Óleo abre el kit en Óleo.
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug, productSlug } = await params;
  const query = await searchParams;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();

  const product = await getStorefrontProduct(brand.id, productSlug);
  if (!product) {
    // URL vieja de Shopify (o de antes de que el editor conservara el
    // slug) → manda al slug actual del mismo producto. Ver
    // findStorefrontProductByShopifyHandle.
    const byHandle = await findStorefrontProductByShopifyHandle(brand.id, productSlug);
    if (byHandle?.slug && byHandle.slug !== productSlug) {
      permanentRedirect(`${await getStoreBasePath(slug)}/${byHandle.slug}`);
    }
    // Slug que se renombró (p. ej. kit-de-6… → serie-de-6…): redirección permanente.
    const renamed = await resolveRedirect(brand.id, `/${productSlug}`);
    if (renamed && renamed !== `/${productSlug}`) permanentRedirect(`${await getStoreBasePath(slug)}${renamed}`);
    notFound();
  }
  if (!product.available) notFound();

  const outOfStock = product.stock != null && product.stock <= 0;
  const isService = product.type === "SERVICE";
  const isDigital = product.type === "DIGITAL";
  const theme = await getStorefrontTheme(brand.id);
  const stock = { showSoldOut: theme.productListing.showSoldOut };
  const [basePath, menuItems, relatedProducts, reviewData, siblings, kit, freeShippingFrom, exploreCollections, exploreSurtidos, completeSet, wholesaleDesigns] = await Promise.all([
    getStoreBasePath(slug),
    listStorefrontMenuForShoppers(brand.id),
    getThematicRelated(brand.id, product.id, 4, stock).then((thematic) => thematic ?? getRelatedProducts(brand.id, product.id, 4, stock)),
    REVIEWS_ENABLED ? getProductReviews(product.id) : null,
    getSiblingProducts(brand.id, product, stock),
    getKitOption(brand.id, product.id),
    product.type === "PHYSICAL" ? getFreeShippingThreshold(brand.id) : null,
    getExploreCollections(brand.id, product.id, 8, stock),
    getExploreSurtidos(brand.id, product.id, 8, stock),
    getCompleteSet(brand.id, product.id, stock),
    getWholesaleDesigns(brand.id, product.id, product.name, stock),
  ]);
  const { productDetail } = theme;
  // «Lo esencial» de las postales, series y surtidos de La Palmera Viajera.
  const lpv = parseLpv(product.externalId);
  const attrs = readProductAttributes(product.attributes);
  const highlightRows = lpv
    ? [
        lpv.kind === "postal"
          ? { label: "Qué es", value: "Postal vertical de 10 × 15 cm, para decorar, guardar o regalar" }
          : lpv.kind === "serie"
            ? { label: "Qué incluye", value: "6 postales de 10 × 15 cm, una de cada diseño" }
            : { label: "Qué incluye", value: "Surtido de 36, 72 o 144 postales de 10 × 15 cm, repartidas en los 6 diseños" },
        attrs["Estilo"] ? { label: "Estilo", value: attrs["Estilo"] } : null,
        attrs["Colección"] ? { label: "Colección", value: attrs["Colección"] } : null,
        attrs["Destino"] || attrs["Tema"] ? { label: attrs["Destino"] ? "Destino" : "Tema", value: (attrs["Destino"] ?? attrs["Tema"])! } : null,
        lpv.kind === "surtido" ? { label: "Para", value: "Hoteles, hostales y tiendas" } : null,
      ].filter((r): r is { label: string; value: string } => r != null)
    : [];
  const navItems = [
    ...(highlightRows.length > 0 || product.description ? [{ id: "detalles", label: "Detalles" }] : []),
    ...(relatedProducts.length > 0 || exploreCollections.length > 0 || exploreSurtidos.length > 0 ? [{ id: "explorar", label: "Explorar" }] : []),
    ...(reviewData ? [{ id: "opiniones", label: "Opiniones" }] : []),
  ];
  const savedAmountPercent =
    productDetail.showSavedAmount && product.compareAtPrice && !product.hasVariants
      ? Math.round(
          (1 - Number(product.price) / Number(product.compareAtPrice)) * 100,
        )
      : null;
  const activePurchaseInfo = productDetail.purchaseInfo.filter((i) => i.show && (i.title || i.description));
  // Página del producto (pedido del 2026-12-07): "Qué incluye" y la cuenta
  // regresiva van arriba del botón de comprar; la cuenta, solo mientras
  // no haya terminado.
  const includes = product.includesItems.map((item) => item.trim()).filter(Boolean);
  const countdownEndsAt = product.countdownEndsAt && product.countdownEndsAt > new Date() ? product.countdownEndsAt : null;

  // Datos estructurados (Google Shopping/Imágenes y Rich Pins de Pinterest): solo datos reales del producto.
  const storeUrl = publicStoreUrl(brand);
  const prices = [Number(product.price), ...product.variants.map((v) => (v.price != null ? Number(v.price) : Number(product.price)))];
  // Tarifa de envío nacional real: la tarifa con costo más barata de la zona que cubre "el resto de Colombia" (o la más amplia).
  const shippingZones = product.type === "PHYSICAL" ? await listShippingZones(brand.id) : [];
  const nationalZone = shippingZones.find((z) => z.regions.includes("*")) ?? [...shippingZones].sort((a, b) => b.regions.length - a.regions.length)[0];
  const paidRates = (nationalZone?.rates ?? []).filter((r) => !r.pendingPrice && Number(r.price) > 0).map((r) => Number(r.price));
  const shippingPrice = paidRates.length > 0 ? Math.min(...paidRates) : null;
  const productLd =
    storeUrl && product.slug && product.type === "PHYSICAL"
      ? [
          productJsonLd({
            name: product.name,
            url: `${storeUrl}/${product.slug}`,
            description: product.description ? stripHtml(product.description) : null,
            images: [product.imageUrl, ...product.images.map((i) => i.url)].filter((u): u is string => Boolean(u)),
            sku: product.sku,
            brand: brand.companyName,
            category: attrs["Tema"] ?? null,
            price: Math.min(...prices),
            highPrice: product.hasVariants ? Math.max(...prices) : null,
            available: !outOfStock,
            shippingPrice,
            returnDays: slug === "lapalmeraviajera" ? 7 : null,
            reviews: reviewData,
          }),
          breadcrumbJsonLd([
            { name: brand.companyName, url: storeUrl },
            { name: product.name, url: `${storeUrl}/${product.slug}` },
          ]),
        ]
      : null;

  return (
    // La cantidad (− 1 +) la comparten la fila de compra y la barra flotante.
    <PurchaseQuantityProvider>
    <div className="min-h-screen bg-brand-bg">
        {productLd && <JsonLd data={productLd} />}
        <TrackViewContent id={product.id} name={product.name} price={Number(product.price)} group={product.hasVariants} />
        <StoreHeader
          brandSlug={slug}
          brandName={brand.companyName}
          logoUrl={brand.logoUrl}
          basePath={basePath}
          menuItems={menuItems}
        />
        {/* grid-cols-1 explícito en celular: sin plantilla de columnas, la
            columna implícita crece hasta el ancho real de la foto (las de
            Shopify son de 2000px+) y la página se desborda de lado.
            Tailwind arma las columnas con minmax(0, 1fr), que es lo que lo
            evita. Ver conversación del 2026-09-30. */}
        <div className="max-w-[1600px] mx-auto px-4 sm:px-8 py-10 grid grid-cols-1 sm:grid-cols-2 gap-8 lg:gap-14">
          <div className="min-w-0">
            <ProductGallery
              portrait={theme.productListing.imageRatio === "portrait"}
              images={
                product.images.length > 0
                  ? product.images.map((img) => img.url)
                  : product.imageUrl
                    ? [product.imageUrl]
                    : []
              }
              alt={product.name}
              productId={product.id}
              cart={isService || isDigital || outOfStock ? undefined : { id: product.id, slug: product.slug ?? "", name: product.name, price: Number(product.price), compareAtPrice: product.compareAtPrice != null ? Number(product.compareAtPrice) : null, imageUrl: product.imageUrl, stock: product.stock, type: product.type, hasVariants: product.hasVariants, priceFrom: product.hasVariants }}
            />
          </div>
          <div className="flex flex-col gap-4">
            <div>
              <p className="font-mono text-xs text-brand-accent tracking-widest mb-1">
                {isService
                  ? "SERVICIO"
                  : isDigital
                    ? "PRODUCTO DIGITAL"
                    : brand.companyName.toUpperCase()}
              </p>
              <h1 className="font-display text-2xl font-semibold text-brand-ink">
                {product.name}
              </h1>
              {reviewData && reviewData.count > 0 && (
                <a href="#opiniones" className="mt-1 inline-flex items-center gap-2 text-xs text-brand-ink-soft hover:underline">
                  <Stars value={reviewData.average} />
                  {reviewData.count} {reviewData.count === 1 ? "opinión" : "opiniones"}
                </a>
              )}
            </div>

            {!product.hasVariants && (
              <div className="flex items-center gap-3 flex-wrap">
                <ProductPrice
                  price={Number(product.price)}
                  compareAtPrice={product.compareAtPrice != null ? Number(product.compareAtPrice) : null}
                  className="text-2xl"
                />
                {savedAmountPercent != null && savedAmountPercent > 0 && (
                  <span
                    className="text-xs font-medium rounded-full px-2 py-0.5"
                    style={{ background: "var(--brand-highlight)", color: "#fff" }}
                  >
                    Ahorras {savedAmountPercent}%
                  </span>
                )}
              </div>
            )}

            {siblings.length > 0 && (
              <div className="space-y-3">
                {siblings.map((group, i) => (
                  <SiblingProducts key={group.axis} siblings={group} basePath={basePath} kit={i === 0 ? kit : null} />
                ))}
              </div>
            )}
            {siblings.length === 0 && kit && <KitOnly kit={kit} basePath={basePath} />}

            {isService && (
              <div className="rounded-xl border border-brand-line p-3 space-y-1.5 text-sm">
                <p className="text-brand-ink">
                  {product.serviceModality === "PRESENCIAL"
                    ? "📍 Presencial"
                    : "💻 Virtual (por videollamada)"}
                  {product.serviceDurationMinutes
                    ? ` · ${product.serviceDurationMinutes} min`
                    : ""}
                </p>
                {product.serviceLocation && (
                  <p className="text-brand-ink-soft text-xs">
                    {product.serviceModality === "PRESENCIAL"
                      ? product.serviceLocation
                      : "Te llega el link de la videollamada al confirmar tu reserva."}
                  </p>
                )}
              </div>
            )}

            {isDigital && (
              <div className="rounded-xl border border-brand-line p-3 text-sm text-brand-ink-soft">
                📎 Recibes el link de descarga/acceso apenas se confirme tu
                pago — no se envía nada físico.
              </div>
            )}

            {includes.length > 0 && (
              <div className="rounded-xl border border-brand-line bg-brand-surface p-4">
                <p className="mb-2.5 text-sm font-semibold text-brand-ink">{product.includesTitle?.trim() || "Qué incluye"}</p>
                <ul className="space-y-2">
                  {includes.map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm text-brand-ink">
                      <IconCheck className="mt-px h-[18px] w-[18px] shrink-0 text-brand-accent" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {countdownEndsAt && (
              <StoreCountdown
                variant="compact"
                endsAt={countdownEndsAt.toISOString()}
                text={product.countdownText?.trim() || DEFAULT_PRODUCT_COUNTDOWN_TEXT}
              />
            )}

            {!product.hasVariants && (
              <>
                {outOfStock ? (
                  <p className="text-sm text-brand-ink-soft">
                    {isService
                      ? "Sin cupos disponibles por ahora."
                      : "Este producto está agotado por ahora."}
                  </p>
                ) : productDetail.showStock && product.stock != null ? (
                  <p className="text-xs text-brand-ink-soft">
                    {product.stock}{" "}
                    {isService ? "cupos disponibles" : "disponibles"}
                  </p>
                ) : null}

                <QuantityAddToCart
                  product={{
                    id: product.id,
                    slug: product.slug ?? "",
                    name: product.name,
                    price: Number(product.price),
                    imageUrl: product.imageUrl,
                    stock: product.stock,
                    type: product.type,
                  }}
                />
              </>
            )}

            {product.hasVariants && (
              <>
                <VariantPicker
                  preselect={Object.fromEntries(
                    product.optionNames.flatMap((name, idx) => {
                      const value = query[name];
                      if (typeof value === "string" && value) return [[name, value]];
                      // Los packs abren con el más chico escogido (el Starter): sus fotos, su precio y su descripción.
                      if (codeColor(name, 0) && product.optionNames.length === 1) {
                        const first = product.variants[0]?.[`option${idx + 1}Value` as "option1Value"];
                        if (first) return [[name, first]];
                      }
                      return [];
                    }),
                  )}
                  productId={product.id}
                  productSlug={product.slug ?? ""}
                  productName={product.name}
                  basePrice={Number(product.price)}
                  baseImageUrl={product.imageUrl}
                  optionNames={product.optionNames}
                  basePath={basePath}
                  variants={product.variants.map((v) => ({
                    id: v.id,
                    option1Value: v.option1Value,
                    option2Value: v.option2Value,
                    option3Value: v.option3Value,
                    price: v.price != null ? Number(v.price) : null,
                    imageUrl: v.imageUrl,
                    images: v.images,
                    stock: v.stock,
                  }))}
                />
              </>
            )}

            {/* Marca invisible justo debajo del botón principal — la
                barra flotante de abajo la observa para saber cuándo
                aparecer (cuando este punto sale del viewport). */}
            <div id="pdp-cta-sentinel" />

            {freeShippingFrom != null && (
              <div className="flex items-center gap-3 rounded-xl border border-brand-line bg-brand-surface px-4 py-3 text-sm text-brand-ink">
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-brand-accent" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 6.5h11v9H3z" />
                  <path d="M14 9.5h4l3 3v3h-7" />
                  <circle cx="7.5" cy="17" r="1.8" />
                  <circle cx="17.5" cy="17" r="1.8" />
                </svg>
                <p>
                  Envío gratis por compras superiores a <span className="font-semibold">${freeShippingFrom.toLocaleString("es-CO")}</span>
                </p>
              </div>
            )}

            {completeSet && (
              <CompleteSet
            kind={completeSet.kind}
            self={{ id: product.id, slug: product.slug ?? "", name: product.name, shortName: product.name.replace(/^Postal\s+/i, "").replace(/^Serie de 6 postales · /, "").split(" · ")[0], imageUrl: product.imageUrl, price: Number(product.price), compareAtPrice: product.compareAtPrice != null ? Number(product.compareAtPrice) : null, stock: product.stock }}
            items={completeSet.items}
            basePath={basePath}
          />
            )}

            {activePurchaseInfo.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                {activePurchaseInfo.map((item, i) => {
                  const emoji = TRUST_ICON_OPTIONS.find((o) => o.value === item.icon)?.emoji;
                  return (
                    <div key={i} className="flex items-start gap-2 text-xs">
                      {emoji && <span>{emoji}</span>}
                      <div>
                        {item.title && <p className="font-medium text-brand-ink">{item.title}</p>}
                        {item.description && <p className="text-brand-ink-soft">{item.description}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {wholesaleDesigns && <ArmaTuSurtido styles={wholesaleDesigns.styles} currentLetter={wholesaleDesigns.currentLetter} />}

        <SectionNav items={navItems} />
        <div id="detalles" className="scroll-mt-14">
          <ProductHighlights rows={highlightRows} />
        </div>

        {/* La descripción va debajo de foto + compra, a todo el ancho y con
            el título centrado — como en la tienda Shopify de referencia
            (la marca: "y debajo la caja de descripción"). Antes iba en la
            columna derecha, entre el precio y el botón. Ver conversación
            del 2026-09-30. */}
        {product.description && (
          <section className="max-w-[1600px] mx-auto px-4 sm:px-8 pb-14">
            <h2 className="font-display text-xl font-bold uppercase tracking-wide text-brand-ink text-center mb-6">
              Descripción
            </h2>
            <div
              className={`rich-text-content ${product.largeDescription ? "text-base sm:text-lg" : "text-sm"} text-brand-ink max-w-5xl mx-auto`}
              // Ya viene saneado desde brand-store-product-service.ts al
              // guardar — se vuelve a sanear acá por si algún otro camino
              // de escritura (ej. una futura sincronización) se lo salta.
              dangerouslySetInnerHTML={{
                __html: sanitizeProductDescription(product.description),
              }}
            />
          </section>
        )}

        {reviewData && (
          <ProductReviews
            brandSlug={slug}
            productId={product.id}
            average={reviewData.average}
            count={reviewData.count}
            reviews={reviewData.reviews.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))}
          />
        )}

        {productDetail.floatingAddToCart && (
          <FloatingAddToCartBar
            sentinelId="pdp-cta-sentinel"
            hasVariants={product.hasVariants}
            bottomOffsetClass={theme.mobileNav.enabled ? "bottom-16 sm:bottom-0" : "bottom-0"}
            product={{
              id: product.id,
              slug: product.slug ?? "",
              name: product.name,
              price: Number(product.price),
              imageUrl: product.imageUrl,
              stock: product.stock,
              type: product.type,
            }}
          />
        )}

        <div id="explorar" className="scroll-mt-14">
        {relatedProducts.length > 0 && (
          <div className="max-w-[1600px] mx-auto px-4 sm:px-8 pb-14">
            <h2 className="font-display text-lg font-semibold text-brand-ink mb-4">
              {productDetail.relatedTitles.alternative}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              {relatedProducts.map((p) => (
                <ProductCard key={p.id} product={toCardProduct(p)} basePath={basePath} />
              ))}
            </div>
          </div>
        )}

        <ExploreThemes collections={exploreCollections} basePath={basePath} />
        <ExploreSurtidos products={exploreSurtidos} basePath={basePath} />
        </div>
    </div>
    </PurchaseQuantityProvider>
  );
}

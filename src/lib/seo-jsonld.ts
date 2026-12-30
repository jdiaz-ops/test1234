/// Datos estructurados (schema.org) para Google (resultados enriquecidos, Shopping, Imágenes) y Pinterest
/// (Rich Pins leen el Product de la página). Solo datos reales de la tienda: sin calificaciones ni
/// políticas inventadas. Pedido del 2026-12-22 (SEO y Pinterest).

type Json = Record<string, unknown>;

const clean = (value: Json): Json => Object.fromEntries(Object.entries(value).filter(([, v]) => v != null && v !== "" && !(Array.isArray(v) && v.length === 0)));

export function organizationJsonLd(input: { name: string; url: string; logoUrl?: string | null; description?: string | null; sameAs?: string[] }): Json {
  return clean({
    "@context": "https://schema.org",
    "@type": "Organization",
    name: input.name,
    url: input.url,
    logo: input.logoUrl,
    description: input.description,
    sameAs: input.sameAs,
  });
}

export function websiteJsonLd(input: { name: string; url: string }): Json {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: input.name,
    url: input.url,
    inLanguage: "es-CO",
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${input.url}/buscar?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbJsonLd(items: { name: string; url: string }[]): Json {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({ "@type": "ListItem", position: i + 1, name: item.name, item: item.url })),
  };
}

export function productJsonLd(input: {
  name: string;
  url: string;
  description?: string | null;
  images: string[];
  sku?: string | null;
  brand: string;
  category?: string | null;
  /// Precio actual en COP; con variantes, el menor y el mayor.
  price: number;
  highPrice?: number | null;
  available: boolean;
  /// Tarifa de envío nacional real de la tienda (COP), si la hay.
  shippingPrice?: number | null;
  /// Política de cambios de la tienda: días para reportar y cambio por otra postal (La Palmera, pedido del 2026-12-30).
  returnDays?: number | null;
  /// Opiniones reales aprobadas: promedio, cantidad y las últimas.
  reviews?: { average: number; count: number; reviews: { authorName: string; rating: number; body: string | null; createdAt: Date }[] } | null;
}): Json {
  const availability = `https://schema.org/${input.available ? "InStock" : "OutOfStock"}`;
  const range = input.highPrice != null && input.highPrice > input.price;
  const shippingDetails =
    input.shippingPrice != null && input.shippingPrice > 0
      ? {
          "@type": "OfferShippingDetails",
          shippingRate: { "@type": "MonetaryAmount", value: input.shippingPrice, currency: "COP" },
          shippingDestination: { "@type": "DefinedRegion", addressCountry: "CO" },
        }
      : undefined;
  const hasMerchantReturnPolicy = input.returnDays
    ? {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "CO",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: input.returnDays,
        returnMethod: "https://schema.org/ReturnByMail",
        refundType: "https://schema.org/ExchangeRefund",
      }
    : undefined;
  const offers = range
    ? { "@type": "AggregateOffer", priceCurrency: "COP", lowPrice: input.price, highPrice: input.highPrice, availability, url: input.url, shippingDetails, hasMerchantReturnPolicy }
    : { "@type": "Offer", priceCurrency: "COP", price: input.price, availability, url: input.url, itemCondition: "https://schema.org/NewCondition", shippingDetails, hasMerchantReturnPolicy };
  const rv = input.reviews && input.reviews.count > 0 ? input.reviews : null;
  const aggregateRating = rv ? { "@type": "AggregateRating", ratingValue: Math.round(rv.average * 10) / 10, reviewCount: rv.count } : undefined;
  const review = rv?.reviews.slice(0, 5).map((r) => ({
    "@type": "Review",
    author: { "@type": "Person", name: r.authorName },
    reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 },
    datePublished: r.createdAt.toISOString().slice(0, 10),
    reviewBody: r.body ?? undefined,
  }));
  return clean({
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    url: input.url,
    description: input.description?.slice(0, 500),
    image: Array.from(new Set(input.images)).slice(0, 10),
    sku: input.sku,
    brand: { "@type": "Brand", name: input.brand },
    category: input.category,
    offers,
    aggregateRating,
    review,
  });
}

export function collectionJsonLd(input: { name: string; url: string; description?: string | null; image?: string | null; items: { name: string; url: string; image?: string | null }[] }): Json {
  return clean({
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: input.name,
    url: input.url,
    description: input.description?.slice(0, 300),
    image: input.image,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: input.items.slice(0, 50).map((item, i) => clean({ "@type": "ListItem", position: i + 1, url: item.url, name: item.name, image: item.image })),
    },
  });
}

/// Texto listo para `<script type="application/ld+json">`: escapa `<` para que ningún texto cierre la etiqueta.
export function jsonLdText(data: Json | Json[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

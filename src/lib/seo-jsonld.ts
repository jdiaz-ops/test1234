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
}): Json {
  const availability = `https://schema.org/${input.available ? "InStock" : "OutOfStock"}`;
  const range = input.highPrice != null && input.highPrice > input.price;
  const offers = range
    ? { "@type": "AggregateOffer", priceCurrency: "COP", lowPrice: input.price, highPrice: input.highPrice, availability, url: input.url }
    : { "@type": "Offer", priceCurrency: "COP", price: input.price, availability, url: input.url, itemCondition: "https://schema.org/NewCondition" };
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

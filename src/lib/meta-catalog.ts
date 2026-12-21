/// Catálogo de productos para Meta (Commerce Manager: anuncios de Facebook e
/// Instagram y tienda de Instagram), como feed RSS 2.0 que Meta lee solo
/// cada cierto tiempo (pedido del 2026-12-18). Un producto con opciones sale
/// como un artículo por opción, todos con el mismo `item_group_id`.
/// https://www.facebook.com/business/help/120325381656392

export type MetaCatalogItem = {
  /// El mismo id que manda el píxel de la tienda (id del producto, o de la
  /// opción si el producto tiene opciones): así Meta empareja cada evento con
  /// su artículo. El código del producto va aparte, como mpn.
  id: string;
  mpn?: string | null;
  groupId: string | null;
  title: string;
  description: string;
  link: string;
  imageLink: string;
  additionalImages: string[];
  /// Precio de lista (el que va tachado si hay uno de oferta) en COP.
  price: number;
  /// Precio de oferta, solo si es menor al de lista.
  salePrice: number | null;
  /// null = sin control de inventario (siempre disponible).
  stock: number | null;
  brand: string;
  productType: string | null;
  /// Etiquetas para armar sets por regla en Commerce Manager (custom_label_0 a 4).
  labels?: (string | null)[];
  /// Valor de la opción («Starter · 36 postales»), si el artículo es una opción.
  option: { name: string; value: string } | null;
};

export const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/// Texto plano de una descripción con HTML, sin pasarse de lo que Meta acepta.
export function plainText(html: string | null | undefined, max = 5000): string {
  const text = (html ?? "")
    .replace(/<\/(p|li|h[1-6]|div|ul|ol)>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

const cop = (n: number) => `${Math.round(n)} COP`;

export function buildMetaCatalogXml(input: { storeName: string; storeUrl: string; items: MetaCatalogItem[] }): string {
  const tag = (name: string, value: string | null | undefined) => (value ? `<g:${name}>${escapeXml(value)}</g:${name}>` : "");
  const items = input.items.map((item) => {
    const title = item.option ? `${item.title} · ${item.option.value}` : item.title;
    const inStock = item.stock == null || item.stock > 0;
    return [
      "<item>",
      tag("id", item.id),
      tag("item_group_id", item.groupId),
      tag("title", title.slice(0, 150)),
      tag("description", item.description || title),
      tag("availability", inStock ? "in stock" : "out of stock"),
      tag("condition", "new"),
      tag("price", cop(item.price)),
      item.salePrice != null && item.salePrice < item.price ? tag("sale_price", cop(item.salePrice)) : "",
      tag("link", item.link),
      tag("image_link", item.imageLink),
      ...item.additionalImages.slice(0, 10).map((url) => tag("additional_image_link", url)),
      tag("brand", item.brand),
      tag("mpn", item.mpn),
      tag("product_type", item.productType),
      ...(item.labels ?? []).slice(0, 5).map((value, i) => tag(`custom_label_${i}`, value)),
      item.stock != null ? `<g:quantity_to_sell_on_facebook>${Math.max(0, Math.floor(item.stock))}</g:quantity_to_sell_on_facebook>` : "",
      "</item>",
    ]
      .filter(Boolean)
      .join("");
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">',
    "<channel>",
    `<title>${escapeXml(input.storeName)}</title>`,
    `<link>${escapeXml(input.storeUrl)}</link>`,
    `<description>${escapeXml(`Catálogo de ${input.storeName}`)}</description>`,
    ...items,
    "</channel>",
    "</rss>",
  ].join("\n");
}

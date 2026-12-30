import { describe, expect, it } from "vitest";
import { breadcrumbJsonLd, jsonLdText, productJsonLd, websiteJsonLd } from "@/lib/seo-jsonld";
import { buildMetaCatalogXml, type MetaCatalogItem } from "@/lib/meta-catalog";

const item: MetaCatalogItem = {
  id: "p1", groupId: null, title: "Postal Cartagena", description: "Una postal", link: "https://x.test/postal-cartagena",
  imageLink: "https://x.test/a.webp", additionalImages: [], price: 6000, salePrice: null, stock: 10, brand: "La Palmera Viajera", productType: null, option: null,
};

describe("datos estructurados", () => {
  it("producto con oferta en COP y sin campos vacíos", () => {
    const ld = productJsonLd({ name: "Postal", url: "https://x.test/p", images: ["a", "a", "b"], brand: "B", price: 6000, available: true });
    expect(ld["@type"]).toBe("Product");
    expect(ld.image).toEqual(["a", "b"]);
    expect(ld.offers).toMatchObject({ "@type": "Offer", priceCurrency: "COP", price: 6000, availability: "https://schema.org/InStock" });
    expect("sku" in ld).toBe(false);
  });
  it("producto con opciones usa rango de precios", () => {
    const ld = productJsonLd({ name: "Serie", url: "u", images: [], brand: "B", price: 30000, highPrice: 90000, available: false });
    expect(ld.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: 30000, highPrice: 90000, availability: "https://schema.org/OutOfStock" });
  });
  it("migas y buscador", () => {
    expect((breadcrumbJsonLd([{ name: "A", url: "u" }]).itemListElement as unknown[]).length).toBe(1);
    expect(JSON.stringify(websiteJsonLd({ name: "T", url: "https://x.test" }))).toContain("/buscar?q={search_term_string}");
  });
  it("escapa < para no cerrar la etiqueta", () => {
    expect(jsonLdText({ a: "</script>" })).not.toContain("</script>");
  });
});

describe("catálogo para Google y Pinterest", () => {
  it("precio con decimales, categoría y sin campos de Meta", () => {
    const xml = buildMetaCatalogXml({ storeName: "T", storeUrl: "https://x.test", items: [item], target: "google" });
    expect(xml).toContain("<g:price>6000.00 COP</g:price>");
    expect(xml).toContain("<g:google_product_category>");
    expect(xml).toContain("<g:identifier_exists>no</g:identifier_exists>");
    expect(xml).not.toContain("quantity_to_sell_on_facebook");
  });
  it("el de Meta sigue igual", () => {
    const xml = buildMetaCatalogXml({ storeName: "T", storeUrl: "https://x.test", items: [item] });
    expect(xml).toContain("<g:price>6000 COP</g:price>");
    expect(xml).toContain("quantity_to_sell_on_facebook");
  });
});

describe("productJsonLd: envío y opiniones reales", () => {
  const base = { name: "P", url: "https://x.co/p", images: [], brand: "B", price: 3000, available: true };
  it("agrega shippingDetails solo con tarifa real y opiniones solo si hay", () => {
    const sin = JSON.stringify(productJsonLd(base));
    expect(sin).not.toContain("shippingDetails");
    expect(sin).not.toContain("aggregateRating");
    const con = JSON.parse(JSON.stringify(productJsonLd({ ...base, shippingPrice: 18000, reviews: { average: 4.5, count: 2, reviews: [{ authorName: "Ana", rating: 5, body: "Linda", createdAt: new Date("2026-12-01") }] } })));
    expect(con.offers.shippingDetails.shippingRate.value).toBe(18000);
    expect(con.aggregateRating.reviewCount).toBe(2);
    expect(con.review[0].author.name).toBe("Ana");
  });
});

describe("productJsonLd: política de cambios", () => {
  it("la informa solo si la tienda la define", () => {
    const base = { name: "P", url: "https://x.co/p", images: [], brand: "B", price: 3000, available: true };
    expect(JSON.stringify(productJsonLd(base))).not.toContain("MerchantReturnPolicy");
    const ld = JSON.parse(JSON.stringify(productJsonLd({ ...base, returnDays: 7 })));
    expect(ld.offers.hasMerchantReturnPolicy.merchantReturnDays).toBe(7);
    expect(ld.offers.hasMerchantReturnPolicy.refundType).toContain("ExchangeRefund");
  });
});

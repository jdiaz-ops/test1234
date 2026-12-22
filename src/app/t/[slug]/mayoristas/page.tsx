import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { toCardProduct } from "@/components/storefront/product-card";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { getPublicBrandCollection } from "@/server/services/brand-collection-service";
import { getStorefrontTheme } from "@/server/services/brand-theme-service";
import { getStoreBasePath } from "@/lib/store-base-path";
import { storeCanonical } from "@/lib/store-url";
import { storeShare } from "@/lib/store-share";
import { prisma } from "@/lib/prisma";
import { WholesaleOrderBar } from "@/components/storefront/wholesale-order-bar";
import { ArmaTuPedido, type SurtidoItem } from "@/components/storefront/arma-tu-pedido";
import { getWholesalePaquetes } from "@/server/services/storefront-discovery-service";
import { WHOLESALE_PACK_SIZE } from "@/lib/wholesale-pricing";
import { WholesaleIntro, WholesaleOutro } from "@/components/storefront/wholesale-landing";
import { WholesaleHeader } from "@/components/storefront/wholesale-header";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) return {};
  const title = `Postales al por mayor — ${brand.companyName}`;
  const description = "Postales para hoteles, hostales y tiendas: pedido mínimo de 36 postales, precios por volumen y envío gratis desde $150.000.";
  return { title, description, openGraph: storeShare(brand, { title, description }), alternates: storeCanonical(brand, "/mayoristas") };
}

/// Zona de mayoristas (B2B): su propio encabezado y pie de página (ver wholesale-zone.tsx y el layout de la
/// vitrina), con los precios a la vista. Pedido del 2026-12-22. Los productos son los mismos de la tienda; lo que
/// cambia es cómo se muestran y se venden.
async function WholesalePageInner({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();
  const theme = await getStorefrontTheme(brand.id);
  const showSoldOut = theme.productListing.showSoldOut;
  const collection = await getPublicBrandCollection(brand.id, "mayoristas", { showSoldOut });
  if (!collection) notFound();
  const basePath = await getStoreBasePath(slug);
  const paquetes = await getWholesalePaquetes(brand.id, WHOLESALE_PACK_SIZE, { showSoldOut });

  const montaje = (await prisma.storefrontSection.findMany({ where: { brandId: brand.id, type: "CUSTOM_BLOCK" } })).find((x) => (x.config as { name?: string } | null)?.name === "Montaje de postales");
  const bandImages = ((montaje?.config as { items?: { imageUrl?: string }[] } | null)?.items ?? []).map((i) => i.imageUrl ?? "").filter(Boolean);
  const surtidoProducts = collection.products.map((p) => p.product).filter((p) => (p.attributes as Record<string, unknown> | null)?.Tipo === "Mayoristas");
  const photos = await prisma.productImage.findMany({ where: { productId: { in: surtidoProducts.map((p) => p.id) } }, orderBy: { position: "asc" }, select: { productId: true, url: true } });
  const byProduct = new Map<string, string[]>();
  for (const ph of photos) byProduct.set(ph.productId, [...(byProduct.get(ph.productId) ?? []), ph.url].slice(0, 8));
  const surtidos: SurtidoItem[] = surtidoProducts.map((p) => ({ ...toCardProduct(p), images: byProduct.get(p.id) ?? [] })).filter((p) => (p.variants?.length ?? 0) > 0);
  const handle = brand.instagramHandle?.replace(/^@/, "");
  const tiles = [
    { imageUrl: surtidoProducts[0]?.imageUrl ?? null, title: "Colecciones enteras", text: "Surtidos de 36: 6 de cada diseño, listos para exhibir", link: "#pedido-surtidos", cta: "Ver colecciones →" },
    ...(paquetes.length > 0 ? [{ imageUrl: bandImages[1] ?? null, title: "Postales sueltas", text: "Escoge tus diseños, en paquetes de 6 del mismo diseño", link: "#pedido-paquetes", cta: "Armar mi surtido →" }] : []),
    ...(handle ? [{ imageUrl: bandImages[3] ?? null, title: "Escríbeme", text: "Por Instagram, para pedidos grandes", link: `https://instagram.com/${handle}`, cta: `@${handle} →`, external: true }] : []),
  ];

  return (
    <div className="min-h-screen bg-brand-bg">
      <WholesaleHeader brandSlug={slug} brandName={brand.companyName} logoUrl={brand.logoUrl} basePath={basePath} />
      <WholesaleIntro basePath={basePath} images={bandImages} tiles={tiles} />
      {(paquetes.length > 0 || surtidos.length > 0) && <ArmaTuPedido paquetes={paquetes} surtidos={surtidos} />}
      <WholesaleOutro instagramHandle={brand.instagramHandle} />
      <WholesaleOrderBar />
    </div>
  );
}

// TEMPORAL (diagnóstico del error 500): muestra el motivo en vez de la pantalla de error.
export default async function WholesalePage(props: { params: Promise<{ slug: string }> }) {
  try {
    return await WholesalePageInner(props);
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest?: string }).digest).startsWith("NEXT_")) throw e;
    const err = e as Error;
    return <pre style={{ whiteSpace: "pre-wrap", padding: 16 }}>{`DIAG ${err?.name}: ${err?.message}\n${String(err?.stack).split("\n").slice(0, 8).join("\n")}`}</pre>;
  }
}

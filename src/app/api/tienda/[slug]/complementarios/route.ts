import { NextResponse } from "next/server";
import { limitOrReject } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { getComplementaryProducts } from "@/server/services/store-order-service";
import { getCartSuggestions } from "@/server/services/storefront-discovery-service";
import { getStorefrontTheme } from "@/server/services/brand-theme-service";

/// GET ?ids=a,b,c → sugerencias del carrito ("Otros clientes también
/// compraron" o "También te puede gustar"). Ver getComplementaryProducts.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  // Sugerencias del carrito: 60 por minuto por IP. Ver src/lib/rate-limit.ts.
  const limited = await limitOrReject(req, "complementarios", 60, 60);
  if (limited) return limited;

  const { slug } = await params;
  const brand = await prisma.brandProfile.findUnique({
    where: { storefrontSlug: slug },
    select: { id: true },
  });
  if (!brand) return NextResponse.json({ error: "Tienda no encontrada" }, { status: 404 });

  const ids = (new URL(req.url).searchParams.get("ids") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 64)
    .slice(0, 50);
  if (ids.length === 0) return NextResponse.json({ products: [], alsoBought: false });

  const theme = await getStorefrontTheme(brand.id);
  const wholesale = new URL(req.url).searchParams.get("w") === "1";
  const options = { showSoldOut: theme.productListing.showSoldOut };
  // Primero lo del mismo motivo que ya lleva (La Palmera Viajera); si no aplica, lo de siempre.
  const themed = await getCartSuggestions(brand.id, ids, wholesale, 4, options);
  if (!themed && wholesale) return NextResponse.json({ products: [], alsoBought: false });
  // El precio de antes (tachado) de lo que ya está en el carrito: los carritos guardados antes no lo traían.
  const inCart = await prisma.product.findMany({ where: { brandId: brand.id, id: { in: ids }, compareAtPrice: { not: null } }, select: { id: true, price: true, compareAtPrice: true } });
  const compare = Object.fromEntries(inCart.filter((p) => Number(p.compareAtPrice) > Number(p.price)).map((p) => [p.id, Number(p.compareAtPrice)]));
  const { products, alsoBought } = themed ? { products: themed, alsoBought: false } : await getComplementaryProducts(brand.id, ids, 4, options);
  return NextResponse.json({
    alsoBought,
    compare,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      imageUrl: p.imageUrl,
      price: Number(p.price),
      compareAtPrice: p.compareAtPrice != null ? Number(p.compareAtPrice) : null,
      stock: p.stock,
      type: p.type,
      hasVariants: p.hasVariants,
    })),
  });
}

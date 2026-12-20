import { NextResponse } from "next/server";
import { limitOrReject } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";

/// GET ?id=… → las fotos de un producto de la tienda, para verlas y hacerles
/// zoom desde la tarjeta sin entrar a la ficha (ver card-media.tsx).
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const limited = await limitOrReject(req, "fotos-producto", 240, 60);
  if (limited) return limited;

  const { slug } = await params;
  const id = (new URL(req.url).searchParams.get("id") ?? "").trim();
  if (!id || id.length > 64) return NextResponse.json({ images: [] });
  const product = await prisma.product.findFirst({
    where: { id, status: "ACTIVE", available: true, brand: { storefrontSlug: slug } },
    select: { imageUrl: true, images: { orderBy: { position: "asc" }, select: { url: true }, take: 14 } },
  });
  if (!product) return NextResponse.json({ images: [] }, { status: 404 });
  const urls = product.images.map((i) => i.url);
  const images = product.imageUrl && !urls.includes(product.imageUrl) ? [product.imageUrl, ...urls] : urls;
  return NextResponse.json({ images }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } });
}

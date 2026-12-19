import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseThemeConfig } from "@/lib/brand-theme";
import { SUBSCRIBE_SOURCES, SubscriberError, subscribeEmail } from "@/server/services/store-subscriber-service";

/// Ventana de bienvenida de la tienda: guarda el correo como cliente
/// suscrito (Mi tienda → Clientes → Suscritos) y devuelve el código de
/// descuento que la marca puso en la ventana.
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as { email?: unknown } | null;
  if (!body || typeof body.email !== "string") return NextResponse.json({ error: "Escribe tu correo." }, { status: 400 });
  const brand = await prisma.brandProfile.findUnique({ where: { storefrontSlug: slug }, select: { id: true } });
  if (!brand) return NextResponse.json({ error: "Tienda no encontrada." }, { status: 404 });
  const theme = await prisma.brandTheme.findUnique({ where: { brandId: brand.id }, select: { publishedConfig: true } });
  const popup = parseThemeConfig(theme?.publishedConfig).popup;
  if (!popup.enabled || !popup.emailCapture) return NextResponse.json({ error: "Esta ventana no está activa." }, { status: 404 });
  try {
    const { isNew } = await subscribeEmail(brand.id, body.email, SUBSCRIBE_SOURCES.welcome);
    return NextResponse.json({ ok: true, isNew, code: popup.discountCode || null });
  } catch (err) {
    if (err instanceof SubscriberError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}

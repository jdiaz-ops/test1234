import { NextResponse } from "next/server";
import { IDENTITY_COOKIE, IDENTITY_MAX_AGE, identityCookieValue } from "@/lib/marketing-identity";
import { sendWelcome } from "@/server/services/marketing-service";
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
    const { email, isNew } = await subscribeEmail(brand.id, body.email, SUBSCRIBE_SOURCES.welcome);
    if (isNew) await sendWelcome(brand.id, email, popup.discountCode || null).catch(() => null);
    const res = NextResponse.json({ ok: true, isNew, code: popup.discountCode || null });
    // La cookie firmada deja saber qué mira esta persona (correos de «miró y no compró»).
    res.cookies.set(IDENTITY_COOKIE, identityCookieValue(brand.id, email), { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: IDENTITY_MAX_AGE });
    return res;
  } catch (err) {
    if (err instanceof SubscriberError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}

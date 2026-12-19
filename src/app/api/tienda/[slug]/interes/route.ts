import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { limitOrReject } from "@/lib/rate-limit";
import { IDENTITY_COOKIE, readIdentityCookie } from "@/lib/marketing-identity";
import { recordInterest } from "@/server/services/marketing-service";

/// La tienda avisa qué página está mirando alguien que ya dejó su correo (la
/// cookie firmada lo identifica). Sin cookie, o si no aceptó novedades, no se
/// guarda nada.
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const limited = await limitOrReject(req, "interes", 120, 600);
  if (limited) return limited;
  const { slug } = await params;
  const body = (await req.json().catch(() => null)) as { path?: unknown } | null;
  if (!body || typeof body.path !== "string" || body.path.length > 300) return NextResponse.json({ ok: false }, { status: 400 });
  const brand = await prisma.brandProfile.findUnique({ where: { storefrontSlug: slug }, select: { id: true } });
  if (!brand) return NextResponse.json({ ok: false }, { status: 404 });
  const email = readIdentityCookie(brand.id, (await cookies()).get(IDENTITY_COOKIE)?.value);
  if (!email) return NextResponse.json({ ok: false });
  const saved = await recordInterest(brand.id, email, body.path).catch(() => false);
  return NextResponse.json({ ok: saved });
}

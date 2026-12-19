import { prisma } from "@/lib/prisma";
import { verifyUnsubscribeToken } from "@/lib/marketing-identity";
import { setSubscribed } from "@/server/services/store-subscriber-service";

const page = (title: string, text: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="font-family:Arial,sans-serif;max-width:480px;margin:15vh auto;padding:0 20px;text-align:center;color:#222"><h1 style="font-size:22px">${title}</h1><p>${text}</p></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );

async function unsubscribe(slug: string, email: string | null, token: string | null) {
  const brand = await prisma.brandProfile.findUnique({ where: { storefrontSlug: slug }, select: { id: true, companyName: true } });
  if (!brand || !email || !token || !verifyUnsubscribeToken(brand.id, email, token)) return page("Enlace no válido", "Este enlace no sirve. Si quieres darte de baja, respóndenos el correo.", 400);
  await setSubscribed(brand.id, email, false).catch(() => null);
  return page("Listo, te diste de baja", `No volverás a recibir correos de ${brand.companyName.replace(/[<>&]/g, "")}.`);
}

/// El enlace «Darme de baja» de cada correo de marketing.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = new URL(req.url);
  return unsubscribe(slug, url.searchParams.get("e"), url.searchParams.get("t"));
}

/// La baja de un clic de Gmail y otros (encabezado List-Unsubscribe-Post).
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = new URL(req.url);
  return unsubscribe(slug, url.searchParams.get("e"), url.searchParams.get("t"));
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { limitOrReject } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { createSearchRequest } from "@/server/services/store-search-service";

const schema = z.object({
  term: z.string().trim().min(2, "Escribe qué buscabas.").max(80),
  idea: z.string().trim().max(500).optional(),
  email: z.union([z.literal(""), z.string().trim().email("Ese correo no parece correcto.").max(120)]).optional(),
  consent: z.boolean().optional(),
});

/// POST → alguien no encontró lo que buscaba y deja su idea (y, si quiere, su correo para que le avisen).
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  // 8 por hora por IP: es un formulario que se llena de vez en cuando.
  const limited = await limitOrReject(req, "busquedas", 8, 3600);
  if (limited) return limited;

  const { slug } = await params;
  const brand = await prisma.brandProfile.findUnique({ where: { storefrontSlug: slug }, select: { id: true } });
  if (!brand) return NextResponse.json({ error: "Tienda no encontrada" }, { status: 404 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  if (parsed.data.email && !parsed.data.consent) {
    return NextResponse.json({ error: "Marca la casilla para que te podamos avisar." }, { status: 400 });
  }
  await createSearchRequest(brand.id, parsed.data);
  return NextResponse.json({ ok: true }, { status: 201 });
}

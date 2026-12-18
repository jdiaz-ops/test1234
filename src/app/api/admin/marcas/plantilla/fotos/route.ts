import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, isOwner } from "@/lib/current-admin";
import { importLaPalmeraPhotos } from "@/server/services/store-presets/lapalmeraviajera-photos";

/// Sube las fotos y el logo de La Palmera Viajera desde Drive, unas pocas
/// por llamada: el navegador repite hasta que `remaining` sea 0.
export const maxDuration = 60;

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin || !isOwner(admin.adminRole)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const parsed = z
    .object({ brandId: z.string().min(1), skip: z.array(z.string().max(1000)).max(500).default([]) })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Falta la marca." }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, ...(await importLaPalmeraPhotos(parsed.data.brandId, { skip: parsed.data.skip })) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "No se pudieron subir las fotos.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

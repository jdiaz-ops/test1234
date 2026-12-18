import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, isOwner } from "@/lib/current-admin";
import { publishLaPalmeraProducts } from "@/server/services/store-presets/lapalmeraviajera-photos";

/// Pone a la venta las postales, el kit y los packs de La Palmera Viajera.
export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin || !isOwner(admin.adminRole)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const parsed = z.object({ brandId: z.string().min(1), stock: z.number().int().min(0).max(100000) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Escribe una cantidad válida." }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, ...(await publishLaPalmeraProducts(parsed.data.brandId, parsed.data.stock)) });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo publicar." }, { status: 400 });
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, isOwner } from "@/lib/current-admin";
import { applyLaPalmeraViajeraPreset } from "@/server/services/store-presets/lapalmeraviajera";

/// Arma la tienda de La Palmera Viajera (colecciones, productos en borrador,
/// envío, menú, página de inicio, diseño). Solo el owner; se puede repetir
/// sin duplicar nada.
export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin || !isOwner(admin.adminRole)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const parsed = z.object({ brandId: z.string().min(1) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Falta la marca." }, { status: 400 });

  try {
    const steps = await applyLaPalmeraViajeraPreset(parsed.data.brandId);
    return NextResponse.json({ ok: true, steps });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Esta plantilla")) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}

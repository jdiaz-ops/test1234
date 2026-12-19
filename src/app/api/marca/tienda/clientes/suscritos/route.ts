import { NextResponse } from "next/server";
import { requireBrandProfile } from "@/lib/current-brand";
import { subscribersCsv } from "@/server/services/store-subscriber-service";

/// Descarga los suscritos a correos como CSV (email, nombre, origen, fecha).
export async function GET() {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const csv = await subscribersCsv(profile.id);
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="suscritos.csv"' },
  });
}

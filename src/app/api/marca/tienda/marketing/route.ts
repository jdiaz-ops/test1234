import { NextResponse } from "next/server";
import { requireBrandProfile } from "@/lib/current-brand";
import { saveMarketingSetting, SETTING_KEYS } from "@/server/services/marketing-service";

/// Prende o apaga el marketing automático y cada flujo (Mi tienda → Marketing).
export async function POST(req: Request) {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const data: Record<string, boolean> = {};
  for (const key of ["enabled", ...SETTING_KEYS]) if (typeof body[key] === "boolean") data[key] = body[key] as boolean;
  const setting = await saveMarketingSetting(profile.id, data);
  return NextResponse.json({ ok: true, setting });
}

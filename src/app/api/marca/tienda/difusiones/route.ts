import { NextResponse } from "next/server";
import { requireBrandProfile } from "@/lib/current-brand";
import { createBroadcast, StoreBroadcastError, type BroadcastInput } from "@/server/services/store-broadcast-service";

/// Guarda un correo masivo nuevo como borrador (Mi tienda → Marketing → Correos masivos).
export async function POST(req: Request) {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as BroadcastInput | null;
  if (!body) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const row = await createBroadcast(profile.id, body);
    return NextResponse.json({ ok: true, id: row.id });
  } catch (err) {
    if (err instanceof StoreBroadcastError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}

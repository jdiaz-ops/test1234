import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { requireBrandProfile } from "@/lib/current-brand";
import {
  continueBroadcast,
  deleteBroadcast,
  sendBroadcastTest,
  startBroadcast,
  StoreBroadcastError,
  updateBroadcast,
  type BroadcastInput,
} from "@/server/services/store-broadcast-service";

/// Un envío largo se parte en tramos: cada llamada manda lo que alcance en menos de un minuto.
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

function fail(err: unknown) {
  if (err instanceof StoreBroadcastError) return NextResponse.json({ error: err.message }, { status: 400 });
  throw err;
}

export async function PUT(req: Request, { params }: Ctx) {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as BroadcastInput | null;
  if (!body) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    await updateBroadcast(profile.id, id, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { id } = await params;
  try {
    await deleteBroadcast(profile.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}

/// acción: «prueba» (a tu correo), «enviar» (a todos los suscritos) o «continuar» (retoma un envío a medias).
export async function POST(req: Request, { params }: Ctx) {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as { action?: string } | null;
  try {
    if (body?.action === "prueba") {
      const session = await auth();
      const to = session?.user?.email;
      if (!to) return NextResponse.json({ error: "No encontré tu correo para la prueba." }, { status: 400 });
      await sendBroadcastTest(profile.id, id, to);
      return NextResponse.json({ ok: true });
    }
    if (body?.action === "enviar") return NextResponse.json({ ok: true, ...(await startBroadcast(profile.id, id)) });
    if (body?.action === "continuar") return NextResponse.json({ ok: true, ...(await continueBroadcast(profile.id, id)) });
    return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
  } catch (err) {
    return fail(err);
  }
}

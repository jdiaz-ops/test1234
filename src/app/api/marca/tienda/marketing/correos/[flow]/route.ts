import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { requireBrandProfile } from "@/lib/current-brand";
import { MarketingTemplateError, renderFlowSample, resetFlowTemplate, saveFlowTemplate, sendFlowTest, type TemplateInput } from "@/server/services/marketing-template-service";

type Ctx = { params: Promise<{ flow: string }> };

function fail(err: unknown) {
  if (err instanceof MarketingTemplateError) return NextResponse.json({ error: err.message }, { status: 400 });
  throw err;
}

/// Guarda el texto propio de un correo automático.
export async function PUT(req: Request, { params }: Ctx) {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { flow } = await params;
  const body = (await req.json().catch(() => null)) as TemplateInput | null;
  if (!body) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    await saveFlowTemplate(profile.id, flow, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}

/// Vuelve al texto de fábrica.
export async function DELETE(_req: Request, { params }: Ctx) {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { flow } = await params;
  try {
    await resetFlowTemplate(profile.id, flow);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}

/// acción: «vista» (el correo armado con lo que se está escribiendo) o «prueba» (te lo manda a tu correo).
export async function POST(req: Request, { params }: Ctx) {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { flow } = await params;
  const body = (await req.json().catch(() => null)) as { action?: string; draft?: TemplateInput } | null;
  try {
    if (body?.action === "vista") {
      const { subject, html } = await renderFlowSample(profile.id, flow, body.draft);
      return NextResponse.json({ ok: true, subject, html });
    }
    if (body?.action === "prueba") {
      const session = await auth();
      const to = session?.user?.email;
      if (!to) return NextResponse.json({ error: "No encontré tu correo para la prueba." }, { status: 400 });
      await sendFlowTest(profile.id, flow, to, body.draft);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
  } catch (err) {
    return fail(err);
  }
}

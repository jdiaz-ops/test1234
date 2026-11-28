import { NextResponse } from "next/server";
import { z } from "zod";
import { requireBrandProfile } from "@/lib/current-brand";
import { endOfColombiaDay, startOfColombiaDay } from "@/lib/discount-dates";
import {
  DiscountError,
  deleteStoreDiscount,
  setStoreDiscountActive,
  updateStoreDiscount,
} from "@/server/services/discount-service";
import { discountSchema } from "@/lib/validation/discount";

type Params = { params: Promise<{ id: string }> };

/// Editar un descuento, o solo pausarlo / activarlo (`{ active }`).
export async function PATCH(req: Request, { params }: Params) {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => null);
  try {
    const toggle = z.object({ active: z.boolean() }).strict().safeParse(body);
    if (toggle.success) {
      await setStoreDiscountActive(profile.id, id, toggle.data.active);
      return NextResponse.json({ ok: true });
    }
    const parsed = discountSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    const { startsOn, endsOn, ...rest } = parsed.data;
    await updateStoreDiscount(profile.id, id, {
      ...rest,
      startsAt: startOfColombiaDay(startsOn),
      endsAt: endOfColombiaDay(endsOn),
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof DiscountError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { id } = await params;
  try {
    await deleteStoreDiscount(profile.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof DiscountError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}

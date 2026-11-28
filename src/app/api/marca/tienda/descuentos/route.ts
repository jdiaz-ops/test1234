import { NextResponse } from "next/server";
import { requireBrandProfile } from "@/lib/current-brand";
import { endOfColombiaDay, startOfColombiaDay } from "@/lib/discount-dates";
import { DiscountError, createStoreDiscount } from "@/server/services/discount-service";
import { discountSchema } from "@/lib/validation/discount";

/// Crear un descuento de la tienda (Descuentos en el portal).
export async function POST(req: Request) {
  const profile = await requireBrandProfile();
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const parsed = discountSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { startsOn, endsOn, ...rest } = parsed.data;
  try {
    const discount = await createStoreDiscount(profile.id, {
      ...rest,
      startsAt: startOfColombiaDay(startsOn),
      endsAt: endOfColombiaDay(endsOn),
    });
    return NextResponse.json({ ok: true, id: discount.id });
  } catch (err) {
    if (err instanceof DiscountError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}

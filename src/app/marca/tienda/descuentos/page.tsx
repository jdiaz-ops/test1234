import { redirect } from "next/navigation";
import { requireBrandProfile } from "@/lib/current-brand";
import { colombiaDay } from "@/lib/discount-dates";
import { listStoreDiscounts } from "@/server/services/discount-service";
import { StoreDiscountsPanel } from "@/components/portal/store-discounts-panel";

/// Descuentos de la tienda: códigos de %, monto fijo o envío gratis, con
/// límite de usos y fechas (pedido del 2026-11-28). Ver discount-service.ts.
export default async function TiendaDescuentosPage() {
  const profile = await requireBrandProfile();
  if (!profile) redirect("/login");
  const discounts = await listStoreDiscounts(profile.id);

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-brand-ink mb-2">Descuentos</h1>
      <p className="text-sm text-brand-ink-soft mb-6 max-w-xl">
        Códigos para tu tienda: un porcentaje, un monto fijo o envío gratis. La compradora los escribe al pagar, en el mismo
        campo de los códigos de tus creadoras. Las ventas con estos códigos no pagan comisión a creadoras.
      </p>
      <StoreDiscountsPanel
        discounts={discounts.map((d) => ({
          id: d.id,
          code: d.code,
          kind: d.kind,
          percent: d.percent != null ? Number(d.percent) : null,
          amount: d.amountCents != null ? d.amountCents / 100 : null,
          maxUses: d.maxUses,
          firstPurchaseOnly: d.firstPurchaseOnly,
          uses: d.uses,
          startsOn: colombiaDay(d.startsAt),
          endsOn: colombiaDay(d.endsAt),
          active: d.active,
          status: d.status,
        }))}
      />
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { requireBrandProfile } from "@/lib/current-brand";
import { getMarketingSetting, marketingStats, SETTING_KEYS, FLOW_SETTING } from "@/server/services/marketing-service";
import { FLOW_LABEL, cop, type FlowKey } from "@/lib/marketing-email";
import { MarketingSettingsForm } from "@/components/portal/marketing-settings-form";

const HELP: Record<FlowKey, string> = {
  bienvenida: "Apenas alguien deja su correo en la ventana de bienvenida, con su código de primera compra.",
  "carrito-abandonado": "A quien empezó un pedido y no lo pagó, entre 2 horas y 3 días después.",
  "miro-y-no-compro": "A quien miró una colección 2 veces o más y no compró, con lo que estaba mirando.",
  "compra-sugerencia": "7 días después de una compra: otras postales del mismo estilo en otra colección.",
  recompra: "30 días después de la compra: novedades de la tienda.",
  resena: "10 días después de la compra: pide una reseña (solo si las reseñas están activas).",
  mayoristas: "A quien miró los surtidos mayoristas 2 veces o más y no ha comprado uno.",
};

/// Mi tienda → Marketing: prender o apagar los correos automáticos y ver qué
/// resultados dan (enviados, compras y ventas de los últimos 30 días).
export default async function MarketingPage() {
  const profile = await requireBrandProfile();
  if (!profile) redirect("/login");
  const [setting, stats] = await Promise.all([getMarketingSetting(profile.id), marketingStats(profile.id)]);
  const flags = (Object.keys(FLOW_LABEL) as FlowKey[]).map((flow) => ({ key: FLOW_SETTING[flow], label: FLOW_LABEL[flow], help: HELP[flow] }));
  const initial = Object.fromEntries(["enabled", ...SETTING_KEYS].map((k) => [k, Boolean((setting as Record<string, unknown>)[k])]));

  return (
    <div className="max-w-3xl">
      <h1 className="mb-1 font-display text-2xl font-semibold text-brand-ink">Marketing automático</h1>
      <p className="mb-6 text-sm text-brand-ink-soft">
        Correos que salen solos según lo que cada persona mira y compra. Solo le llegan a quien aceptó recibir novedades, máximo uno cada 5 días, y cada correo trae su enlace para darse de baja.
        Hoy hay {stats.subscribers} suscritos.
      </p>

      <Link href="/marca/tienda/marketing/difusiones" className="mb-4 flex items-center justify-between rounded-md border border-brand-line bg-white p-4 hover:bg-brand-bg">
        <span>
          <span className="block text-sm font-semibold text-brand-ink">Correos masivos</span>
          <span className="block text-xs text-brand-ink-soft">Escribe un correo y mándalo a todos tus suscritos (una serie nueva, una promoción…).</span>
        </span>
        <span className="text-sm text-brand-ink-soft">Abrir →</span>
      </Link>

      <Link href="/marca/tienda/marketing/correos" className="mb-4 flex items-center justify-between rounded-md border border-brand-line bg-white p-4 hover:bg-brand-bg">
        <span>
          <span className="block text-sm font-semibold text-brand-ink">Correos automáticos: ver y editar el texto</span>
          <span className="block text-xs text-brand-ink-soft">Mira cómo queda cada correo, cámbiale el texto y mándate una prueba.</span>
        </span>
        <span className="text-sm text-brand-ink-soft">Abrir →</span>
      </Link>

      <MarketingSettingsForm initial={initial} flags={flags} />

      {stats.lastError && (
        <p className="mt-4 rounded-md bg-amber-50 p-3 text-xs text-amber-900">
          El último envío falló: {stats.lastError}. Revisa que Resend y el dominio de envío estén configurados.
        </p>
      )}

      <h2 className="mb-2 mt-8 text-sm font-semibold text-brand-ink">Resultados de los últimos 30 días</h2>
      <div className="overflow-x-auto rounded-md border border-brand-line bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-brand-bg text-xs text-brand-ink-soft">
            <tr><th className="px-3 py-2 font-medium">Correo</th><th className="px-3 py-2 font-medium">Enviados</th><th className="px-3 py-2 font-medium">Fallidos</th><th className="px-3 py-2 font-medium">Compraron*</th><th className="px-3 py-2 font-medium">Ventas*</th></tr>
          </thead>
          <tbody>
            {stats.flows.map((f) => (
              <tr key={f.flow} className="border-t border-brand-line">
                <td className="px-3 py-2">{f.label}</td>
                <td className="px-3 py-2 tabular-nums">{f.sent}</td>
                <td className="px-3 py-2 tabular-nums">{f.failed}</td>
                <td className="px-3 py-2 tabular-nums">{f.purchases}</td>
                <td className="px-3 py-2 tabular-nums">{cop(f.revenueCents / 100)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1 text-xs text-brand-ink-soft">* Compras de esa persona en los 7 días siguientes al correo. No prueba que el correo la causó, pero muestra cuáles acompañan ventas.</p>

      {stats.topInterests.length > 0 && (
        <>
          <h2 className="mb-2 mt-8 text-sm font-semibold text-brand-ink">Lo que más miran los suscritos</h2>
          <ul className="space-y-1 text-sm text-brand-ink">
            {stats.topInterests.map((t) => (
              <li key={t.key} className="flex justify-between rounded-md bg-white px-3 py-2"><span>{t.label}</span><span className="tabular-nums text-brand-ink-soft">{t.views} visitas</span></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

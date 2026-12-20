import { prisma } from "@/lib/prisma";
import { LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { postalSalesReport } from "@/server/services/postal-sales-service";

export const dynamic = "force-dynamic";

/// Postales vendidas por diseño, colección y estilo en La Palmera Viajera: suma lo que sale de
/// surtidos, series y postales sueltas (público y mayorista). Solo pedidos pagados.
export default async function AdminPostalesVendidasPage() {
  const brand = await prisma.brandProfile.findUnique({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG }, select: { id: true } });
  const report = brand ? await postalSalesReport(brand.id) : null;
  return (
    <div className="max-w-5xl">
      <p className="mb-2 font-mono text-xs tracking-widest text-brand-accent">TIENDA</p>
      <h1 className="mb-1 font-display text-2xl font-semibold text-brand-ink">Postales vendidas</h1>
      <p className="mb-6 text-sm text-brand-ink-soft">
        {report ? `${report.totalPostales.toLocaleString("es-CO")} postales en ${report.orders} pedidos pagados.` : "Todavía no hay datos."} Cada surtido y cada serie se cuenta por las postales que lleva.
      </p>
      {report && report.rows.length > 0 ? (
        <div className="space-y-8">
          <div className="grid gap-6 sm:grid-cols-2">
            <Summary title="Por colección" rows={report.byCollection.map((r) => [r.collection, r.total])} />
            <Summary title="Por estilo" rows={report.byStyle.map((r) => [r.style, r.total])} />
          </div>
          <div className="overflow-x-auto rounded-md border border-brand-line bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-brand-bg text-xs text-brand-ink-soft">
                <tr>
                  <th className="px-3 py-2 font-medium">Código</th>
                  <th className="px-3 py-2 font-medium">Diseño</th>
                  <th className="px-3 py-2 font-medium">Colección</th>
                  <th className="px-3 py-2 font-medium">Estilo</th>
                  <th className="px-3 py-2 text-right font-medium">Público</th>
                  <th className="px-3 py-2 text-right font-medium">Mayorista</th>
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.code} className="border-t border-brand-line">
                    <td className="px-3 py-2 font-mono text-xs">{r.code}</td>
                    <td className="px-3 py-2">{r.name}</td>
                    <td className="px-3 py-2">{r.collection}</td>
                    <td className="px-3 py-2">{r.style}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.retail}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.wholesale}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{r.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="text-sm text-brand-ink-soft">Cuando haya pedidos pagados, aquí salen las postales vendidas por diseño.</p>
      )}
    </div>
  );
}

function Summary({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <div className="rounded-md border border-brand-line bg-white">
      <p className="border-b border-brand-line px-3 py-2 text-xs font-medium text-brand-ink-soft">{title}</p>
      <ul className="divide-y divide-brand-line text-sm">
        {rows.slice(0, 12).map(([label, total]) => (
          <li key={label} className="flex justify-between px-3 py-1.5">
            <span>{label}</span>
            <span className="font-semibold tabular-nums">{total}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

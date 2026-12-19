import { prisma } from "@/lib/prisma";
import { DATA_STEPS } from "@/server/data-steps";

const date = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });

/// Pasos de datos de la tienda (colecciones, fotos, textos): cuáles ya terminaron,
/// cuáles quedan a medias y por qué. Se corren al desplegar y cada día.
export default async function AdminPasosDeDatosPage() {
  const [done, runs] = await Promise.all([
    prisma.storeDataStep.findMany({ select: { id: true } }),
    prisma.storeDataStepRun.findMany({ orderBy: { updatedAt: "desc" } }),
  ]);
  const doneIds = new Set(done.map((d) => d.id));
  const byId = new Map(runs.map((r) => [r.stepId, r]));
  const pending = DATA_STEPS.filter((s) => !doneIds.has(s.id));
  const budget = byId.get("_presupuesto");
  return (
    <div className="max-w-4xl">
      <p className="mb-2 font-mono text-xs tracking-widest text-brand-accent">TIENDA</p>
      <h1 className="mb-1 font-display text-2xl font-semibold text-brand-ink">Pasos de datos</h1>
      <p className="mb-6 text-sm text-brand-ink-soft">
        {doneIds.size} terminados, {pending.length} pendientes de {DATA_STEPS.length}. Los pendientes se reintentan al desplegar y cada día.
      </p>
      {budget && <p className="mb-4 rounded-md bg-amber-50 p-3 text-xs text-amber-900">{budget.note} ({date.format(budget.updatedAt)})</p>}
      {pending.length === 0 ? (
        <p className="text-sm text-brand-ink-soft">No hay pasos pendientes.</p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-brand-line bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-brand-bg text-xs text-brand-ink-soft">
              <tr><th className="px-3 py-2 font-medium">Paso</th><th className="px-3 py-2 font-medium">Último resultado</th><th className="px-3 py-2 font-medium">Vueltas</th><th className="px-3 py-2 font-medium">Cuándo</th></tr>
            </thead>
            <tbody>
              {pending.map((s) => {
                const r = byId.get(s.id);
                return (
                  <tr key={s.id} className="border-t border-brand-line align-top">
                    <td className="px-3 py-2 font-mono text-xs">{s.id.replace("lapalmeraviajera:", "")}</td>
                    <td className="px-3 py-2">{r ? <>{r.result}{r.note ? <span className="block text-xs text-brand-ink-soft">{r.note}</span> : null}</> : <span className="text-brand-ink-soft">Todavía no le ha tocado</span>}</td>
                    <td className="px-3 py-2 tabular-nums">{r?.runs ?? 0}</td>
                    <td className="px-3 py-2 text-xs">{r ? date.format(r.updatedAt) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

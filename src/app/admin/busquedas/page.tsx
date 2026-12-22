import { prisma } from "@/lib/prisma";
import { SearchRequestStatus } from "@/components/portal/search-request-status";

const date = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });

/// Qué buscan en la tienda y no encuentran: palabras sin resultados (las más repetidas primero) e
/// ideas que dejaron, con su correo si quisieron que les avisen.
export default async function AdminBusquedasPage() {
  const [terms, requests] = await Promise.all([
    prisma.storeSearchTerm.findMany({ orderBy: [{ count: "desc" }, { lastAt: "desc" }], take: 100 }),
    prisma.storeSearchRequest.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
  ]);
  const withEmail = requests.filter((r) => r.email);
  return (
    <div className="max-w-5xl space-y-8">
      <div>
        <p className="mb-2 font-mono text-xs tracking-widest text-brand-accent">TIENDA</p>
        <h1 className="mb-1 font-display text-2xl font-semibold text-brand-ink">Búsquedas</h1>
        <p className="text-sm text-brand-ink-soft">Lo que buscan los clientes y no encuentran, para saber qué hacer después.</p>
      </div>

      <section>
        <h2 className="mb-2 font-display text-lg font-semibold text-brand-ink">Ideas que dejaron ({requests.length})</h2>
        {requests.length === 0 ? (
          <p className="text-sm text-brand-ink-soft">Todavía nadie ha dejado una idea.</p>
        ) : (
          <>
            {withEmail.length > 0 && (
              <p className="mb-2 text-xs text-brand-ink-soft">{withEmail.length} con correo para avisarles. Correos: {withEmail.map((r) => r.email).join(", ")}</p>
            )}
            <div className="overflow-x-auto rounded-md border border-brand-line bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-brand-bg text-xs text-brand-ink-soft">
                  <tr><th className="px-3 py-2 font-medium">Buscaban</th><th className="px-3 py-2 font-medium">Correo</th><th className="px-3 py-2 font-medium">Cuándo</th><th className="px-3 py-2 font-medium">Estado</th></tr>
                </thead>
                <tbody>
                  {requests.map((r) => (
                    <tr key={r.id} className="border-t border-brand-line align-top">
                      <td className="px-3 py-2">{r.term}{r.idea ? <span className="block text-xs text-brand-ink-soft">{r.idea}</span> : null}</td>
                      <td className="px-3 py-2 text-xs">{r.email ?? <span className="text-brand-ink-soft">—</span>}</td>
                      <td className="px-3 py-2 text-xs">{date.format(r.createdAt)}</td>
                      <td className="px-3 py-2"><SearchRequestStatus id={r.id} status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-display text-lg font-semibold text-brand-ink">Palabras sin resultados</h2>
        {terms.length === 0 ? (
          <p className="text-sm text-brand-ink-soft">Todavía no hay búsquedas sin resultados.</p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-brand-line bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-brand-bg text-xs text-brand-ink-soft">
                <tr><th className="px-3 py-2 font-medium">Palabra</th><th className="px-3 py-2 font-medium">Veces</th><th className="px-3 py-2 font-medium">Última vez</th></tr>
              </thead>
              <tbody>
                {terms.map((t) => (
                  <tr key={t.id} className="border-t border-brand-line">
                    <td className="px-3 py-2">{t.term}</td>
                    <td className="px-3 py-2 tabular-nums">{t.count}</td>
                    <td className="px-3 py-2 text-xs">{date.format(t.lastAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

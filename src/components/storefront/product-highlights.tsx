/// «Lo esencial»: una tabla corta de datos del producto (como «Top highlights»
/// de Amazon) arriba de la descripción. Pedido del 2026-12-20.
export function ProductHighlights({ rows }: { rows: { label: string; value: string }[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="max-w-[1600px] mx-auto px-4 sm:px-8 pb-8">
      <h2 className="font-display text-xl font-bold uppercase tracking-wide text-brand-ink text-center mb-4">Lo esencial</h2>
      <dl className="mx-auto max-w-3xl divide-y divide-brand-line rounded-xl border border-brand-line bg-brand-surface">
        {rows.map((row) => (
          <div key={row.label} className="grid grid-cols-[8.5rem_1fr] gap-3 px-4 py-3 text-sm sm:grid-cols-[11rem_1fr]">
            <dt className="font-semibold text-brand-ink">{row.label}</dt>
            <dd className="text-brand-ink-soft">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

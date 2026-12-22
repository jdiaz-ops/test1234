/// «¿No encontraste lo que buscabas?» para mayoristas: un buscador simple que lleva a /mayoristas/buscar,
/// donde, si no hay resultados, se puede dejar la idea.
export function WholesaleSearchBand({ basePath }: { basePath: string }) {
  return (
    <section className="mx-auto mt-12 max-w-[1600px] px-4 sm:px-8">
      <div className="rounded-2xl bg-[#EBC9CE] px-4 py-8 text-center text-[#4D5A1F] sm:py-10">
        <h2 className="font-display text-xl font-semibold sm:text-2xl">¿No encontraste lo que buscabas?</h2>
        <p className="mt-1 text-sm">Escribe qué postal necesitas para tu vitrina. Si no la tengo, me cuentas y la busco.</p>
        <form action={`${basePath}/mayoristas/buscar`} method="GET" role="search" className="mx-auto mt-4 flex max-w-md gap-2">
          <input type="search" name="q" placeholder="Ej.: tucán, catedral, Cartagena" aria-label="Buscar" className="min-w-0 flex-1 rounded-full border border-brand-line bg-white px-4 py-2 text-sm text-brand-ink placeholder:text-brand-ink-soft" />
          <button type="submit" className="rounded-full bg-brand-ink px-5 py-2 text-sm font-bold text-brand-bg">Buscar</button>
        </form>
      </div>
    </section>
  );
}

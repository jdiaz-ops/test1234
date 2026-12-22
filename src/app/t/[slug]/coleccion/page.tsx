import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/storefront/store-link";
import { prisma } from "@/lib/prisma";
import { getStorefrontBrand } from "@/server/services/store-order-service";
import { getPublicBrandCollections } from "@/server/services/brand-collection-service";
import { getStorefrontTheme } from "@/server/services/brand-theme-service";
import { listStorefrontMenuForShoppers } from "@/server/services/storefront-menu-service";
import { StoreHeader } from "@/components/storefront/store-header";
import { getStoreBasePath } from "@/lib/store-base-path";
import { storeCanonical } from "@/lib/store-url";
import { COLECCION_LINEAS, GRUPO_FRASES } from "@/lib/palmera-colecciones";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) return {};
  return { title: `Colecciones — ${brand.companyName}`, alternates: storeCanonical(brand, "/coleccion") };
}

type Node = { id: string; label: string; url: string; children: Node[] };
const collectionSlug = (url: string) => /^\/coleccion\/([^/?#]+)/.exec(url)?.[1] ?? null;
const isGroup = (n: Node) => n.url === "#" || n.url === "";
const WHOLESALE_SLUG = "mayoristas";
const ALL_SLUG = "todas-las-postales";
const SERIES_SLUGS = ["series-de-6", "kits-de-6"];

function slugsUnder(node: Node): string[] {
  return node.children.flatMap((c) => [...(collectionSlug(c.url) ? [collectionSlug(c.url)!] : []), ...slugsUnder(c)]);
}

/// Página «Todas las colecciones»: ordenadas por grupo del menú (Destinos, Naturaleza, Religiosas…), con
/// buscador, nombre corto, una línea de apoyo y cuántas postales trae cada una. Mayoristas va aparte.
/// Pedido del 2026-12-22.
export default async function StorefrontCollectionsIndexPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const brand = await getStorefrontBrand(slug);
  if (!brand) notFound();

  const theme = await getStorefrontTheme(brand.id);
  const [collections, menuItems, basePath] = await Promise.all([
    getPublicBrandCollections(brand.id, { showSoldOut: theme.productListing.showSoldOut }),
    listStorefrontMenuForShoppers(brand.id),
    getStoreBasePath(slug),
  ]);

  // Cuántas postales sueltas trae cada colección.
  const counts = await prisma.productBrandCollection.groupBy({
    by: ["collectionId"],
    where: { collectionId: { in: collections.map((c) => c.id) }, product: { status: "ACTIVE", available: true, name: { startsWith: "Postal" } } },
    _count: { _all: true },
  });
  const countOf = new Map(counts.map((c) => [c.collectionId, c._count._all]));

  const bySlug = new Map(collections.map((c) => [c.slug, c]));
  const used = new Set<string>();
  const take = (slugs: string[]) =>
    slugs.flatMap((s) => {
      const c = bySlug.get(s);
      if (!c || used.has(s) || s === WHOLESALE_SLUG || s === ALL_SLUG || SERIES_SLUGS.includes(s)) return [];
      used.add(s);
      return [c];
    });

  const tree = menuItems as Node[];
  const groups = tree
    .filter((n) => isGroup(n) && n.children.length > 0)
    .map((n) => ({ id: n.id, label: n.label, items: take(slugsUnder(n)) }))
    .filter((g) => g.items.length > 0);
  const rest = collections.filter((c) => !used.has(c.slug) && c.slug !== WHOLESALE_SLUG && c.slug !== ALL_SLUG && !SERIES_SLUGS.includes(c.slug));
  const series = collections.find((c) => SERIES_SLUGS.includes(c.slug));
  const all = bySlug.get(ALL_SLUG);
  const wholesale = bySlug.get(WHOLESALE_SLUG);
  const sections = [
    ...groups.map((g) => ({ id: `g-${g.id}`, title: g.label, text: GRUPO_FRASES[g.label] ?? "", items: g.items })),
    ...(series ? [{ id: "series", title: "Series de 6 postales", text: "Una postal de cada diseño, en una sola serie", items: [series] }] : []),
    ...(rest.length > 0 ? [{ id: "mas", title: "Más colecciones", text: "", items: rest }] : []),
  ];

  const card = (c: (typeof collections)[number]) => {
    const line = COLECCION_LINEAS[c.name];
    const n = countOf.get(c.id);
    return (
      <Link key={c.id} href={`${basePath}/coleccion/${c.slug}`} className="group flex flex-col gap-2">
        <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-brand-accent-soft">
          {c.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- foto subida por la marca
            <img src={c.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
          )}
        </div>
        <div className="text-center">
          <p className="font-display text-base font-semibold leading-tight text-brand-ink sm:text-lg">{c.name}</p>
          {line && <p className="mt-0.5 text-xs leading-snug text-brand-ink-soft sm:text-sm">{line}</p>}
          {n ? <p className="mt-0.5 text-xs font-semibold text-brand-accent">{n} postales</p> : null}
        </div>
      </Link>
    );
  };

  const searchForm = (
    <form action={`${basePath}/buscar`} method="GET" role="search" className="mx-auto flex max-w-xl items-center gap-2 rounded-full border border-brand-line bg-brand-surface py-1.5 pl-4 pr-1.5">
      <input type="search" name="q" required minLength={2} maxLength={80} placeholder="Busca una palabra: colibrí, Cocora, Navidad…" aria-label="Buscar postales" className="min-w-0 flex-1 bg-transparent py-2 text-sm text-brand-ink placeholder:text-brand-ink-soft focus:outline-none sm:text-base" />
      <button type="submit" className="shrink-0 rounded-full bg-brand-button px-4 py-2 text-sm font-semibold text-brand-button-text hover:opacity-90 sm:px-5">Buscar</button>
    </form>
  );

  return (
    <div className="min-h-screen bg-brand-bg">
      <StoreHeader brandSlug={slug} brandName={brand.companyName} logoUrl={brand.logoUrl} basePath={basePath} menuItems={menuItems} />
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-8">
        <div className="mb-6 text-center">
          <h1 className="font-display text-3xl font-semibold text-brand-ink sm:text-4xl">Todas las colecciones</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-brand-ink-soft sm:text-base">Seis postales que combinan entre sí. Elige una pared.</p>
          <div className="mt-5">{searchForm}</div>
        </div>

        {collections.length === 0 ? (
          <p className="py-16 text-center text-sm text-brand-ink-soft">Todavía no hay colecciones con postales publicadas.</p>
        ) : (
          <>
            {sections.length > 1 && (
              <nav aria-label="Ir a un grupo" className="-mx-4 mb-8 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0">
                {sections.map((s) => (
                  <a key={s.id} href={`#${s.id}`} className="shrink-0 rounded-full border border-brand-line bg-brand-surface px-3 py-1 text-sm text-brand-ink hover:bg-brand-accent-soft">
                    {s.title}
                  </a>
                ))}
              </nav>
            )}

            {all && (
              <Link href={`${basePath}/coleccion/${all.slug}`} className="mb-10 flex items-center justify-between gap-3 rounded-2xl bg-brand-button px-5 py-4 text-brand-button-text hover:opacity-95">
                <span>
                  <span className="block font-display text-lg font-semibold sm:text-xl">Todas las postales</span>
                  <span className="block text-sm opacity-90">Más de mil diseños para mirar sin filtrar</span>
                </span>
                <span className="shrink-0 rounded-full bg-brand-bg px-4 py-1.5 text-sm font-semibold text-brand-ink">Ver todas →</span>
              </Link>
            )}

            <div className="space-y-12">
              {sections.map((s) => (
                <section key={s.id} id={s.id} className="scroll-mt-24">
                  <h2 className="font-display text-xl font-semibold text-brand-ink sm:text-2xl">{s.title}</h2>
                  {s.text && <p className="mb-4 mt-0.5 text-sm text-brand-ink-soft">{s.text}</p>}
                  <div className={`grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 sm:grid-cols-3 lg:grid-cols-4 ${s.text ? "" : "mt-4"}`}>{s.items.map(card)}</div>
                </section>
              ))}
            </div>

            {wholesale && (
              <section className="mt-14 rounded-2xl bg-[#EBC9CE] px-5 py-8 text-center text-[#4D5A1F]">
                <h2 className="font-display text-xl font-semibold sm:text-2xl">¿Tienes un hotel o una tienda?</h2>
                <p className="mx-auto mt-1 max-w-md text-sm">Llena tu vitrina con surtidos de postales al por mayor.</p>
                <Link href={`${basePath}/coleccion/${wholesale.slug}`} className="mt-4 inline-block rounded-full bg-brand-button px-6 py-2.5 text-sm font-semibold text-brand-button-text hover:opacity-90">
                  Ver Mayoristas
                </Link>
              </section>
            )}

            <section className="mt-14 text-center">
              <h2 className="font-display text-xl font-semibold text-brand-ink sm:text-2xl">¿No encontraste lo que buscabas?</h2>
              <p className="mb-4 mt-1 text-sm text-brand-ink-soft">Escribe lo que tienes en mente y yo lo busco.</p>
              {searchForm}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

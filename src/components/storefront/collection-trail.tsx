import Link from "@/components/storefront/store-link";
import type { Trail } from "@/lib/collection-trail";

/// Fichas con las colecciones hermanas, arriba de los productos de una colección.
export function CollectionTrail({ trail, basePath }: { trail: Trail; basePath: string }) {
  return (
    <nav aria-label={trail.heading} className="mb-6">
      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-brand-ink-soft">{trail.heading}</p>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {trail.chips.map((chip) => (
          <li key={chip.url} className="shrink-0">
            <Link
              href={`${basePath}${chip.url}`}
              className="block whitespace-nowrap rounded-full border border-brand-line bg-brand-surface px-4 py-1.5 text-sm text-brand-ink hover:border-brand-ink"
            >
              {chip.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

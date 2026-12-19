import Link from "next/link";
import { redirect } from "next/navigation";
import { requireBrandProfile } from "@/lib/current-brand";
import { listSubscribers, type SubscriberSource } from "@/server/services/store-subscriber-service";

const SOURCES: { key: SubscriberSource; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "ventana-de-bienvenida", label: "Ventana de bienvenida" },
  { key: "checkout", label: "Checkout" },
  { key: "importado", label: "Importados" },
  { key: "manual", label: "A mano" },
];

const SOURCE_LABEL: Record<string, string> = Object.fromEntries(SOURCES.map((s) => [s.key, s.label]));

const date = (d: Date) => new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" }).format(d);

/// Mi tienda → Clientes → Suscritos: la lista de correos que aceptaron recibir
/// novedades, de donde salen los envíos de correo y las audiencias para
/// anuncios (retargeting).
export default async function SuscritosPage({ searchParams }: { searchParams: Promise<{ buscar?: string; origen?: string; pagina?: string }> }) {
  const profile = await requireBrandProfile();
  if (!profile) redirect("/login");
  const params = await searchParams;
  const source = (SOURCES.find((s) => s.key === params.origen)?.key ?? "todos") as SubscriberSource;
  const { subscribers, total, page, totalPages, counts, all } = await listSubscribers(profile.id, { search: params.buscar, source, page: Number(params.pagina) || 1 });

  const href = (next: { origen?: SubscriberSource; pagina?: number }) => {
    const q = new URLSearchParams();
    if (params.buscar) q.set("buscar", params.buscar);
    const o = next.origen ?? source;
    if (o !== "todos") q.set("origen", o);
    if (next.pagina && next.pagina > 1) q.set("pagina", String(next.pagina));
    const qs = q.toString();
    return `/marca/tienda/clientes/suscritos${qs ? `?${qs}` : ""}`;
  };

  return (
    <div>
      <div className="mb-4 flex gap-1.5 text-sm">
        <Link href="/marca/tienda/clientes" className="rounded-full border border-brand-line px-4 py-1.5 text-brand-ink-soft hover:text-brand-ink">
          Clientes
        </Link>
        <span className="rounded-full bg-brand-ink px-4 py-1.5 text-white">Suscritos</span>
      </div>
      <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold text-brand-ink">Suscritos a correos</h1>
        {all > 0 && (
          <a href="/api/marca/tienda/clientes/suscritos" download className="rounded-md bg-brand-ink px-4 py-2 text-sm font-medium text-white hover:opacity-90">
            Descargar CSV
          </a>
        )}
      </div>
      <p className="mb-5 max-w-xl text-sm text-brand-ink-soft">
        Las personas que dejaron su correo en la ventana de bienvenida, en el pago o que importaste. Descarga el CSV para enviarles novedades o para subirlo
        como audiencia personalizada en Meta (retargeting): Meta solo lee la columna «email».
      </p>

      {all === 0 ? (
        <p className="text-sm text-brand-ink-soft">Todavía no hay suscritos. Aparecerán aquí cuando alguien deje su correo en la tienda.</p>
      ) : (
        <>
          <form action="/marca/tienda/clientes/suscritos" className="mb-3 flex flex-wrap gap-2">
            {source !== "todos" && <input type="hidden" name="origen" value={source} />}
            <input type="search" name="buscar" defaultValue={params.buscar} placeholder="Buscar por correo o nombre" className="input max-w-sm" />
            <button type="submit" className="rounded-md border border-brand-line px-4 py-2 text-sm hover:bg-brand-accent-soft">
              Buscar
            </button>
          </form>
          <div className="mb-4 flex flex-wrap gap-1.5">
            {SOURCES.map((s) => {
              const n = s.key === "todos" ? all : (counts[s.key] ?? 0);
              if (s.key !== "todos" && n === 0 && source !== s.key) return null;
              return (
                <Link
                  key={s.key}
                  href={href({ origen: s.key })}
                  className={`rounded-full px-3 py-1.5 text-xs ${source === s.key ? "bg-brand-ink text-white" : "border border-brand-line text-brand-ink-soft hover:text-brand-ink"}`}
                >
                  {s.label} <span className="font-mono opacity-70">{n.toLocaleString("es-CO")}</span>
                </Link>
              );
            })}
          </div>

          {subscribers.length === 0 ? (
            <p className="text-sm text-brand-ink-soft">Ningún suscrito coincide con esa búsqueda.</p>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-brand-line bg-brand-surface">
              <div className="hidden grid-cols-[2fr_1.2fr_1fr] gap-3 border-b border-brand-line px-4 py-2 text-xs font-medium text-brand-ink-soft sm:grid">
                <span>Correo</span>
                <span>Origen</span>
                <span>Desde</span>
              </div>
              <div className="divide-y divide-brand-line">
                {subscribers.map((s) => (
                  <Link
                    key={s.email}
                    href={`/marca/tienda/clientes/${encodeURIComponent(s.email)}`}
                    className="grid grid-cols-1 gap-1 px-4 py-3 text-sm hover:bg-brand-bg sm:grid-cols-[2fr_1.2fr_1fr] sm:gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-brand-ink">{s.email}</p>
                      {s.name && <p className="truncate text-xs text-brand-ink-soft">{s.name}</p>}
                    </div>
                    <span className="text-xs text-brand-ink-soft">{SOURCE_LABEL[s.subscribeSource ?? ""] ?? "—"}</span>
                    <span className="text-xs text-brand-ink-soft">{date(s.subscribedAt ?? s.createdAt)}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-xs text-brand-ink-soft">
              <span>
                {total.toLocaleString("es-CO")} suscritos · página {page} de {totalPages}
              </span>
              <div className="flex gap-2">
                {page > 1 && (
                  <Link href={href({ pagina: page - 1 })} className="rounded-md border border-brand-line px-3 py-1.5 hover:bg-brand-accent-soft">
                    Anterior
                  </Link>
                )}
                {page < totalPages && (
                  <Link href={href({ pagina: page + 1 })} className="rounded-md border border-brand-line px-3 py-1.5 hover:bg-brand-accent-soft">
                    Siguiente
                  </Link>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

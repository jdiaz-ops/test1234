import Link from "@/components/storefront/store-link";
import type { ThemeConfig } from "@/lib/brand-theme";
import { resolveColorRef } from "@/lib/brand-theme";
import { splitBrandName } from "@/lib/brand-wordmark";
import { storefrontLogoSrc } from "@/lib/logo-src";

type MenuItem = { id: string; label: string; url: string };

/// Pie de página de la vitrina — no existía antes de esta ronda. Colores
/// propios (opcional, referencia a los mismos roles que el resto del
/// tema), menú de navegación reutilizado (el mismo que arma
/// StorefrontMenuPanel en el portal, no uno aparte para el footer),
/// "sobre nosotros", datos de contacto, redes, y sellos de confianza
/// (solo imagen — ver la nota de seguridad en brand-theme.ts). Ver
/// conversación del 2026-09-14, referencia de Tiendanube.
export function StoreFooter({
  config,
  colors,
  phone,
  websiteUrl,
  instagramHandle,
  tiktokHandle,
  menuItems,
  pages = [],
  basePath,
  brandSlug = "",
  brandName = "",
  logoUrl = null,
}: {
  config: ThemeConfig["footer"];
  colors: ThemeConfig["colors"];
  phone: string | null;
  websiteUrl: string | null;
  instagramHandle: string | null;
  tiktokHandle: string | null;
  menuItems: MenuItem[];
  /// Páginas propias de la marca (políticas, quiénes somos…): van en la
  /// segunda columna; si no hay, esa columna repite el menú como antes.
  pages?: { title: string; slug: string }[];
  basePath: string;
  brandSlug?: string;
  brandName?: string;
  logoUrl?: string | null;
}) {
  const bg = config.useCustomColors ? resolveColorRef(colors, config.bgColorRef) : "var(--brand-ink)";
  const text = config.useCustomColors ? resolveColorRef(colors, config.textColorRef) : "var(--brand-bg)";

  const hasSocial = instagramHandle || tiktokHandle;
  const hasContact = config.contact.show && (phone || websiteUrl);
  const hasMenu = config.menuPrimary.show && menuItems.length > 0;
  const hasPages = pages.length > 0;
  const hasAnything =
    config.aboutUs.show ||
    hasMenu ||
    (config.menuSecondary.show && (hasPages || menuItems.length > 0)) ||
    hasContact ||
    hasSocial;

  if (config.layout === "brand") {
    const name = splitBrandName(brandName);
    const col = (title: string, links: { label: string; href: string }[]) => (
      <div>
        <p className="mb-2 font-display text-base font-semibold">{title}</p>
        <ul className="space-y-1.5">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={`${basePath}${l.href}`} className="opacity-85 hover:opacity-100">{l.label}</Link>
            </li>
          ))}
        </ul>
      </div>
    );
    return (
      <footer style={{ background: bg, color: text }} className="mt-0">
        <div className="mx-auto max-w-[1600px] px-5 pb-5 pt-9 sm:px-8 sm:pt-12">
          <div className="grid gap-8 sm:grid-cols-[1.2fr_2fr] sm:gap-12">
            <div>
              <div className="flex items-center gap-3">
                {logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- logo subido por la marca
                  <img src={storefrontLogoSrc(brandSlug, logoUrl) ?? logoUrl} alt="" className="h-14 w-auto rounded-xl object-contain" />
                )}
                <span className="flex flex-col leading-none">
                  <span className="font-display text-xl font-semibold tracking-wide sm:text-2xl">{name.top}</span>
                  {name.bottom && <span className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.34em] opacity-80 sm:text-xs">{name.bottom}</span>}
                </span>
              </div>
              {config.tagline && <p className="mt-3 max-w-xs text-sm opacity-80">{config.tagline}</p>}
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-6 text-sm sm:grid-cols-3">
              {col("Explora", [
                { label: "Todas las postales", href: "/coleccion/todas-las-postales" },
                { label: "Colecciones", href: "/coleccion" },
                { label: "Destinos", href: "/destinos" },
              ])}
              {col("Tienda", [
                { label: "Series de 6 postales", href: "/coleccion/series-de-6" },
                { label: "Mayoristas", href: "/coleccion/mayoristas" },
              ])}
              <div>
                <p className="mb-2 font-display text-base font-semibold">Ayuda</p>
                <ul className="space-y-1.5">
                  {pages.map((page) => (
                    <li key={page.slug}>
                      <Link href={`${basePath}/pagina/${page.slug}`} className="opacity-85 hover:opacity-100">{page.title}</Link>
                    </li>
                  ))}
                  <li>
                    <Link href={`${basePath}/politica-de-privacidad`} className="opacity-85 hover:opacity-100">Privacidad</Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-sm" style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}>
            {instagramHandle && (
              <a href={`https://instagram.com/${instagramHandle.replace(/^@/, "")}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border px-4 py-1.5 hover:opacity-100" style={{ borderColor: "color-mix(in srgb, currentColor 40%, transparent)" }}>
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth={1.8} aria-hidden="true">
                  <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.2" cy="6.8" r=".6" />
                </svg>
                Instagram
              </a>
            )}
            <span className="text-xs opacity-70">Envíos a todo el país</span>
          </div>
        </div>
      </footer>
    );
  }

  if (!hasAnything) return null;

  return (
    <footer style={{ background: bg, color: text }} className="mt-16">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-8 py-10 grid grid-cols-1 sm:grid-cols-3 gap-8 text-sm">
        {config.aboutUs.show && (
          <div>
            {config.aboutUs.title && (
              <p className="font-display font-semibold mb-2">{config.aboutUs.title}</p>
            )}
            {config.aboutUs.description && (
              <p className="opacity-80 leading-relaxed">{config.aboutUs.description}</p>
            )}
          </div>
        )}

        {hasMenu && (
          <div>
            <p className="font-display font-semibold mb-2">{config.menuPrimary.title || "Menú"}</p>
            <ul className="space-y-1.5">
              {menuItems.map((item) => (
                <li key={item.id}>
                  {item.url.trim() === "#" || item.url.trim() === "" ? (
                    <span className="opacity-80">{item.label}</span>
                  ) : (
                    <Link
                      href={item.url.startsWith("/") ? `${basePath}${item.url}` : item.url}
                      className="opacity-80 hover:opacity-100"
                    >
                      {item.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {config.menuSecondary.show && hasPages && (
          <div>
            <p className="font-display font-semibold mb-2">{config.menuSecondary.title || "Información"}</p>
            <ul className="space-y-1.5">
              {pages.map((page) => (
                <li key={`page-${page.slug}`}>
                  <Link href={`${basePath}/pagina/${page.slug}`} className="opacity-80 hover:opacity-100">
                    {page.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {config.menuSecondary.show && !hasPages && menuItems.length > 0 && (
          <div>
            <p className="font-display font-semibold mb-2">{config.menuSecondary.title || "Menú"}</p>
            <ul className="space-y-1.5">
              {menuItems.map((item) => (
                <li key={`secondary-${item.id}`}>
                  <Link
                    href={item.url.startsWith("/") ? `${basePath}${item.url}` : item.url}
                    className="opacity-80 hover:opacity-100"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(hasContact || hasSocial) && (
          <div className="space-y-4">
            {hasContact && (
              <div>
                <p className="font-display font-semibold mb-2">{config.contact.title || "Contáctanos"}</p>
                <ul className="space-y-1 opacity-80">
                  {phone && <li>{phone}</li>}
                  {websiteUrl && (
                    <li>
                      <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="hover:opacity-100">
                        {websiteUrl.replace(/^https?:\/\//, "")}
                      </a>
                    </li>
                  )}
                </ul>
              </div>
            )}
            {hasSocial && (
              <div>
                <p className="font-display font-semibold mb-2">{config.social.title || "Síguenos"}</p>
                <div className="flex gap-3 opacity-80">
                  {instagramHandle && (
                    <a
                      href={`https://instagram.com/${instagramHandle.replace(/^@/, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:opacity-100"
                    >
                      Instagram
                    </a>
                  )}
                  {tiktokHandle && (
                    <a
                      href={`https://tiktok.com/@${tiktokHandle.replace(/^@/, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:opacity-100"
                    >
                      TikTok
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sin "{marca} · vendido con Marcolini" al pie (2026-10-01) ni
          "Sellos personalizados" (se quitaron del editor, 2026-10-19). */}
      <div className="pb-4" />
    </footer>
  );
}

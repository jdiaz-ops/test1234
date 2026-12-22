import Link from "@/components/storefront/store-link";
import { WHOLESALE_NAV } from "@/lib/wholesale-nav";
import { storefrontLogoSrc } from "@/lib/logo-src";
import { splitBrandName } from "@/lib/brand-wordmark";

/// Pie de página de la zona de mayoristas: el logo, la frase de la marca y el contacto comercial. Sin condiciones ni
/// precios: eso ya está en la portada. Pedido del 2026-12-22.
export function WholesaleFooter({ basePath, brandSlug, brandName, logoUrl, phone, instagramHandle }: { basePath: string; brandSlug: string; brandName: string; logoUrl: string | null; phone: string | null; instagramHandle: string | null }) {
  const handle = instagramHandle?.replace(/^@/, "");
  const whatsapp = phone?.replace(/\D/g, "");
  const name = splitBrandName(brandName);
  return (
    <footer id="contacto" className="scroll-mt-28 bg-brand-ink text-brand-bg">
      <div className="mx-auto grid max-w-[1600px] gap-8 px-4 py-10 sm:px-8 md:grid-cols-2 md:gap-12">
        <div>
          <div className="flex items-center gap-3">
            {logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- logo subido por la marca
              <img src={storefrontLogoSrc(brandSlug, logoUrl) ?? logoUrl} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover shadow-sm ring-1 ring-white/25" />
            )}
            <span className="flex flex-col leading-none">
              <span className="font-display text-xl font-semibold tracking-wide sm:text-2xl">{name.top}</span>
              {name.bottom && <span className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.34em] opacity-80 sm:text-xs">{name.bottom}</span>}
            </span>
            <span className="ml-1 rounded-full border border-white/40 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.2em]">Mayoristas</span>
          </div>
          <p className="mt-3 max-w-xs text-sm opacity-80">Postales para llenar la vitrina de tu hotel, hostal o tienda.</p>
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] opacity-70">Habla conmigo</p>
          <ul className="mt-3 space-y-1.5 text-sm">
            {handle && <li><a href={`https://instagram.com/${handle}`} target="_blank" rel="noopener noreferrer" className="hover:underline">Instagram @{handle}</a></li>}
            {whatsapp && <li><a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="hover:underline">WhatsApp {phone}</a></li>}
            <li><Link href={basePath || "/"} className="hover:underline">Ir a la tienda →</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/15">
        <nav className="mx-auto flex max-w-[1600px] flex-wrap gap-x-6 gap-y-2 px-4 py-4 text-xs opacity-80 sm:px-8" aria-label="Mayoristas">
          {WHOLESALE_NAV.map((n) => (
            <Link key={n.href} href={`${basePath}${n.href}`} className="hover:underline">{n.label}</Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

import Link from "@/components/storefront/store-link";
import { copFormat } from "@/lib/pack-pricing";
import { WHOLESALE_FREE_SHIPPING_FROM, WHOLESALE_MIN_POSTALES, WHOLESALE_PACK_SIZE } from "@/lib/wholesale-pricing";
import { WHOLESALE_NAV } from "@/components/storefront/wholesale-header";

/// Pie de página de la zona de mayoristas: contacto comercial y condiciones, sin lo de la tienda pública.
export function WholesaleFooter({ basePath, brandName, phone, instagramHandle }: { basePath: string; brandName: string; phone: string | null; instagramHandle: string | null }) {
  const handle = instagramHandle?.replace(/^@/, "");
  const whatsapp = phone?.replace(/\D/g, "");
  return (
    <footer id="contacto" className="scroll-mt-28 bg-brand-ink text-brand-bg">
      <div className="mx-auto grid max-w-[1600px] gap-10 px-4 py-12 sm:px-8 md:grid-cols-3">
        <div>
          <p className="font-display text-xl font-semibold">{brandName} · Mayoristas</p>
          <p className="mt-2 max-w-xs text-sm opacity-80">Postales para llenar la vitrina de tu hotel, hostal o tienda.</p>
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] opacity-70">Condiciones</p>
          <ul className="mt-3 space-y-1.5 text-sm">
            <li>Pedido mínimo: {WHOLESALE_MIN_POSTALES} postales</li>
            <li>Postales sueltas en paquetes de {WHOLESALE_PACK_SIZE}</li>
            <li>Envío gratis desde {copFormat(WHOLESALE_FREE_SHIPPING_FROM)}</li>
            <li>Mientras más postales, menor el precio de cada una</li>
          </ul>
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

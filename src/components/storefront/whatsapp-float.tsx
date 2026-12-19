import type { ThemeConfig } from "@/lib/brand-theme";

/// Botón verde de WhatsApp fijo en una esquina de la tienda: abre la
/// conversación con el número de la marca (wa.me) y un mensaje ya escrito.
/// Se configura en theme.whatsapp. En celular sube para no tapar la barra de
/// abajo cuando está activa.
export function WhatsAppFloat({ config, aboveBottomNav }: { config: ThemeConfig["whatsapp"]; aboveBottomNav: boolean }) {
  if (!config.enabled || !config.number) return null;
  const text = config.message.trim();
  const href = `https://wa.me/${config.number}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Escríbenos por WhatsApp"
      className={`fixed right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#1F8A4C] text-white shadow-lg transition hover:scale-105 sm:bottom-6 sm:right-6 ${aboveBottomNav ? "bottom-20" : "bottom-5"}`}
    >
      <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 20l1.3-4.2A8 8 0 1 1 8.4 19z" />
        <path d="M9 9.5c.3 2 2.5 4.2 5 5l1.3-1.2-1.8-1-.8.7c-.8-.4-1.5-1.1-1.9-1.9l.7-.8-1-1.8z" />
      </svg>
    </a>
  );
}

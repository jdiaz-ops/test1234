"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { ThemeConfig } from "@/lib/brand-theme";

/// Pop-up promocional. Con `emailCapture` es la ventana de bienvenida
/// («10% en tu primera compra»): imagen arriba, correo y botón; al enviarlo
/// guarda el correo como cliente suscrito (ver store-subscriber-service.ts) y
/// muestra el código de descuento. Sale en celular y en computador, una vez
/// por sesión (y no vuelve si ya dejó su correo). Sin `emailCapture` es el
/// pop-up de siempre: solo computadoras, imagen y enlace.
///
/// Reglas (2026-12-29): no sale apenas carga la página, sino a los 10 segundos o cuando la persona baja
/// un poco; si la cierra no vuelve en 7 días; si ya salió no vuelve en 24 horas; nunca sale en el pago, en
/// la página del pedido ni en la zona de mayoristas.
const SHOW_AFTER_MS = 10_000;
const SCROLL_FRACTION = 0.4;
const REOPEN_AFTER_CLOSE_MS = 7 * 24 * 3600 * 1000;
const REOPEN_AFTER_SHOWN_MS = 24 * 3600 * 1000;
const BLOCKED_PATH = /(^|\/)(checkout|pedido|mayoristas)(\/|$)/;

function recent(key: string, withinMs: number): boolean {
  const at = Number(localStorage.getItem(key));
  return Number.isFinite(at) && at > 0 && Date.now() - at < withinMs;
}

export function PromoPopup({
  config,
  brandSlug,
}: {
  config: ThemeConfig["popup"];
  brandSlug: string;
}) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const pathname = usePathname();
  const blocked = BLOCKED_PATH.test(pathname ?? "");
  const [eligible, setEligible] = useState(false);
  const closedKey = `marcolini_popup_closed_${brandSlug}`;
  const shownKey = `marcolini_popup_shown_${brandSlug}`;

  function dismiss() {
    setOpen(false);
    try {
      localStorage.setItem(closedKey, String(Date.now()));
    } catch {
      // sin almacenamiento: puede volver a salir en otra visita
    }
  }

  // ¿Le toca verlo? Se decide una vez, al montar, según lo que recuerde el navegador.
  useEffect(() => {
    if (!config.enabled || !config.imageUrl) return;
    const key = `marcolini_popup_seen_${brandSlug}`;
    const doneKey = `marcolini_popup_done_${brandSlug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      if (config.emailCapture && localStorage.getItem(doneKey)) return;
      if (recent(closedKey, REOPEN_AFTER_CLOSE_MS) || recent(shownKey, REOPEN_AFTER_SHOWN_MS)) return;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- decide si mostrar el pop-up según el almacenamiento del navegador, solo se puede leer tras montar
      setEligible(true);
    } catch {
      // Almacenamiento no disponible (modo privado) — simplemente no se
      // muestra el pop-up, no rompe nada.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al montar, a propósito
  }, []);

  // Se abre a los 10 segundos o cuando baja un poco, lo primero que pase, y no en páginas de compra.
  useEffect(() => {
    if (!eligible || open || blocked) return;
    const show = () => {
      setOpen(true);
      setEligible(false);
      try {
        sessionStorage.setItem(`marcolini_popup_seen_${brandSlug}`, "1");
        localStorage.setItem(shownKey, String(Date.now()));
      } catch {
        // sin almacenamiento
      }
    };
    const timer = window.setTimeout(show, SHOW_AFTER_MS);
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max > 0 && window.scrollY / max >= SCROLL_FRACTION) show();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- depende solo de cuándo le toca y de la página
  }, [eligible, open, blocked]);

  // Si estaba abierto y la persona entra al pago o a mayoristas, se esconde sin contarlo como «cerrado».
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacciona al cambio de página
    if (blocked && open) setOpen(false);
  }, [blocked, open]);

  useEffect(() => {
    if (!open || !config.emailCapture) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dismiss();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dismiss solo usa estado estable
  }, [open, config.emailCapture]);

  if (!open || !config.imageUrl) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setState("sending");
    try {
      const res = await fetch(`/api/tienda/${encodeURIComponent(brandSlug)}/bienvenida`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string | null };
      if (!res.ok) {
        setError(data.error ?? "No pudimos guardar tu correo. Intenta de nuevo.");
        setState("idle");
        return;
      }
      setCode(data.code ?? null);
      setState("done");
      try {
        localStorage.setItem(`marcolini_popup_done_${brandSlug}`, "1");
      } catch {
        // sin almacenamiento: la ventana puede volver a salir en otra visita
      }
    } catch {
      setError("No pudimos guardar tu correo. Intenta de nuevo.");
      setState("idle");
    }
  }

  if (config.emailCapture) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={config.title || "Bienvenida"}>
        <div className="relative my-auto w-full max-w-md overflow-hidden rounded-2xl bg-brand-ink text-brand-bg shadow-xl">
          <button
            type="button"
            onClick={dismiss}
            aria-label="Cerrar"
            className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-brand-bg/95 text-xl text-brand-ink hover:bg-brand-bg"
          >
            ×
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen subida por la marca */}
          <img src={config.imageUrl} alt="" className="aspect-[1200/640] w-full object-cover" />
          <div className="px-6 pb-7 pt-6 text-center">
            {state === "done" ? (
              <>
                <h2 className="font-display text-2xl font-semibold leading-tight">¡Listo! Gracias por suscribirte</h2>
                {code ? (
                  <>
                    <p className="mt-3 text-sm opacity-90">Usa este código en tu primera compra:</p>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(code).then(() => setCopied(true)).catch(() => {});
                      }}
                      className="mt-3 inline-block rounded-md border-2 border-dashed border-brand-bg px-5 py-3 font-mono text-xl font-bold tracking-widest"
                    >
                      {code}
                    </button>
                    <p className="mt-2 text-xs opacity-80">{copied ? "Código copiado" : "Toca el código para copiarlo"}</p>
                  </>
                ) : (
                  <p className="mt-3 text-sm opacity-90">Pronto te escribimos con novedades.</p>
                )}
                <button type="button" onClick={dismiss} className="mt-5 rounded-full bg-brand-bg px-6 py-2.5 text-sm font-bold text-brand-ink">
                  Seguir comprando
                </button>
              </>
            ) : (
              <form onSubmit={submit} noValidate>
                <h2 className="font-display text-2xl font-semibold leading-tight sm:text-3xl">{config.title || config.phrase}</h2>
                {config.subtitle && <p className="mt-2 text-sm opacity-90">{config.subtitle}</p>}
                <label htmlFor="popup-email" className="mt-5 block text-left text-xs opacity-90">
                  Tu correo electrónico
                </label>
                <input
                  id="popup-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nombre@correo.com"
                  className="mt-1 w-full rounded-md border-0 bg-white px-4 py-3 text-base text-neutral-900"
                />
                {error && (
                  <p role="alert" className="mt-2 text-left text-sm font-medium text-[#FFD9D2]">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={state === "sending"}
                  className="mt-4 w-full rounded-full bg-brand-bg px-6 py-3 text-base font-bold tracking-wide text-brand-ink hover:opacity-90 disabled:opacity-60"
                >
                  {state === "sending" ? "Enviando…" : config.buttonText || "Suscribirme"}
                </button>
                <p className="mt-3 text-xs opacity-75">Sin spam. Puedes darte de baja cuando quieras.</p>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="hidden sm:flex fixed inset-0 z-50 items-center justify-center bg-black/50 p-6">
      <div className="relative max-w-md w-full bg-brand-surface rounded-2xl overflow-hidden shadow-xl">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Cerrar"
          className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60"
        >
          ×
        </button>
        <a href={config.link || "#"} onClick={(e) => !config.link && e.preventDefault()}>
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen subida por la marca */}
          <img src={config.imageUrl} alt="" className="w-full h-auto" />
        </a>
        {config.phrase && (
          <p className="text-center font-display font-medium text-brand-ink p-4">
            {config.phrase}
          </p>
        )}
      </div>
    </div>
  );
}

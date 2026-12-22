"use client";

import { useState } from "react";

/// «No hay» en el buscador: la persona deja su idea y, si quiere, su correo para que le avisen
/// cuando exista. Se guarda en el panel de la tienda (admin → Búsquedas).
export function SearchRequestForm({ brandSlug, term, wholesale = false }: { brandSlug: string; term: string; wholesale?: boolean }) {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setState("sending");
    const res = await fetch(`/api/tienda/${brandSlug}/busquedas`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ term, email, consent, ...(wholesale ? { idea: "[Mayorista]" } : {}) }),
    }).catch(() => null);
    if (res?.ok) {
      setState("done");
      return;
    }
    const body = await res?.json().catch(() => null);
    setError(body?.error ?? "No pude guardarla. Intenta de nuevo.");
    setState("idle");
  }

  if (state === "done") {
    return (
      <p className="rounded-xl bg-brand-accent-soft p-4 text-sm text-brand-ink">
        Gracias por contármelo. {email ? "Si la hago, te aviso a tu correo." : "La anoté para tenerla en cuenta."}
      </p>
    );
  }
  return (
    <form onSubmit={send} className="mx-auto max-w-md space-y-3 rounded-xl border border-brand-line bg-brand-surface p-4 text-left">
      <p className="text-sm text-brand-ink">¿Quieres que te avise si la hago?</p>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Tu correo (opcional)"
        className="w-full rounded-full border border-brand-line bg-brand-bg px-4 py-2.5 text-sm text-brand-ink focus:outline-none focus:ring-1 focus:ring-brand-accent"
      />
      {email && (
        <label className="flex items-start gap-2 text-xs text-brand-ink-soft">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
          <span>Acepto que usen mi correo solo para avisarme de esta postal.</span>
        </label>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button type="submit" disabled={state === "sending"} className="w-full rounded-full bg-brand-button px-5 py-2.5 text-sm font-semibold text-brand-button-text hover:opacity-90 disabled:opacity-60">
        {email ? "Avísame si la haces" : "Dejar mi idea"}
      </button>
    </form>
  );
}

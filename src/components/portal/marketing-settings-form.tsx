"use client";

import { useState } from "react";

type Flag = { key: string; label: string; help: string };

/// Interruptores del marketing automático: el general y uno por flujo.
export function MarketingSettingsForm({ initial, flags }: { initial: Record<string, boolean>; flags: Flag[] }) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function toggle(key: string, value: boolean) {
    const previous = values;
    setValues({ ...values, [key]: value });
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/marca/tienda/marketing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [key]: value }) });
      if (!res.ok) throw new Error();
      setMessage("Guardado.");
    } catch {
      setValues(previous);
      setMessage("No se pudo guardar. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <label className="flex items-start gap-3 rounded-md border border-brand-line bg-white p-4">
        <input type="checkbox" className="mt-1 h-5 w-5" checked={Boolean(values.enabled)} disabled={saving} onChange={(e) => toggle("enabled", e.target.checked)} />
        <span>
          <span className="block text-sm font-semibold text-brand-ink">Marketing automático {values.enabled ? "prendido" : "apagado"}</span>
          <span className="block text-xs text-brand-ink-soft">Prende esto solo cuando el correo de envío (Resend y tu dominio) ya esté configurado. Mientras esté apagado no sale ningún correo.</span>
        </span>
      </label>
      <ul className="mt-3 space-y-2">
        {flags.map((f) => (
          <li key={f.key}>
            <label className="flex items-start gap-3 rounded-md border border-brand-line bg-white px-4 py-3">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={Boolean(values[f.key])} disabled={saving} onChange={(e) => toggle(f.key, e.target.checked)} />
              <span>
                <span className="block text-sm font-medium text-brand-ink">{f.label}</span>
                <span className="block text-xs text-brand-ink-soft">{f.help}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-2 h-5 text-xs text-brand-ink-soft" aria-live="polite">{message}</p>
    </div>
  );
}

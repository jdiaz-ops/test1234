"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Copy = { subject: string; preheader: string; title: string; intro: string; cta: string };
type Item = { flow: string; label: string; when: string; base: Copy; own: Copy; customized: boolean };

const input = "w-full rounded-md border border-brand-line bg-white px-3 py-2 text-sm text-brand-ink";
const primary = "rounded-full bg-brand-accent px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50";
const secondary = "rounded-full border border-brand-line bg-white px-4 py-2 text-sm font-medium text-brand-ink hover:bg-brand-bg disabled:opacity-50";

const FIELDS: { key: keyof Copy; label: string; area?: boolean; max: number }[] = [
  { key: "subject", label: "Asunto (lo primero que ven en su bandeja)", max: 120 },
  { key: "preheader", label: "Avance (la frase gris junto al asunto)", max: 140 },
  { key: "title", label: "Título dentro del correo", max: 120 },
  { key: "intro", label: "Mensaje (deja una línea en blanco para separar párrafos)", area: true, max: 4000 },
  { key: "cta", label: "Texto del botón", max: 40 },
];

export function FlowTemplatesPanel({ items }: { items: Item[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.flow} className="rounded-md border border-brand-line bg-white">
          <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left" onClick={() => setOpen(open === item.flow ? null : item.flow)}>
            <span>
              <span className="block text-sm font-semibold text-brand-ink">
                {item.label}
                {item.customized && <span className="ml-2 rounded-full bg-brand-bg px-2 py-0.5 text-xs font-normal text-brand-ink-soft">Texto propio</span>}
              </span>
              <span className="block text-xs text-brand-ink-soft">{item.when}</span>
            </span>
            <span className="text-sm text-brand-ink-soft">{open === item.flow ? "Cerrar" : "Ver y editar"}</span>
          </button>
          {open === item.flow && <Editor item={item} onChanged={() => router.refresh()} />}
        </li>
      ))}
    </ul>
  );
}

function Editor({ item, onChanged }: { item: Item; onChanged: () => void }) {
  const [form, setForm] = useState<Copy>(item.own);
  const [html, setHtml] = useState("");
  const [subject, setSubject] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const url = `/api/marca/tienda/marketing/correos/${item.flow}`;

  const call = useCallback(async (method: string, body?: unknown): Promise<Record<string, unknown> | null> => {
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setMessage({ ok: false, text: String(data.error ?? "No se pudo. Intenta de nuevo.") });
        return null;
      }
      return data;
    } catch {
      setMessage({ ok: false, text: "No se pudo. Revisa tu conexión e intenta de nuevo." });
      return null;
    }
  }, [url]);

  // La vista previa se actualiza sola un momento después de dejar de escribir.
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const data = await call("POST", { action: "vista", draft: form });
      if (data) {
        setHtml(String(data.html ?? ""));
        setSubject(String(data.subject ?? ""));
      }
    }, 500);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [form, call]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    await fn();
    setBusy(false);
  }

  const onSave = () => run(async () => {
    if (await call("PUT", form)) {
      setMessage({ ok: true, text: "Guardado. Desde ahora sale con este texto." });
      onChanged();
    }
  });
  const onTest = () => run(async () => {
    if (await call("POST", { action: "prueba", draft: form })) setMessage({ ok: true, text: "Te mandé una prueba a tu correo. Revisa la bandeja y también spam." });
  });
  const onReset = () => run(async () => {
    if (!window.confirm("¿Volver al texto original de este correo?")) return;
    if (await call("DELETE")) {
      setForm({ subject: "", preheader: "", title: "", intro: "", cta: "" });
      setMessage({ ok: true, text: "Listo, volvió al texto original." });
      onChanged();
    }
  });

  return (
    <div className="grid gap-5 border-t border-brand-line p-4 lg:grid-cols-2">
      <div className="space-y-3">
        <p className="text-xs text-brand-ink-soft">
          Lo que dejes vacío se queda con el texto original (se ve de gris dentro de cada casilla). Puedes usar estas palabras entre llaves y se cambian por los datos de cada persona:{" "}
          <code>{"{nombre}"}</code>, <code>{"{codigo}"}</code>, <code>{"{tema}"}</code> y <code>{"{envio}"}</code> (desde cuánto es gratis el envío).
        </p>
        {FIELDS.map((f) => (
          <label key={f.key} className="block text-sm text-brand-ink">
            {f.label}
            {f.area ? (
              <textarea className={`${input} mt-1 min-h-36`} value={form[f.key]} placeholder={item.base[f.key]} maxLength={f.max} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            ) : (
              <input className={`${input} mt-1`} value={form[f.key]} placeholder={item.base[f.key]} maxLength={f.max} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            )}
          </label>
        ))}
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" className={primary} disabled={busy} onClick={onSave}>Guardar</button>
          <button type="button" className={secondary} disabled={busy} onClick={onTest}>Enviarme una prueba</button>
          {item.customized && <button type="button" className={secondary} disabled={busy} onClick={onReset}>Volver al original</button>}
        </div>
        <p className={`min-h-5 text-sm ${message?.ok ? "text-green-700" : "text-red-700"}`} aria-live="polite">{message?.text}</p>
      </div>
      <div>
        <p className="mb-2 text-xs text-brand-ink-soft">Así lo ve quien lo recibe (con datos de ejemplo: Ana y el código PRIMERA10).</p>
        {subject && <p className="mb-2 rounded-md bg-brand-bg px-3 py-2 text-xs text-brand-ink"><b>Asunto:</b> {subject}</p>}
        <iframe title={`Vista previa: ${item.label}`} srcDoc={html} sandbox="" className="h-[640px] w-full rounded-md border border-brand-line bg-white" />
      </div>
    </div>
  );
}

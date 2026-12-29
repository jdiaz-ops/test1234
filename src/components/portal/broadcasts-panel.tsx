"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Item = {
  id: string;
  subject: string;
  preheader: string;
  title: string;
  body: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  status: string;
  total: number;
  sent: number;
  failed: number;
  createdAt: string;
};

type Form = { subject: string; preheader: string; title: string; body: string; imageUrl: string; ctaLabel: string; ctaUrl: string };

const STATUS: Record<string, string> = { DRAFT: "Borrador", SENDING: "Enviando", SENT: "Enviado" };
const input = "w-full rounded-md border border-brand-line bg-white px-3 py-2 text-sm text-brand-ink";
const primary = "rounded-full bg-brand-accent px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50";
const secondary = "rounded-full border border-brand-line bg-white px-4 py-2 text-sm font-medium text-brand-ink hover:bg-brand-bg disabled:opacity-50";

export function BroadcastsPanel({ items, subscribers, defaultUrl }: { items: Item[]; subscribers: number; defaultUrl: string }) {
  const router = useRouter();
  const blank: Form = { subject: "", preheader: "", title: "", body: "", imageUrl: "", ctaLabel: "Ver la tienda", ctaUrl: defaultUrl };
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [open, setOpen] = useState(items.length === 0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const set = (key: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value });

  async function call(url: string, method: string, body?: unknown): Promise<Record<string, unknown> | null> {
    setBusy(true);
    setMessage(null);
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
    } finally {
      setBusy(false);
    }
  }

  /// Guarda el borrador (nuevo o editado) y devuelve su id.
  async function save(): Promise<string | null> {
    if (editingId) {
      const data = await call(`/api/marca/tienda/difusiones/${editingId}`, "PUT", form);
      return data ? editingId : null;
    }
    const data = await call("/api/marca/tienda/difusiones", "POST", form);
    if (!data) return null;
    setEditingId(String(data.id));
    return String(data.id);
  }

  async function onSave() {
    if (await save()) {
      setMessage({ ok: true, text: "Borrador guardado." });
      router.refresh();
    }
  }

  async function onTest() {
    const id = await save();
    if (!id) return;
    const data = await call(`/api/marca/tienda/difusiones/${id}`, "POST", { action: "prueba" });
    if (data) setMessage({ ok: true, text: "Te mandé una prueba a tu correo. Revisa la bandeja y también spam." });
    router.refresh();
  }

  async function onSend() {
    if (!window.confirm(`¿Enviar este correo a ${subscribers} suscritos? No se puede deshacer.`)) return;
    const id = await save();
    if (!id) return;
    const data = await call(`/api/marca/tienda/difusiones/${id}`, "POST", { action: "enviar" });
    if (data) {
      setMessage({ ok: true, text: data.finished ? "Listo, el correo ya salió a todos los suscritos." : "Empezó el envío. Si faltan personas, oprime «Continuar envío» en la lista." });
      setEditingId(null);
      setForm(blank);
      setOpen(false);
    }
    router.refresh();
  }

  async function onContinue(id: string) {
    const data = await call(`/api/marca/tienda/difusiones/${id}`, "POST", { action: "continuar" });
    if (data) setMessage({ ok: true, text: data.finished ? "Listo, el correo ya salió a todos." : "Se mandó otro tramo. Si faltan personas, vuelve a oprimir «Continuar envío»." });
    router.refresh();
  }

  async function onDelete(id: string) {
    if (!window.confirm("¿Borrar este borrador?")) return;
    if (await call(`/api/marca/tienda/difusiones/${id}`, "DELETE")) {
      if (editingId === id) {
        setEditingId(null);
        setForm(blank);
      }
      router.refresh();
    }
  }

  function edit(item: Item) {
    setEditingId(item.id);
    setForm({ subject: item.subject, preheader: item.preheader, title: item.title, body: item.body, imageUrl: item.imageUrl, ctaLabel: item.ctaLabel, ctaUrl: item.ctaUrl });
    setOpen(true);
    setMessage(null);
  }

  return (
    <div>
      {!open && (
        <button type="button" className={primary} onClick={() => { setEditingId(null); setForm(blank); setOpen(true); setMessage(null); }}>
          Escribir un correo nuevo
        </button>
      )}

      {open && (
        <div className="space-y-4 rounded-md border border-brand-line bg-white p-4">
          <h2 className="text-sm font-semibold text-brand-ink">{editingId ? "Editar borrador" : "Correo nuevo"}</h2>
          <label className="block text-sm text-brand-ink">
            Asunto (lo primero que ven en su bandeja)
            <input className={`${input} mt-1`} value={form.subject} onChange={set("subject")} maxLength={120} />
          </label>
          <label className="block text-sm text-brand-ink">
            Avance (la frase gris que aparece junto al asunto, opcional)
            <input className={`${input} mt-1`} value={form.preheader} onChange={set("preheader")} maxLength={140} />
          </label>
          <label className="block text-sm text-brand-ink">
            Título dentro del correo
            <input className={`${input} mt-1`} value={form.title} onChange={set("title")} maxLength={120} />
          </label>
          <label className="block text-sm text-brand-ink">
            Mensaje (deja una línea en blanco para separar párrafos)
            <textarea className={`${input} mt-1 min-h-40`} value={form.body} onChange={set("body")} maxLength={4000} />
          </label>
          <label className="block text-sm text-brand-ink">
            Foto grande arriba (opcional: dirección que empieza por https://)
            <input className={`${input} mt-1`} value={form.imageUrl} onChange={set("imageUrl")} placeholder="https://" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-brand-ink">
              Texto del botón
              <input className={`${input} mt-1`} value={form.ctaLabel} onChange={set("ctaLabel")} maxLength={40} />
            </label>
            <label className="block text-sm text-brand-ink">
              A dónde lleva el botón
              <input className={`${input} mt-1`} value={form.ctaUrl} onChange={set("ctaUrl")} placeholder="https://" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" className={secondary} disabled={busy} onClick={onSave}>Guardar borrador</button>
            <button type="button" className={secondary} disabled={busy} onClick={onTest}>Enviarme una prueba</button>
            <button type="button" className={primary} disabled={busy || subscribers === 0} onClick={onSend}>
              Enviar a {subscribers} suscritos
            </button>
            {items.length > 0 && <button type="button" className="px-2 text-sm text-brand-ink-soft hover:underline" onClick={() => setOpen(false)}>Cerrar</button>}
          </div>
          <p className="text-xs text-brand-ink-soft">Mándate siempre una prueba antes de enviar: así ves cómo queda en tu celular.</p>
        </div>
      )}

      <p className={`mt-3 min-h-5 text-sm ${message?.ok ? "text-green-700" : "text-red-700"}`} aria-live="polite">{message?.text}</p>

      {items.length > 0 && (
        <>
          <h2 className="mb-2 mt-6 text-sm font-semibold text-brand-ink">Tus correos</h2>
          <ul className="space-y-2">
            {items.map((i) => (
              <li key={i.id} className="rounded-md border border-brand-line bg-white px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-brand-ink">{i.subject}</p>
                    <p className="text-xs text-brand-ink-soft">
                      {STATUS[i.status] ?? i.status} · {new Date(i.createdAt).toLocaleDateString("es-CO")}
                      {i.status !== "DRAFT" && ` · ${i.sent} enviados de ${i.total}${i.failed ? ` · ${i.failed} fallidos` : ""}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {i.status === "DRAFT" && (
                      <>
                        <button type="button" className={secondary} disabled={busy} onClick={() => edit(i)}>Editar</button>
                        <button type="button" className={secondary} disabled={busy} onClick={() => onDelete(i.id)}>Borrar</button>
                      </>
                    )}
                    {i.status === "SENDING" && <button type="button" className={primary} disabled={busy} onClick={() => onContinue(i.id)}>Continuar envío</button>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

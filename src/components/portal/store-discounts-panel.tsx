"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/// Descuentos de la tienda (pedido del 2026-11-28): crear, editar, pausar y
/// borrar códigos de % , monto fijo o envío gratis, con límite de usos y
/// fechas. Ver discount-service.ts.

export type DiscountRow = {
  id: string;
  code: string;
  kind: "PERCENT" | "AMOUNT" | "FREE_SHIPPING";
  percent: number | null;
  /// En pesos.
  amount: number | null;
  maxUses: number | null;
  firstPurchaseOnly: boolean;
  uses: number;
  /// "2026-12-31" (día de Colombia) o null.
  startsOn: string | null;
  endsOn: string | null;
  active: boolean;
  status: "ACTIVE" | "SCHEDULED" | "EXPIRED" | "EXHAUSTED" | "PAUSED";
};

const KINDS: { value: DiscountRow["kind"]; label: string }[] = [
  { value: "PERCENT", label: "Porcentaje" },
  { value: "AMOUNT", label: "Monto fijo" },
  { value: "FREE_SHIPPING", label: "Envío gratis" },
];

const STATUS: Record<DiscountRow["status"], { label: string; className: string }> = {
  ACTIVE: { label: "Activo", className: "bg-emerald-100 text-emerald-800" },
  SCHEDULED: { label: "Programado", className: "bg-sky-100 text-sky-800" },
  EXPIRED: { label: "Vencido", className: "bg-brand-bg text-brand-ink-soft ring-1 ring-brand-line" },
  EXHAUSTED: { label: "Agotado", className: "bg-brand-bg text-brand-ink-soft ring-1 ring-brand-line" },
  PAUSED: { label: "Pausado", className: "bg-amber-100 text-amber-900" },
};

function formatCOP(pesos: number) {
  return new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(pesos);
}

function formatDay(day: string) {
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`),
  );
}

export function discountValueLabel(d: Pick<DiscountRow, "kind" | "percent" | "amount">) {
  if (d.kind === "PERCENT") return `${d.percent}% de descuento`;
  if (d.kind === "AMOUNT") return `${formatCOP(d.amount ?? 0)} de descuento`;
  return "Envío gratis";
}

function validityLabel(d: Pick<DiscountRow, "startsOn" | "endsOn">) {
  if (d.startsOn && d.endsOn) return `${formatDay(d.startsOn)} – ${formatDay(d.endsOn)}`;
  if (d.startsOn) return `Desde el ${formatDay(d.startsOn)}`;
  if (d.endsOn) return `Hasta el ${formatDay(d.endsOn)}`;
  return "Sin vencimiento";
}

/// Un código fácil de dictar: sin 0/O ni 1/I.
function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

type Draft = {
  code: string;
  kind: DiscountRow["kind"];
  percent: string;
  amount: string;
  maxUses: string;
  firstPurchaseOnly: boolean;
  startsOn: string;
  endsOn: string;
  active: boolean;
};

const emptyDraft = (): Draft => ({
  code: "",
  kind: "PERCENT",
  percent: "",
  amount: "",
  maxUses: "",
  firstPurchaseOnly: false,
  startsOn: "",
  endsOn: "",
  active: true,
});

const draftOf = (d: DiscountRow): Draft => ({
  code: d.code,
  kind: d.kind,
  percent: d.percent != null ? String(d.percent) : "",
  amount: d.amount != null ? String(d.amount) : "",
  maxUses: d.maxUses != null ? String(d.maxUses) : "",
  firstPurchaseOnly: d.firstPurchaseOnly,
  startsOn: d.startsOn ?? "",
  endsOn: d.endsOn ?? "",
  active: d.active,
});

const inputClass =
  "block w-full rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-sm text-brand-ink focus:border-brand-ink focus:outline-none focus:ring-1 focus:ring-brand-ink";

export function StoreDiscountsPanel({ discounts }: { discounts: DiscountRow[] }) {
  const router = useRouter();
  /// null = cerrado; "new" = creando; un id = editando ese.
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));

  function open(row?: DiscountRow) {
    setEditing(row ? row.id : "new");
    setDraft(row ? draftOf(row) : { ...emptyDraft(), code: randomCode() });
    setError(null);
    setNotice(null);
  }

  async function request(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok) throw new Error(data?.error ?? "No se pudo guardar. Revisa tu conexión a internet.");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = {
      code: draft.code,
      kind: draft.kind,
      percent: draft.kind === "PERCENT" ? Number(draft.percent) : null,
      amount: draft.kind === "AMOUNT" ? Number(draft.amount.replace(/\D/g, "")) : null,
      maxUses: draft.maxUses.trim() ? Number(draft.maxUses) : null,
      startsOn: draft.startsOn || null,
      endsOn: draft.endsOn || null,
      active: draft.active,
      firstPurchaseOnly: draft.firstPurchaseOnly,
    };
    try {
      if (editing === "new") await request("/api/marca/tienda/descuentos", "POST", body);
      else await request(`/api/marca/tienda/descuentos/${editing}`, "PATCH", body);
      setNotice(editing === "new" ? `Descuento ${draft.code.toUpperCase()} creado.` : "Cambios guardados.");
      setEditing(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function act(row: DiscountRow, action: "pause" | "activate" | "delete") {
    if (action === "delete" && !window.confirm(`¿Borrar el descuento ${row.code}?`)) return;
    setError(null);
    setNotice(null);
    try {
      if (action === "delete") await request(`/api/marca/tienda/descuentos/${row.id}`, "DELETE");
      else await request(`/api/marca/tienda/descuentos/${row.id}`, "PATCH", { active: action === "activate" });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const form = (
    <form onSubmit={save} className="rounded-2xl border border-brand-line bg-brand-surface p-5 space-y-5 mb-6">
      <p className="text-sm font-medium text-brand-ink">{editing === "new" ? "Nuevo descuento" : "Editar descuento"}</p>

      <div>
        <label className="block text-xs text-brand-ink mb-1" htmlFor="discount-code">
          Código
        </label>
        <div className="flex gap-2 max-w-md">
          <input
            id="discount-code"
            value={draft.code}
            onChange={(e) => set("code", e.target.value.toUpperCase().replace(/\s+/g, ""))}
            maxLength={30}
            required
            spellCheck={false}
            autoCapitalize="characters"
            className={`${inputClass} font-mono uppercase`}
          />
          <button
            type="button"
            onClick={() => set("code", randomCode())}
            className="shrink-0 rounded-lg border border-brand-line px-3 text-xs font-medium text-brand-ink hover:bg-brand-bg"
          >
            Generar
          </button>
        </div>
        <p className="text-xs text-brand-ink-soft mt-1">Lo escribe la compradora al pagar. Letras y números, sin espacios.</p>
      </div>

      <fieldset>
        <legend className="block text-xs text-brand-ink mb-1">Tipo de descuento</legend>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <label
              key={k.value}
              className={`cursor-pointer rounded-lg border px-3 py-2 text-sm ${
                draft.kind === k.value ? "border-brand-ink bg-brand-bg font-medium text-brand-ink" : "border-brand-line text-brand-ink-soft"
              }`}
            >
              <input
                type="radio"
                name="discount-kind"
                value={k.value}
                checked={draft.kind === k.value}
                onChange={() => set("kind", k.value)}
                className="sr-only"
              />
              {k.label}
            </label>
          ))}
        </div>
      </fieldset>

      {draft.kind === "PERCENT" && (
        <div className="max-w-[12rem]">
          <label className="block text-xs text-brand-ink mb-1" htmlFor="discount-percent">
            Porcentaje
          </label>
          <div className="relative">
            <input
              id="discount-percent"
              inputMode="decimal"
              value={draft.percent}
              onChange={(e) => set("percent", e.target.value.replace(/[^\d.]/g, ""))}
              required
              className={`${inputClass} pr-8`}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-brand-ink-soft">%</span>
          </div>
          <p className="text-xs text-brand-ink-soft mt-1">Sobre los productos, sin el envío.</p>
        </div>
      )}
      {draft.kind === "AMOUNT" && (
        <div className="max-w-[14rem]">
          <label className="block text-xs text-brand-ink mb-1" htmlFor="discount-amount">
            Monto
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-brand-ink-soft">$</span>
            <input
              id="discount-amount"
              inputMode="numeric"
              value={draft.amount ? Number(draft.amount.replace(/\D/g, "")).toLocaleString("es-CO") : ""}
              onChange={(e) => set("amount", e.target.value.replace(/\D/g, ""))}
              required
              className={`${inputClass} pl-7`}
            />
          </div>
          <p className="text-xs text-brand-ink-soft mt-1">Se descuenta de los productos; nunca deja el pedido en negativo.</p>
        </div>
      )}
      {draft.kind === "FREE_SHIPPING" && (
        <p className="text-xs text-brand-ink-soft">El envío sale gratis a los departamentos a los que haces envíos.</p>
      )}

      <div className="grid gap-4 sm:grid-cols-3 max-w-2xl">
        <div>
          <label className="block text-xs text-brand-ink mb-1" htmlFor="discount-uses">
            Límite de usos
          </label>
          <input
            id="discount-uses"
            inputMode="numeric"
            value={draft.maxUses}
            onChange={(e) => set("maxUses", e.target.value.replace(/\D/g, ""))}
            placeholder="Sin límite"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-xs text-brand-ink mb-1" htmlFor="discount-starts">
            Desde
          </label>
          <input
            id="discount-starts"
            type="date"
            value={draft.startsOn}
            onChange={(e) => set("startsOn", e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-xs text-brand-ink mb-1" htmlFor="discount-ends">
            Hasta
          </label>
          <input
            id="discount-ends"
            type="date"
            value={draft.endsOn}
            onChange={(e) => set("endsOn", e.target.value)}
            className={inputClass}
          />
        </div>
      </div>
      <p className="text-xs text-brand-ink-soft -mt-3">
        Sin fechas, sirve desde ya y no vence. «Hasta» incluye todo ese día (hora de Colombia).
      </p>
      <label className="flex items-start gap-2 text-sm text-brand-ink max-w-2xl">
        <input type="checkbox" checked={draft.firstPurchaseOnly} onChange={(e) => set("firstPurchaseOnly", e.target.checked)} className="mt-1" />
        <span>
          Solo para la primera compra
          <span className="block text-xs text-brand-ink-soft">
            Sirve únicamente si ese correo nunca ha comprado en tu tienda (ni tiene compras importadas).
          </span>
        </span>
      </label>

      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-brand-accent px-5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Guardando..." : editing === "new" ? "Crear descuento" : "Guardar cambios"}
        </button>
        <button
          type="button"
          onClick={() => setEditing(null)}
          className="rounded-full border border-brand-line px-5 py-2 text-sm text-brand-ink hover:bg-brand-bg"
        >
          Cancelar
        </button>
      </div>
    </form>
  );

  return (
    <div>
      {editing ? (
        form
      ) : (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => open()}
            className="rounded-full bg-brand-accent px-5 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Crear descuento
          </button>
          {notice && <p className="text-sm text-emerald-700">{notice}</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      )}

      {discounts.length === 0 ? (
        !editing && (
          <p className="text-sm text-brand-ink-soft">
            Todavía no tienes descuentos. Crea uno para una temporada, un lanzamiento o tus clientas de siempre.
          </p>
        )
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-brand-line bg-brand-surface">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="text-left text-xs font-medium text-brand-ink-soft bg-brand-bg/50 border-b border-brand-line">
                <th className="px-4 py-2.5">Código</th>
                <th className="px-3 py-2.5">Descuento</th>
                <th className="px-3 py-2.5">Usos</th>
                <th className="px-3 py-2.5">Vigencia</th>
                <th className="px-3 py-2.5">Estado</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {discounts.map((d) => (
                <tr key={d.id} className="border-b border-brand-line last:border-0">
                  <td className="px-4 py-3 font-mono font-medium text-brand-ink">
                    {d.code}
                    {d.firstPurchaseOnly && <span className="ml-2 rounded-md bg-brand-accent-soft px-1.5 py-0.5 font-sans text-[10px] font-medium text-brand-accent">1.ª compra</span>}
                  </td>
                  <td className="px-3 py-3 text-brand-ink">{discountValueLabel(d)}</td>
                  <td className="px-3 py-3 text-brand-ink tabular-nums">
                    {d.maxUses != null ? `${d.uses} de ${d.maxUses}` : d.uses}
                  </td>
                  <td className="px-3 py-3 text-brand-ink-soft whitespace-nowrap">{validityLabel(d)}</td>
                  <td className="px-3 py-3">
                    <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${STATUS[d.status].className}`}>
                      {STATUS[d.status].label}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <span className="flex justify-end gap-3 text-xs font-medium whitespace-nowrap">
                      <button type="button" onClick={() => open(d)} className="text-brand-ink hover:underline">
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => void act(d, d.active ? "pause" : "activate")}
                        className="text-brand-ink hover:underline"
                      >
                        {d.active ? "Pausar" : "Activar"}
                      </button>
                      {d.uses === 0 && (
                        <button type="button" onClick={() => void act(d, "delete")} className="text-red-600 hover:underline">
                          Borrar
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CARRIERS } from "@/lib/carriers";
import {
  EnviaGuideCell,
  downloadGuides,
  useEnviaGuides,
  type EnviaListInfo,
  type OrderListEnvia,
} from "@/components/portal/store-orders-envia";

export type StoreOrderRow = {
  id: string;
  kind: "PURCHASE" | "SAMPLE";
  status: "PENDING" | "PAID" | "FAILED" | "EXPIRED" | "REFUNDED";
  fulfillmentStatus: "UNFULFILLED" | "PREPARED" | "SHIPPED" | "DELIVERED";
  /// Para saber si al marcarlo "Enviado" hay que pedir la guía primero.
  trackingNumber: string | null;
  reference: string;
  buyerName: string;
  buyerEmail: string;
  shippingAddress: string | null;
  servicePreferredAt: string | null;
  shippingMethod: string | null;
  /// Adónde va el pedido, para la columna «Ciudad»: la ciudad bien escrita
  /// y el departamento (null si no lleva envío). Lo arma la página.
  destination: { city: string | null; region: string | null } | null;
  discountCode: string | null;
  totalCents: number;
  createdAt: string;
  /// "Hoy a las 3:54 p. m." — lo arma el servidor (ver relativeOrderDate)
  /// para que no difiera del navegador al hidratar.
  createdLabel: string;
  /// Unidades (suma de cantidades), como "6 artículos" en Shopify.
  unitCount: number;
  /// null = venta directa, sin código de creador. Viene de Transaction
  /// (ya calculado por el Motor de Comisiones) — ver listBrandOrders.
  creator: { name: string } | null;
  archived: boolean;
  /// Se puede eliminar: nunca fue una venta real (ver canDeleteStoreOrder).
  deletable: boolean;
  /// La guía de Envia del pedido, si ya la tiene.
  envia: OrderListEnvia;
};

function formatCOP(cents: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

type Pill = { label: string; className: string; dot?: boolean };

function paymentPill(o: StoreOrderRow): Pill {
  switch (o.status) {
    case "PAID":
      return { label: "Pagado", className: "bg-brand-bg text-brand-ink", dot: true };
    case "REFUNDED":
      return { label: "Reembolsado", className: "bg-purple-100 text-purple-800", dot: true };
    case "PENDING":
      return { label: "Pago pendiente", className: "bg-amber-100 text-amber-800", dot: true };
    case "FAILED":
      return { label: "Rechazado", className: "bg-red-100 text-red-700", dot: true };
    default:
      return { label: "Vencido", className: "bg-brand-bg text-brand-ink-soft", dot: true };
  }
}

function isService(o: StoreOrderRow) {
  return o.servicePreferredAt != null;
}
function isDigital(o: StoreOrderRow) {
  return !isService(o) && o.shippingAddress == null;
}

function preparationPill(o: StoreOrderRow): Pill | null {
  if (o.status !== "PAID" && o.status !== "REFUNDED") return null;
  if (isService(o)) return { label: "Reserva", className: "bg-brand-bg text-brand-ink-soft" };
  if (isDigital(o)) return { label: "Digital", className: "bg-brand-bg text-brand-ink-soft" };
  return o.fulfillmentStatus === "UNFULFILLED"
    ? { label: "No preparado", className: "bg-amber-100 text-amber-900 ring-1 ring-amber-300" }
    : { label: "Preparado", className: "bg-brand-bg text-brand-ink", dot: true };
}

function deliveryPill(o: StoreOrderRow): Pill | null {
  if (o.status !== "PAID" || isService(o) || isDigital(o)) return null;
  if (o.fulfillmentStatus === "DELIVERED") return { label: "Entregado", className: "bg-emerald-100 text-emerald-800", dot: true };
  if (o.fulfillmentStatus === "SHIPPED") return { label: "En camino", className: "bg-sky-100 text-sky-800", dot: true };
  return null;
}

type Fulfillment = StoreOrderRow["fulfillmentStatus"];

const FULFILLMENT_CHOICES: { value: Fulfillment; label: string; className: string }[] = [
  { value: "UNFULFILLED", label: "No preparado", className: "bg-amber-100 text-amber-900 ring-1 ring-amber-300" },
  { value: "PREPARED", label: "Preparado", className: "bg-brand-bg text-brand-ink ring-1 ring-brand-line" },
  { value: "SHIPPED", label: "Enviado", className: "bg-sky-100 text-sky-800 ring-1 ring-sky-200" },
  // En verde, como en el pedido (pedido del 2026-12-02).
  { value: "DELIVERED", label: "Entregado", className: "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200" },
];

/// El estado de preparación se cambia ahí mismo, sin abrir el pedido
/// (pedido del 2026-10-19). Al pasar a Enviado o Entregado algo que no
/// ha salido y no tiene guía, primero pide transportadora y número: el
/// correo de "tu pedido salió" se manda una sola vez.
function PreparationSelect({ order, onChanged }: { order: StoreOrderRow; onChanged: () => void }) {
  const [status, setStatus] = useState<Fulfillment>(order.fulfillmentStatus);
  const [shipping, setShipping] = useState<Fulfillment | null>(null);
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choice = FULFILLMENT_CHOICES.find((c) => c.value === status) ?? FULFILLMENT_CHOICES[0];

  async function save(next: Fulfillment, guide?: { carrier: string; trackingNumber: string }) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/marca/tienda/pedidos/preparacion", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, fulfillmentStatus: next, ...(guide ?? {}) }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error ?? "No se pudo cambiar.");
        return;
      }
      setStatus(next);
      onChanged();
    } catch {
      setError("No se pudo cambiar — revisa tu conexión.");
    } finally {
      setSaving(false);
    }
  }

  function pick(next: Fulfillment) {
    if (next === status) return;
    const notShippedYet = status === "UNFULFILLED" || status === "PREPARED";
    if ((next === "SHIPPED" || next === "DELIVERED") && notShippedYet && !order.trackingNumber) {
      setShipping(next);
      return;
    }
    void save(next);
  }

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <select
        value={status}
        disabled={saving}
        onChange={(e) => pick(e.target.value as Fulfillment)}
        aria-label={`Estado de preparación del pedido ${order.reference.slice(-8).toUpperCase()}`}
        className={`cursor-pointer rounded-md border-0 py-0.5 pl-2 pr-6 text-xs font-medium disabled:opacity-50 ${choice.className}`}
      >
        {FULFILLMENT_CHOICES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-[11px] text-red-600">{error}</p>}
      {shipping && (
        <div role="dialog" aria-label="Datos del envío" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setShipping(null)}>
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-brand-surface p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div>
              <p className="font-display text-base font-semibold text-brand-ink">
                Pedido #{order.reference.slice(-8).toUpperCase()} {shipping === "SHIPPED" ? "enviado" : "entregado"}
              </p>
              <p className="text-xs text-brand-ink-soft">Con la guía, al cliente le llega el link para rastrear su pedido. Si no la tienes, déjala vacía.</p>
            </div>
            <div>
              <label className="mb-1 block text-xs text-brand-ink" htmlFor={`carrier-${order.id}`}>Transportadora</label>
              <input id={`carrier-${order.id}`} list="transportadoras" value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="Ej. Servientrega" className="input text-sm" />
              <datalist id="transportadoras">
                {CARRIERS.map((c) => (
                  <option key={c.name} value={c.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs text-brand-ink" htmlFor={`guia-${order.id}`}>Número de guía</label>
              <input id={`guia-${order.id}`} value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} className="input text-sm" />
            </div>
            <div className="flex items-center justify-end gap-3 pt-1">
              <button type="button" onClick={() => setShipping(null)} className="text-sm text-brand-ink-soft hover:text-brand-ink">
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = shipping;
                  setShipping(null);
                  void save(next, { carrier, trackingNumber });
                }}
                className="rounded-full bg-brand-accent px-5 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                {shipping === "SHIPPED" ? "Marcar enviado" : "Marcar entregado"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PillView({ pill }: { pill: Pill | null }) {
  if (!pill) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${pill.className}`}>
      {pill.dot && <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />}
      {pill.label}
    </span>
  );
}

const isIncomplete = (o: StoreOrderRow) => o.status === "PENDING" || o.status === "FAILED" || o.status === "EXPIRED";
/// Pagado, con envío y todavía sin salir: se le puede crear la guía.
const isToShip = (o: StoreOrderRow) =>
  o.status === "PAID" && o.shippingAddress != null && (o.fulfillmentStatus === "UNFULFILLED" || o.fulfillmentStatus === "PREPARED");
/// La vista «No preparados»: lo que falta preparar. Un pedido con guía ya
/// está preparado aunque la transportadora no lo haya recogido (pedido
/// del 2026-11-27).
const isUnprepared = (o: StoreOrderRow) => isToShip(o) && o.fulfillmentStatus === "UNFULFILLED";

type View = "all" | "toShip" | "incomplete" | "archived";

/// Cuántos pedidos sin preparar se cotizan solos al abrir la lista (los
/// más nuevos); los demás, al seleccionarlos.
const AUTO_QUOTE_LIMIT = 60;

function inView(o: StoreOrderRow, view: View) {
  if (view === "archived") return o.archived;
  if (o.archived) return false;
  return view === "all" ? !isIncomplete(o) : view === "toShip" ? isUnprepared(o) : isIncomplete(o);
}
/// Pedidos al estilo de la lista de Shopify: vistas (Todos / No preparados / Pagos incompletos), buscador y una
/// tabla con número, fecha, cliente, creador, total, estado del pago, de
/// preparación y de entrega, artículos y forma de entrega. Cada fila abre
/// el detalle. Los intentos sin pagar quedan aparte, en "Pagos
/// incompletos". Se pueden seleccionar varios para archivar o eliminar
/// (eliminar solo lo que nunca fue una venta real). Ver conversaciones
/// del 2026-10-01 y 2026-10-02.
export function StoreOrdersPanel({
  initialOrders,
  envia = null,
}: {
  initialOrders: StoreOrderRow[];
  /// Con Envia conectado: columna «Guía» y crear las guías desde aquí.
  envia?: EnviaListInfo | null;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const guides = useEnviaGuides();
  const { quoteMany } = guides;
  /// Los que ya se mandaron a cotizar solos (no se repiten).
  const autoQuoted = useRef<Set<string>>(new Set());
  // Con Envia, los pedidos «No preparado» con envío y sin guía se cotizan
  // solos al abrir la lista, en cualquier pestaña: el flete ya está cuando
  // se seleccionan (pedido del 2026-11-27).
  useEffect(() => {
    if (!envia) return;
    const ids = initialOrders
      .filter((o) => !o.archived && isUnprepared(o) && !o.envia && !autoQuoted.current.has(o.id))
      .slice(0, AUTO_QUOTE_LIMIT)
      .map((o) => o.id);
    if (ids.length === 0) return;
    for (const id of ids) autoQuoted.current.add(id);
    void quoteMany(ids);
  }, [envia, initialOrders, quoteMany]);
  /// Lo que está haciendo con las guías o la hoja de empaque ("Creando 3 de 12…").
  const [working, setWorking] = useState<string | null>(null);
  const counts = {
    all: initialOrders.filter((o) => inView(o, "all")).length,
    toShip: initialOrders.filter((o) => inView(o, "toShip")).length,
    incomplete: initialOrders.filter((o) => inView(o, "incomplete")).length,
    archived: initialOrders.filter((o) => o.archived).length,
  };

  const q = query.trim().toLowerCase().replace(/^#/, "");
  const shown = initialOrders.filter((o) => {
    if (!inView(o, view)) return false;
    if (!q) return true;
    return [o.reference.slice(-8), o.buyerName, o.buyerEmail, o.discountCode ?? "", o.creator?.name ?? ""].some((v) =>
      v.toLowerCase().includes(q),
    );
  });

  const views: { key: View; label: string }[] = [
    { key: "all", label: "Todos" },
    { key: "toShip", label: "No preparados" },
    { key: "incomplete", label: "Pagos incompletos" },
    { key: "archived", label: "Archivados" },
  ];

  const selectedRows = shown.filter((o) => selected.has(o.id));
  const deletableCount = selectedRows.filter((o) => o.deletable).length;
  const allShownSelected = shown.length > 0 && shown.every((o) => selected.has(o.id));

  // Guías de Envia: solo para lo que está por enviar y aún no tiene guía.
  const guideState = (o: StoreOrderRow) => guides.states[o.id];
  const canGuide = (o: StoreOrderRow) => envia != null && isToShip(o) && !o.envia && guideState(o)?.kind !== "created";
  const guidePdf = (o: StoreOrderRow) => {
    const state = guideState(o);
    return Boolean(o.envia?.labelUrl || (state?.kind === "created" && state.labelUrl));
  };
  const toQuote = selectedRows.filter(
    (o) => canGuide(o) && !["quoting", "quoted", "queued", "creating"].includes(guideState(o)?.kind ?? ""),
  );
  const quoted = selectedRows.flatMap((o) => {
    const state = guideState(o);
    return canGuide(o) && state?.kind === "quoted" ? [{ id: o.id, quote: state.quote, weightGrams: state.weightGrams }] : [];
  });
  const quotedTotal = quoted.reduce((sum, q) => sum + q.quote.priceCents, 0);
  // Mientras falte alguno por cotizar no se ofrece crear: si no, quedaría
  // por fuera del lote sin que se note.
  const stillQuoting = selectedRows.filter((o) => canGuide(o) && guideState(o)?.kind === "quoting").length;
  const withPdf = selectedRows.filter(guidePdf).map((o) => o.id);
  const plural = (n: number) => (n === 1 ? "guía" : "guías");
  const charge = envia?.sandbox
    ? "Son guías de prueba: no se cobran ni le llega correo a la compradora."
    : "Se cobran de tu saldo en Envia. A cada compradora le llega el correo con el seguimiento cuando la transportadora recoja su paquete.";

  async function quoteSelected() {
    setMessage(null);
    setWorking("Cotizando…");
    await guides.quoteMany(toQuote.map((o) => o.id));
    setWorking(null);
  }

  /// Crea las guías y, apenas termina, baja un solo PDF con la hoja de
  /// empaque y las guías de lo que se creó, para imprimir de una vez.
  async function createSelected() {
    if (!window.confirm(`¿Crear ${quoted.length} ${plural(quoted.length)} por ${formatCOP(quotedTotal)} en total? ${charge}`)) return;
    setMessage(null);
    const total = quoted.length;
    const progress = (done: number) =>
      `Creando ${done} de ${total} ${plural(total)}… Al terminar se baja un solo PDF con todo. No cierres esta página.`;
    setWorking(progress(0));
    // Salir de la página corta el lote: el navegador pregunta antes.
    const keep = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", keep);
    const created = await guides.createMany(quoted, (done) => setWorking(progress(done))).finally(() =>
      window.removeEventListener("beforeunload", keep),
    );
    router.refresh();
    const failed = quoted.length - created.length;
    const failures = failed > 0 ? ` No se crearon ${failed}: en la columna Guía dice por qué.` : "";
    if (created.length === 0) {
      setWorking(null);
      setMessage({ ok: false, text: `No se creó ninguna guía.${failures}` });
      return;
    }
    setWorking("Bajando la hoja de empaque y las guías…");
    const download = await downloadGuides(created, { packing: true });
    setWorking(null);
    setMessage({
      ok: download.ok && failed === 0,
      text: `${created.length} ${created.length === 1 ? "guía creada" : "guías creadas"}. ${download.text}${failures}`,
    });
  }

  async function createOne(o: StoreOrderRow, quote: { carrierName: string; priceCents: number }, weightGrams: number) {
    const ref = o.reference.slice(-8).toUpperCase();
    if (!window.confirm(`¿Crear la guía del pedido #${ref} con ${quote.carrierName} por ${formatCOP(quote.priceCents)}? ${charge}`)) return;
    const state = guideState(o);
    if (state?.kind !== "quoted") return;
    if (!(await guides.create(o.id, state.quote, weightGrams))) return;
    router.refresh();
    // Sin bajar un PDF por cada una (pedido del 2026-11-27): se imprimen
    // juntas, seleccionándolas.
    setMessage({
      ok: true,
      text: `Guía del pedido #${ref} creada. Para imprimir, selecciona los pedidos y dale «Hoja de empaque + guías (PDF)»: sale un solo PDF.`,
    });
  }

  // Hoja de empaque: los pedidos con envío, en el orden de la lista (el
  // mismo del PDF de las guías). Ver packing-slip-service.ts.
  const packable = selectedRows.filter((o) => o.status === "PAID" && o.shippingAddress != null).map((o) => o.id);

  async function downloadPacking() {
    setMessage(null);
    setWorking("Preparando la hoja de empaque…");
    const res = await fetch("/api/marca/tienda/pedidos/empaque", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderIds: packable.slice(0, 100) }),
    }).catch(() => null);
    if (!res?.ok) {
      const data = await res?.json().catch(() => null);
      setMessage({ ok: false, text: data?.error ?? "No se pudo armar la hoja de empaque. Revisa tu conexión a internet." });
    } else {
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "hoja-de-empaque.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      if (packable.length > 100) {
        setMessage({ ok: false, text: "La hoja trae los primeros 100 pedidos: selecciona el resto y bájala otra vez." });
      }
    }
    setWorking(null);
  }

  async function downloadSelected() {
    setMessage(null);
    setWorking("Preparando el PDF…");
    setMessage(await downloadGuides(withPdf, { packing: true }));
    setWorking(null);
  }

  /// Al seleccionar pedidos por enviar, se cotizan solos (sin el botón
  /// Cotizar): menos pasos (pedido del 2026-11-27).
  function quoteNew(rows: StoreOrderRow[]) {
    if (!envia) return;
    void guides.quoteMany(rows.filter((o) => canGuide(o) && !guideState(o)).map((o) => o.id));
  }

  function toggle(id: string) {
    if (!selected.has(id)) quoteNew(shown.filter((o) => o.id === id));
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function runAction(action: "archive" | "unarchive" | "delete") {
    const ids = action === "delete" ? selectedRows.filter((o) => o.deletable).map((o) => o.id) : selectedRows.map((o) => o.id);
    if (ids.length === 0) return;
    if (
      action === "delete" &&
      !window.confirm(
        `¿Eliminar ${ids.length} ${ids.length === 1 ? "pedido" : "pedidos"}? No se puede deshacer.` +
          (ids.length < selectedRows.length
            ? ` Los otros ${selectedRows.length - ids.length} son ventas reales y no se eliminan: archívalos.`
            : ""),
      )
    )
      return;
    setBusy(true);
    setMessage(null);
    const res = await fetch("/api/marca/tienda/pedidos/lote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, orderIds: ids }),
    });
    const body = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setMessage({ ok: false, text: body?.error ?? "No se pudo hacer el cambio." });
      return;
    }
    const n = action === "delete" ? body.deleted : body.changed;
    const verb = action === "delete" ? "eliminado" : action === "archive" ? "archivado" : "desarchivado";
    setMessage({ ok: true, text: `${n} ${n === 1 ? `pedido ${verb}` : `pedidos ${verb}s`}.` });
    setSelected(new Set());
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-brand-line bg-brand-surface overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-brand-line">
          <div className="flex gap-1">
            {views.map((v) => (
              <button
                key={v.key}
                type="button"
                onClick={() => {
                  setView(v.key);
                  setSelected(new Set());
                }}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  view === v.key ? "bg-brand-bg text-brand-ink" : "text-brand-ink-soft hover:bg-brand-bg hover:text-brand-ink"
                }`}
              >
                {v.label}
                <span className="ml-1.5 tabular-nums opacity-60">{counts[v.key]}</span>
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[12rem]">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-brand-ink-soft"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por número, cliente, correo o código"
              aria-label="Buscar pedidos"
              className="w-full rounded-md border border-brand-line bg-brand-surface pl-8 pr-3 py-1.5 text-sm text-brand-ink placeholder:text-brand-ink-soft focus:outline-none focus:ring-1 focus:ring-brand-ink"
            />
          </div>
        </div>

        {selectedRows.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 px-4 py-2 border-b border-brand-line bg-brand-bg/60 text-sm">
            <span className="text-brand-ink font-medium">
              {selectedRows.length} {selectedRows.length === 1 ? "seleccionado" : "seleccionados"}
            </span>
            {view === "archived" ? (
              <button type="button" disabled={busy} onClick={() => runAction("unarchive")} className="rounded-md border border-brand-line bg-brand-surface px-3 py-1 text-xs font-medium text-brand-ink hover:bg-brand-bg disabled:opacity-50">
                Desarchivar
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => runAction("archive")} className="rounded-md border border-brand-line bg-brand-surface px-3 py-1 text-xs font-medium text-brand-ink hover:bg-brand-bg disabled:opacity-50">
                Archivar
              </button>
            )}
            <button
              type="button"
              disabled={busy || deletableCount === 0}
              onClick={() => runAction("delete")}
              title={deletableCount === 0 ? "Solo se eliminan pagos incompletos y compras de prueba. Las ventas reales se archivan." : undefined}
              className="rounded-md border border-red-200 bg-brand-surface px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
            >
              Eliminar{deletableCount > 0 && deletableCount < selectedRows.length ? ` (${deletableCount})` : ""}
            </button>
            {deletableCount < selectedRows.length && (
              <span className="text-xs text-brand-ink-soft">Las ventas reales no se eliminan: se archivan.</span>
            )}
            {packable.length > 0 && (
              <button
                type="button"
                disabled={busy || working != null}
                onClick={downloadPacking}
                className="rounded-md border border-brand-line bg-brand-surface px-3 py-1 text-xs font-medium text-brand-ink hover:bg-brand-bg disabled:opacity-50"
              >
                Hoja de empaque (PDF)
              </button>
            )}
            {envia && (working || toQuote.length > 0 || stillQuoting > 0 || quoted.length > 0 || withPdf.length > 0) && (
              <span className="flex flex-wrap items-center gap-2 border-l border-brand-line pl-3">
                {/* Mientras trabaja (creando un lote, bajando el PDF), solo el
                    avance: nada se puede pedir dos veces. */}
                {working ? (
                  <span className="text-xs font-medium text-brand-ink">{working}</span>
                ) : (
                  <>
                    {toQuote.length > 0 && (
                      <button
                        type="button"
                        disabled={busy || working != null}
                        onClick={quoteSelected}
                        className="rounded-md border border-brand-line bg-brand-surface px-3 py-1 text-xs font-medium text-brand-ink hover:bg-brand-bg disabled:opacity-50"
                      >
                        Cotizar {toQuote.length} {plural(toQuote.length)} otra vez
                      </button>
                    )}
                    {stillQuoting > 0 && (
                      <span className="text-xs text-brand-ink-soft">
                        Cotizando {stillQuoting} {stillQuoting === 1 ? "pedido" : "pedidos"}…
                      </span>
                    )}
                    {quoted.length > 0 && stillQuoting === 0 && (
                      <button
                        type="button"
                        disabled={busy || working != null}
                        onClick={createSelected}
                        className="rounded-md bg-brand-accent px-3 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                      >
                        Crear {quoted.length} {plural(quoted.length)} · {formatCOP(quotedTotal)}
                      </button>
                    )}
                    {withPdf.length > 0 && (
                      <button
                        type="button"
                        disabled={busy || working != null}
                        onClick={downloadSelected}
                        className="rounded-md border border-brand-line bg-brand-surface px-3 py-1 text-xs font-medium text-brand-ink hover:bg-brand-bg disabled:opacity-50"
                      >
                        Hoja de empaque + {withPdf.length} {plural(withPdf.length)} (PDF)
                      </button>
                    )}
                  </>
                )}
              </span>
            )}
            <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-xs text-brand-ink-soft hover:text-brand-ink">
              Quitar selección
            </button>
          </div>
        )}
        {message && (
          <p className={`px-4 py-2 text-xs border-b border-brand-line ${message.ok ? "text-emerald-700" : "text-red-600"}`}>{message.text}</p>
        )}

        {view === "toShip" && envia && shown.length > 0 && (
          <p className="px-4 py-2 text-xs text-brand-ink-soft border-b border-brand-line bg-brand-bg/50">
            El flete de cada pedido con {envia.carrierName ?? "tus transportadoras"} sale solo. Selecciona los pedidos y crea las guías: se
            baja un solo PDF con la hoja de empaque y las guías (de a 4 por hoja carta), listo para imprimir.
          </p>
        )}

        {view === "incomplete" && shown.length > 0 && (
          <p className="px-4 py-2 text-xs text-brand-ink-soft border-b border-brand-line bg-brand-bg/50">
            Personas que llegaron al pago y no lo terminaron. No son ventas: no descuentan inventario ni se facturan.
          </p>
        )}

        {shown.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-brand-ink-soft">
            {q
              ? "Ningún pedido coincide con la búsqueda."
              : view === "all"
                ? "Todavía no tienes pedidos. Aparecen acá apenas alguien pague en tu tienda."
                : view === "toShip"
                  ? "No hay pedidos por preparar."
                  : view === "incomplete"
                    ? "No hay pagos incompletos."
                    : "No hay pedidos archivados."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1200px] text-sm">
              <thead>
                <tr className="text-left text-xs font-medium text-brand-ink-soft bg-brand-bg/50 border-b border-brand-line">
                  <th className="pl-4 pr-1 py-2.5 w-8">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos"
                      checked={allShownSelected}
                      onChange={() => {
                        if (!allShownSelected) quoteNew(shown);
                        setSelected(allShownSelected ? new Set() : new Set(shown.map((o) => o.id)));
                      }}
                      className="w-4 h-4 accent-brand-ink"
                    />
                  </th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">Pedido</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">Fecha</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">Cliente</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">Creador</th>
                  <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Total</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">Estado del pago</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">Estado de preparación</th>
                  {envia && (
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">Guía{envia.sandbox ? " (pruebas)" : ""}</th>
                  )}
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">Ciudad</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">Artículos</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">Estado de la entrega</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">Forma de entrega</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-line">
                {shown.map((o) => {
                  const href = `/marca/tienda/pedidos/${o.id}`;
                  return (
                    <tr key={o.id} onClick={() => router.push(href)} className="cursor-pointer hover:bg-brand-bg/60 focus-within:bg-brand-bg/60">
                      <td className="pl-4 pr-1 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar pedido ${o.reference.slice(-8).toUpperCase()}`}
                          checked={selected.has(o.id)}
                          onChange={() => toggle(o.id)}
                          className="w-4 h-4 accent-brand-ink"
                        />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <a
                          href={href}
                          onClick={(e) => {
                            e.preventDefault();
                            router.push(href);
                          }}
                          className="font-semibold text-brand-ink hover:underline focus:outline-none focus-visible:underline"
                        >
                          #{o.reference.slice(-8).toUpperCase()}
                        </a>
                        {o.kind === "SAMPLE" && (
                          <span className="ml-2 text-[10px] font-mono rounded px-1.5 py-0.5 bg-purple-100 text-purple-700">MUESTRA</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-brand-ink whitespace-nowrap">{o.createdLabel}</td>
                      <td className="px-3 py-2.5 text-brand-ink max-w-[14rem] truncate">{o.buyerName}</td>
                      <td className="px-3 py-2.5 text-brand-ink-soft whitespace-nowrap">
                        {o.creator?.name ?? (o.discountCode ? <span className="font-mono text-xs">{o.discountCode}</span> : "—")}
                      </td>
                      <td className="px-3 py-2.5 text-right text-brand-ink tabular-nums whitespace-nowrap">{formatCOP(o.totalCents)}</td>
                      <td className="px-3 py-2.5">
                        <PillView pill={paymentPill(o)} />
                      </td>
                      <td className="px-3 py-2.5">
                        {o.status === "PAID" && !isService(o) && !isDigital(o) ? (
                          // Se vuelve a armar si el estado cambia por fuera (una guía de Envia).
                          <PreparationSelect key={o.fulfillmentStatus} order={o} onChanged={() => router.refresh()} />
                        ) : (
                          <PillView pill={preparationPill(o)} />
                        )}
                      </td>
                      {envia && (
                        <td className="px-3 py-2.5">
                          <EnviaGuideCell
                            existing={o.envia}
                            eligible={canGuide(o)}
                            state={guideState(o)}
                            onQuote={() => void guides.quote(o.id)}
                            busy={working != null}
                            onCreate={(quote, weightGrams) => void createOne(o, quote, weightGrams)}
                          />
                        </td>
                      )}
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {o.destination ? (
                          <span
                            title={[o.destination.city, o.destination.region].filter(Boolean).join(", ")}
                            className="inline-block max-w-[13rem] truncate align-middle"
                          >
                            <span className="text-brand-ink">{o.destination.city ?? o.destination.region}</span>
                            {o.destination.city && o.destination.region && (
                              <span className="ml-1.5 text-xs text-brand-ink-soft">{o.destination.region}</span>
                            )}
                          </span>
                        ) : (
                          <span className="text-brand-ink-soft">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-brand-ink whitespace-nowrap">
                        {o.unitCount} {o.unitCount === 1 ? "artículo" : "artículos"}
                      </td>
                      <td className="px-3 py-2.5">
                        <PillView pill={deliveryPill(o)} />
                      </td>
                      <td className="px-3 py-2.5 text-brand-ink whitespace-nowrap">
                        {isService(o) ? "Reserva" : isDigital(o) ? "Digital" : o.shippingMethod ?? "Envío"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

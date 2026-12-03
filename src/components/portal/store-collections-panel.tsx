"use client";

import { useState } from "react";
import { prepareImageForUpload } from "@/lib/prepare-image-upload";
import { DEFAULT_COUNTDOWN_TEXT, colombiaDateTime, fromColombiaDateTime } from "@/lib/collection-countdown";
import {
  CollectionProductsEditor,
  type CollectionSortOrder,
} from "@/components/portal/collection-products-editor";

export type BrandCollectionRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  /// Sale en la página "Todas las categorías" de la tienda.
  showInCategories: boolean;
  productCount: number;
};

/// Subir una imagen (banner, miniatura) con vista previa, Cambiar y
/// Quitar. Se comprime en el navegador y en el servidor como las fotos de
/// producto.
function ImageField({
  label,
  hint,
  value,
  onChange,
  previewClass,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (url: string) => void;
  previewClass: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", await prepareImageForUpload(file));
      const res = await fetch("/api/marca/tienda/productos/imagen", { method: "POST", body: form });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.url) onChange(body.url);
      else setError(body?.error ?? "No se pudo subir la imagen.");
    } catch {
      setError("No se pudo subir la imagen — revisa tu conexión.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <p className="block text-sm text-brand-ink mb-1">{label}</p>
      <div className="flex flex-wrap items-center gap-3">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- imagen subida por la marca
          <img src={value} alt="" className={`${previewClass} rounded-lg object-cover border border-brand-line`} />
        ) : (
          <div className={`${previewClass} rounded-lg bg-brand-bg border border-dashed border-brand-line`} />
        )}
        <label className="text-xs border border-brand-line rounded-full px-3 py-2 hover:bg-brand-accent-soft cursor-pointer">
          {uploading ? "Subiendo..." : value ? "Cambiar" : "Subir imagen"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => upload(e.target.files?.[0])}
            disabled={uploading}
            className="hidden"
          />
        </label>
        {value && !uploading && (
          <button type="button" onClick={() => onChange("")} className="text-xs text-brand-ink-soft hover:text-red-600">
            Quitar
          </button>
        )}
      </div>
      <p className="text-xs text-brand-ink-soft mt-1">{hint}</p>
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}

function CollectionForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial?: {
    id: string;
    name: string;
    description: string | null;
    imageUrl: string | null;
    bannerUrl: string | null;
    bannerMobileUrl: string | null;
    productIds: string[];
    sortOrder: CollectionSortOrder;
    /// Fin de la cuenta regresiva (ISO), o null.
    countdownEndsAt: string | null;
    countdownText: string | null;
  };
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [bannerUrl, setBannerUrl] = useState(initial?.bannerUrl ?? "");
  const [bannerMobileUrl, setBannerMobileUrl] = useState(initial?.bannerMobileUrl ?? "");
  const [productIds, setProductIds] = useState<string[]>(initial?.productIds ?? []);
  const [sortOrder, setSortOrder] = useState<CollectionSortOrder>(initial?.sortOrder ?? "MANUAL");
  // En hora de Colombia, como la muestra el <input type="datetime-local">.
  const [countdownEndsAt, setCountdownEndsAt] = useState(colombiaDateTime(initial?.countdownEndsAt));
  const [countdownText, setCountdownText] = useState(initial?.countdownText ?? "");
  // Para avisar si la fecha ya pasó (así no se muestra en la tienda).
  const [now] = useState(() => Date.now());
  const countdownEnd = fromColombiaDateTime(countdownEndsAt);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError("Ingresa un nombre para la colección.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        initial ? `/api/marca/tienda/colecciones/${initial.id}` : "/api/marca/tienda/colecciones",
        {
          method: initial ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            description,
            imageUrl,
            bannerUrl,
            bannerMobileUrl,
            productIds,
            sortOrder,
            countdownEndsAt,
            countdownText,
          }),
        },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error ?? "No se pudo guardar la colección.");
        return;
      }
      onSaved();
    } catch {
      setError("No se pudo guardar — revisa tu conexión.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-brand-line bg-brand-surface p-5"
    >
      <div>
        <label className="block text-sm text-brand-ink mb-1">Nombre</label>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej. Verano 2026"
          className="input"
        />
      </div>
      <fieldset className="space-y-4 rounded-xl border border-brand-line p-4">
        <legend className="px-1 text-sm font-medium text-brand-ink">Página de la colección</legend>
        <ImageField
          label="Banner"
          hint="Va arriba, de borde a borde. Ancho: recomendado 2000 × 600 px."
          value={bannerUrl}
          onChange={setBannerUrl}
          previewClass="w-full max-w-md aspect-[10/3]"
        />
        <ImageField
          label="Banner para celular (opcional)"
          hint="Recomendado 1080 × 1080 px. Si no subes uno, en el celular se ve el de arriba."
          value={bannerMobileUrl}
          onChange={setBannerMobileUrl}
          previewClass="w-28 aspect-square"
        />
        <div>
          <label className="block text-sm text-brand-ink mb-1">Texto debajo del banner (opcional)</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value.slice(0, 2000))}
            className="input min-h-28"
          />
          <p className="text-xs text-brand-ink-soft mt-1">Aparece debajo del nombre de la colección. Respeta los saltos de línea.</p>
        </div>
        <div className="space-y-2">
          <p className="text-sm text-brand-ink">Cuenta regresiva (opcional)</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="countdown-ends" className="block text-xs text-brand-ink-soft mb-1">
                Termina el (hora de Colombia)
              </label>
              <input
                id="countdown-ends"
                type="datetime-local"
                value={countdownEndsAt}
                onChange={(e) => setCountdownEndsAt(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label htmlFor="countdown-text" className="block text-xs text-brand-ink-soft mb-1">
                Texto
              </label>
              <input
                id="countdown-text"
                value={countdownText}
                onChange={(e) => setCountdownText(e.target.value.slice(0, 80))}
                placeholder={DEFAULT_COUNTDOWN_TEXT}
                className="input"
              />
            </div>
          </div>
          <p className="text-xs text-brand-ink-soft">
            Sale arriba de los productos con los días, horas, minutos y segundos que faltan, y desaparece sola al llegar a
            cero. Los precios no cambian solos.
          </p>
          {countdownEnd && countdownEnd.getTime() <= now && (
            <p className="text-xs text-amber-700">Esa fecha ya pasó: la cuenta regresiva no se muestra en la tienda.</p>
          )}
          {countdownEndsAt && (
            <button type="button" onClick={() => setCountdownEndsAt("")} className="text-xs text-brand-ink-soft hover:text-red-600">
              Quitar la cuenta regresiva
            </button>
          )}
        </div>
      </fieldset>
      <ImageField
        label="Miniatura (opcional)"
        hint="La imagen de la colección en la cuadrícula de categorías de tu tienda."
        value={imageUrl}
        onChange={setImageUrl}
        previewClass="w-16 aspect-square"
      />
      <div>
        <label className="block text-sm text-brand-ink mb-1">Productos</label>
        <CollectionProductsEditor
          productIds={productIds}
          onChange={setProductIds}
          sortOrder={sortOrder}
          onSortOrderChange={setSortOrder}
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="bg-brand-accent text-white rounded-full px-6 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Guardando..." : "Guardar colección"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm text-brand-ink-soft hover:underline"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

/// El link público de la colección con botón para copiarlo — la marca
/// lo pega en Instagram, WhatsApp, el menú de la tienda, etc. Pedido
/// explícito: "de las colecciones no se ve la url de la colección para
/// poder copiarlas". Ver conversación del 2026-09-30.
function CollectionUrl({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt("Copia el link:", url);
    }
  }

  return (
    <div className="flex items-center gap-2 min-w-0 mt-1">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="font-mono text-[11px] text-brand-ink-soft truncate hover:underline"
      >
        {url.replace(/^https?:\/\//, "")}
      </a>
      <button
        type="button"
        onClick={copy}
        className="text-[11px] font-medium text-brand-accent hover:underline shrink-0"
      >
        {copied ? "Copiado ✓" : "Copiar"}
      </button>
    </div>
  );
}

export function StoreCollectionsPanel({
  initialCollections,
  storeUrl,
}: {
  initialCollections: BrandCollectionRow[];
  /// Dirección pública de la tienda (https://{slug}.marcolini.lat o el
  /// dominio propio) — null si la marca todavía no configuró su link.
  storeUrl: string | null;
}) {
  const [collections, setCollections] = useState(initialCollections);
  const [mode, setMode] = useState<
    | { kind: "list" }
    | { kind: "create" }
    | { kind: "edit"; id: string }
  >({ kind: "list" });
  const [editData, setEditData] = useState<{
    id: string;
    name: string;
    description: string | null;
    imageUrl: string | null;
    bannerUrl: string | null;
    bannerMobileUrl: string | null;
    productIds: string[];
    sortOrder: CollectionSortOrder;
    countdownEndsAt: string | null;
    countdownText: string | null;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/marca/tienda/colecciones");
    const body = await res.json().catch(() => null);
    if (body?.collections) setCollections(body.collections);
  }

  async function openEdit(id: string) {
    setEditData(null);
    setMode({ kind: "edit", id });
    const res = await fetch(`/api/marca/tienda/colecciones/${id}`);
    const body = await res.json().catch(() => null);
    if (body?.collection) {
      setEditData({
        id: body.collection.id,
        name: body.collection.name,
        description: body.collection.description,
        imageUrl: body.collection.imageUrl,
        bannerUrl: body.collection.bannerUrl ?? null,
        bannerMobileUrl: body.collection.bannerMobileUrl ?? null,
        productIds: body.collection.products.map((p: { productId: string }) => p.productId),
        sortOrder: body.collection.sortOrder ?? "MANUAL",
        countdownEndsAt: body.collection.countdownEndsAt ?? null,
        countdownText: body.collection.countdownText ?? null,
      });
    }
  }

  function backToList() {
    setMode({ kind: "list" });
    setEditData(null);
    refresh();
  }

  /// Orden de las colecciones = el de la página "Todas las categorías" de
  /// la tienda (la de "Categorías" en la barra de abajo del celular). Se
  /// guarda al instante; si falla, vuelve como estaba.
  async function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= collections.length) return;
    const before = collections;
    const next = [...collections];
    [next[index], next[target]] = [next[target], next[index]];
    setCollections(next);
    setError(null);
    const res = await fetch("/api/marca/tienda/colecciones", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: next.map((c) => c.id) }),
    }).catch(() => null);
    if (!res?.ok) {
      setCollections(before);
      setError("No se pudo cambiar el orden — intenta de nuevo.");
    }
  }

  async function toggleCategories(c: BrandCollectionRow) {
    const show = !c.showInCategories;
    setCollections((prev) => prev.map((x) => (x.id === c.id ? { ...x, showInCategories: show } : x)));
    setError(null);
    const res = await fetch(`/api/marca/tienda/colecciones/${c.id}/categorias`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ show }),
    }).catch(() => null);
    if (!res?.ok) {
      setCollections((prev) => prev.map((x) => (x.id === c.id ? { ...x, showInCategories: !show } : x)));
      setError("No se pudo guardar — intenta de nuevo.");
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("¿Eliminar esta colección? No se puede deshacer.")) return;
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/marca/tienda/colecciones/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error ?? "No se pudo eliminar.");
        return;
      }
      setCollections((prev) => prev.filter((c) => c.id !== id));
    } catch {
      setError("No se pudo eliminar — revisa tu conexión.");
    } finally {
      setDeletingId(null);
    }
  }

  if (mode.kind === "create") {
    return <CollectionForm onSaved={backToList} onCancel={backToList} />;
  }
  if (mode.kind === "edit") {
    if (!editData) return <p className="text-sm text-brand-ink-soft">Cargando...</p>;
    return <CollectionForm initial={editData} onSaved={backToList} onCancel={backToList} />;
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setMode({ kind: "create" })}
        className="bg-brand-accent text-white rounded-full px-6 py-2 text-sm font-medium hover:opacity-90"
      >
        + Nueva colección
      </button>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {!storeUrl && collections.length > 0 && (
        <p className="text-xs text-brand-ink-soft">
          Configura el link de tu tienda en Configuración para ver la URL de cada colección.
        </p>
      )}

      {collections.length === 0 ? (
        <p className="text-sm text-brand-ink-soft">
          Todavía no tienes colecciones — agrúpalas por temporada, tipo de
          producto, lo que te sirva para organizar tu catálogo.
        </p>
      ) : (
        <>
        <p className="text-xs text-brand-ink-soft max-w-2xl">
          Este orden es el de la página <span className="font-medium text-brand-ink">Categorías</span> de tu tienda (a la que lleva la
          barra de abajo en el celular). Con las flechas las cambias de lugar y con la casilla decides si sale ahí. La foto de cada una es
          su <span className="font-medium text-brand-ink">Miniatura</span>: la cambias en Editar.
        </p>
        <div className="rounded-2xl border border-brand-line bg-brand-surface overflow-hidden divide-y divide-brand-line">
          {collections.map((c, index) => (
            <div key={c.id} className="flex items-center gap-3 p-4">
              <div className="flex flex-col shrink-0">
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label={`Subir ${c.name}`}
                  className="w-7 h-6 flex items-center justify-center rounded text-brand-ink-soft hover:bg-brand-accent-soft hover:text-brand-ink disabled:opacity-30 disabled:hover:bg-transparent"
                >
                  ▲
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={index === collections.length - 1}
                  aria-label={`Bajar ${c.name}`}
                  className="w-7 h-6 flex items-center justify-center rounded text-brand-ink-soft hover:bg-brand-accent-soft hover:text-brand-ink disabled:opacity-30 disabled:hover:bg-transparent"
                >
                  ▼
                </button>
              </div>
              {c.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-brand-bg shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-brand-ink truncate">{c.name}</p>
                <p className="text-xs text-brand-ink-soft">
                  {c.productCount} producto{c.productCount === 1 ? "" : "s"}
                </p>
                {storeUrl && <CollectionUrl url={`${storeUrl}/coleccion/${c.slug}`} />}
                <label className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-brand-ink cursor-pointer">
                  <input type="checkbox" checked={c.showInCategories} onChange={() => toggleCategories(c)} />
                  Se ve en Categorías
                </label>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(c.id)}
                  className="text-xs text-brand-accent hover:underline"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(c.id)}
                  disabled={deletingId === c.id}
                  className="text-xs text-red-600 hover:underline disabled:opacity-50"
                >
                  {deletingId === c.id ? "Eliminando..." : "Eliminar"}
                </button>
              </div>
            </div>
          ))}
        </div>
        </>
      )}
    </div>
  );
}


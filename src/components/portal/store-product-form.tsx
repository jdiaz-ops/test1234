"use client";

import { useEffect, useState } from "react";
import { joinPromo, PROMO_NOT_LOWER, splitPromo } from "@/lib/promo-price";
import { PRODUCT_TYPES_ENABLED } from "@/lib/features";
import { DEFAULT_PRODUCT_COUNTDOWN_TEXT, colombiaDateTime, fromColombiaDateTime } from "@/lib/countdown";
import { PriceInput } from "@/components/portal/price-input";
import { ProductImageUploader } from "@/components/portal/product-image-uploader";
import { RichTextEditor } from "@/components/portal/rich-text-editor";
import { WeightInput, type WeightUnit } from "@/components/portal/weight-input";
import {
  ProductCollectionsPicker,
  type BrandCollectionOption,
} from "@/components/portal/product-collections-picker";
import {
  ProductVariantsEditor,
  type VariantRowInput,
} from "@/components/portal/product-variants-editor";

/// Igual a Shopify — reemplaza la vieja casilla "Disponible para la
/// venta". Ver conversación del 2026-09-14.
export type ProductStatusValue = "ACTIVE" | "DRAFT" | "UNLISTED";

const STATUS_OPTIONS: {
  value: ProductStatusValue;
  label: string;
  description: string;
}[] = [
  {
    value: "ACTIVE",
    label: "Activo",
    description: "Se puede ver y comprar en tu vitrina.",
  },
  {
    value: "DRAFT",
    label: "Oculto",
    description: "No se puede ver ni comprar en tu tienda.",
  },
  // "No listado" (UNLISTED: solo con link directo) se quitó de las
  // opciones a pedido de la marca ("no entiendo esa opción, quita eso").
  // El valor sigue existiendo por si algún producto viejo lo tiene.
];

export type ManualProductVariant = {
  id: string;
  option1Value: string | null;
  option2Value: string | null;
  option3Value: string | null;
  price: number | null;
  sku: string | null;
  barcode: string | null;
  stock: number | null;
  weight: number | null;
  weightUnit: WeightUnit;
};

export type ManualProduct = {
  id: string;
  name: string;
  description: string | null;
  images: string[];
  imageUrl: string | null;
  price: number;
  compareAtPrice: number | null;
  slug: string | null;
  sku: string | null;
  barcode: string | null;
  weight: number | null;
  weightUnit: WeightUnit;
  stock: number | null;
  status: ProductStatusValue;
  type: "PHYSICAL" | "SERVICE" | "DIGITAL";
  serviceModality: "VIRTUAL" | "PRESENCIAL" | null;
  serviceDurationMinutes: number | null;
  serviceLocation: string | null;
  digitalFileUrl: string | null;
  /// Página del producto (ver Product.includesTitle en el schema).
  includesTitle: string | null;
  includesItems: string[];
  /// Fin de la cuenta regresiva (ISO), o null.
  countdownEndsAt: string | null;
  countdownText: string | null;
  largeDescription: boolean;
  collectionIds: string[];
  hasVariants: boolean;
  optionNames: string[];
  variants: ManualProductVariant[];
};

/// Slug interno — la marca ya no lo ve ni lo edita (ver conversación del
/// 2026-09-14: "no sé a qué se refiere un Slug URL"), se genera solo a
/// partir del nombre. El servicio le agrega un sufijo si choca con uno
/// existente (assertSlugAvailable ya no hace falta que la marca lo
/// resuelva a mano).
function slugify(name: string) {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toVariantRows(variants: ManualProductVariant[]): VariantRowInput[] {
  return variants.map((v) => ({
    key: v.id,
    option1Value: v.option1Value,
    option2Value: v.option2Value,
    option3Value: v.option3Value,
    price: v.price,
    sku: v.sku ?? "",
    barcode: v.barcode ?? "",
    stock: v.stock,
    weight: v.weight,
    weightUnit: v.weightUnit,
    imageUrl: null,
  }));
}

export function StoreProductForm({
  initial,
  seed,
  onSaved,
  onCancel,
  onDelete,
  onDuplicate,
  deleting,
}: {
  initial?: ManualProduct;
  /// Precarga los campos SIN entrar en modo edición (Tipo sigue
  /// editable, se guarda con POST no PATCH) — se usa al importar un
  /// producto ya sincronizado de Shopify/WooCommerce, o al duplicar uno
  /// existente (ver StoreProductsPanel). Ver conversación del
  /// 2026-09-14: "me gusta la función de poder importar productos".
  seed?: Partial<ManualProduct>;
  onSaved: () => void;
  onCancel: () => void;
  /// Solo se pasan editando un producto existente (initial) — eliminar/
  /// duplicar desde acá, no solo desde la lista, porque a veces la marca
  /// ya está adentro revisando el producto y no quiere volver atrás
  /// primero. Ver conversación del 2026-09-14.
  onDelete?: () => void;
  onDuplicate?: () => void;
  deleting?: boolean;
}) {
  const source = initial ?? seed;
  const [name, setName] = useState(source?.name ?? "");
  const [description, setDescription] = useState(source?.description ?? "");
  // "Precio" y "Precio de promoción" (pedido del 2026-10-19): por dentro,
  // con promoción, price es el de promoción y compareAtPrice el normal
  // (el que la tienda muestra tachado). Ver lib/promo-price.ts.
  const startPrices = splitPromo(source?.price ?? null, source?.compareAtPrice ?? null);
  const [price, setPrice] = useState<number | null>(startPrices.regular);
  const [promoPrice, setPromoPrice] = useState<number | null>(startPrices.promo);
  // Productos creados antes de la galería (ver ProductImage en el schema)
  // solo tienen imageUrl, sin filas en `images` — sin este respaldo, abrir
  // uno para editarlo y guardar sin tocar las fotos les borraría la
  // portada (images[0] ?? null en el servicio). Ver conversación del
  // 2026-09-14.
  const [images, setImages] = useState<string[]>(
    source?.images && source.images.length > 0
      ? source.images
      : source?.imageUrl
        ? [source.imageUrl]
        : [],
  );
  const [sku, setSku] = useState(source?.sku ?? "");
  const [barcode, setBarcode] = useState(source?.barcode ?? "");
  const [weight, setWeight] = useState<number | null>(source?.weight ?? null);
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(
    source?.weightUnit ?? "KG",
  );
  const [stock, setStock] = useState(
    source?.stock != null ? String(source.stock) : "",
  );
  const [status, setStatus] = useState<ProductStatusValue>(
    source?.status ?? "ACTIVE",
  );
  const [type, setType] = useState<"PHYSICAL" | "SERVICE" | "DIGITAL">(
    source?.type ?? "PHYSICAL",
  );
  const [serviceModality, setServiceModality] = useState<
    "VIRTUAL" | "PRESENCIAL"
  >(source?.serviceModality ?? "VIRTUAL");
  const [serviceDurationMinutes, setServiceDurationMinutes] = useState(
    source?.serviceDurationMinutes != null
      ? String(source.serviceDurationMinutes)
      : "",
  );
  const [serviceLocation, setServiceLocation] = useState(
    source?.serviceLocation ?? "",
  );
  const [digitalFileUrl, setDigitalFileUrl] = useState(
    source?.digitalFileUrl ?? "",
  );

  const [allCollections, setAllCollections] = useState<BrandCollectionOption[]>([]);
  const [collectionIds, setCollectionIds] = useState<string[]>(
    source?.collectionIds ?? [],
  );

  const [hasVariants, setHasVariants] = useState(source?.hasVariants ?? false);
  const [optionNames, setOptionNames] = useState<string[]>(
    source?.optionNames ?? [],
  );
  const [variantRows, setVariantRows] = useState<VariantRowInput[]>(
    toVariantRows(source?.variants ?? []),
  );

  // Página del producto (pedido del 2026-12-07): "Qué incluye" arriba del
  // botón de comprar, una cuenta regresiva y la descripción más grande.
  const [includesTitle, setIncludesTitle] = useState(source?.includesTitle ?? "");
  const [includesText, setIncludesText] = useState((source?.includesItems ?? []).join("\n"));
  // En hora de Colombia, como la muestra el <input type="datetime-local">.
  const [countdownEndsAt, setCountdownEndsAt] = useState(colombiaDateTime(source?.countdownEndsAt));
  const [countdownText, setCountdownText] = useState(source?.countdownText ?? "");
  const [largeDescription, setLargeDescription] = useState(source?.largeDescription ?? false);
  // Para avisar si la fecha ya pasó (así no se muestra en la tienda).
  const [now] = useState(() => Date.now());
  const countdownEnd = fromColombiaDateTime(countdownEndsAt);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isService = type === "SERVICE";
  const isDigital = type === "DIGITAL";

  useEffect(() => {
    fetch("/api/marca/tienda/colecciones")
      .then((r) => r.json())
      .then((body) => setAllCollections(body.collections ?? []))
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (price == null && !hasVariants) {
      setError("Ingresa el precio.");
      return;
    }
    if (!hasVariants && price != null && promoPrice != null && promoPrice >= price) {
      setError(PROMO_NOT_LOWER);
      return;
    }
    if (!hasVariants && (stock === "" || Number(stock) < 0)) {
      setError("Ingresa el stock.");
      return;
    }
    if (hasVariants && variantRows.length === 0) {
      setError("Agrega al menos una opción con valores para generar variantes.");
      return;
    }

    setSaving(true);

    const payload = {
      name,
      description,
      images,
      // Editando, la URL del producto se conserva (como el handle en
      // Shopify) — antes se rearmaba desde el nombre y los productos
      // importados perdían su URL original (la marca abrió
      // /back-to-basics-placa-stamping y vio un 404 después de guardar).
      // Ver conversación del 2026-09-30.
      slug: initial?.slug || slugify(name),
      ...(hasVariants || price == null ? { price: 0, compareAtPrice: null } : joinPromo(price, promoPrice)),
      sku: hasVariants ? "" : sku,
      barcode: hasVariants ? "" : barcode,
      weight: hasVariants ? null : weight,
      weightUnit,
      stock: hasVariants ? null : Number(stock),
      status,
      type,
      serviceModality: isService ? serviceModality : null,
      serviceDurationMinutes: isService
        ? serviceDurationMinutes === ""
          ? null
          : serviceDurationMinutes
        : null,
      serviceLocation: isService ? serviceLocation : "",
      digitalFileUrl: isDigital ? digitalFileUrl : "",
      collectionIds,
      includesTitle,
      includesItems: includesText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      countdownEndsAt,
      countdownText,
      largeDescription,
      hasVariants,
      optionNames: hasVariants ? optionNames.filter((n) => n.trim()) : [],
      variants: hasVariants
        ? variantRows.map((v) => ({
            option1Value: v.option1Value,
            option2Value: v.option2Value,
            option3Value: v.option3Value,
            price: v.price,
            sku: v.sku,
            barcode: v.barcode,
            stock: v.stock,
            weight: v.weight,
            weightUnit: v.weightUnit,
          }))
        : [],
    };

    try {
      const res = await fetch("/api/marca/tienda/productos", {
        method: initial ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          initial ? { ...payload, productId: initial.id } : payload,
        ),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error ?? "No se pudo guardar el producto.");
        return;
      }
      onSaved();
    } catch {
      setError("No se pudo guardar — revisa tu conexión e intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-brand-line bg-brand-surface p-5"
    >
      {/* Solo productos físicos por ahora (PRODUCT_TYPES_ENABLED): el tipo
          se ve únicamente si ya era un servicio o un producto digital. */}
      {(PRODUCT_TYPES_ENABLED || type !== "PHYSICAL") && (
      <div>
        <label className="block text-sm text-brand-ink mb-1">Tipo</label>
        <div className="flex gap-2">
          {(["PHYSICAL", "SERVICE", "DIGITAL"] as const).map((t) => (
            <button
              key={t}
              type="button"
              disabled={Boolean(initial)}
              onClick={() => setType(t)}
              className={`text-sm rounded-full px-4 py-1.5 border disabled:opacity-50 disabled:cursor-not-allowed ${
                type === t
                  ? "bg-brand-accent text-white border-brand-accent"
                  : "border-brand-line text-brand-ink-soft hover:bg-brand-accent-soft"
              }`}
            >
              {t === "PHYSICAL" ? "Producto físico" : t === "SERVICE" ? "Servicio" : "Producto digital"}
            </button>
          ))}
        </div>
        {initial && (
          <p className="text-xs text-brand-ink-soft mt-1">
            El tipo no se puede cambiar después de crear el producto.
          </p>
        )}
      </div>
      )}

      <div>
        <label className="block text-sm text-brand-ink mb-1">
          {isService ? "Nombre del servicio" : isDigital ? "Nombre del producto digital" : "Nombre del producto"}
        </label>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="input"
        />
      </div>

      <div>
        <label className="block text-sm text-brand-ink mb-1">Descripción</label>
        <RichTextEditor value={description} onChange={setDescription} />
        <label className="mt-2 flex items-center gap-2 text-sm text-brand-ink">
          <input type="checkbox" checked={largeDescription} onChange={(e) => setLargeDescription(e.target.checked)} />
          Mostrar la descripción con letra más grande
        </label>
      </div>

      <div>
        <label className="block text-sm text-brand-ink mb-1">Fotos</label>
        <ProductImageUploader images={images} onChange={setImages} />
      </div>

      {isService && (
        <div className="space-y-4 rounded-xl border border-brand-line p-4">
          <div>
            <label className="block text-sm text-brand-ink mb-1">
              Modalidad
            </label>
            <div className="flex gap-2">
              {(["VIRTUAL", "PRESENCIAL"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setServiceModality(m)}
                  className={`text-sm rounded-full px-4 py-1.5 border ${
                    serviceModality === m
                      ? "bg-brand-accent text-white border-brand-accent"
                      : "border-brand-line text-brand-ink-soft hover:bg-brand-accent-soft"
                  }`}
                >
                  {m === "VIRTUAL" ? "Virtual" : "Presencial"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-brand-ink mb-1">
                Duración (min, opcional)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={serviceDurationMinutes}
                onChange={(e) => setServiceDurationMinutes(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label className="block text-sm text-brand-ink mb-1">
                {serviceModality === "PRESENCIAL"
                  ? "Dirección"
                  : "Link o instrucciones de la videollamada"}
              </label>
              <input
                required
                value={serviceLocation}
                onChange={(e) => setServiceLocation(e.target.value)}
                placeholder={
                  serviceModality === "PRESENCIAL"
                    ? "Calle 10 #5-20, Bogotá"
                    : "Se agenda por Zoom — te llega el link al confirmar"
                }
                className="input"
              />
            </div>
          </div>
          <p className="text-xs text-brand-ink-soft">
            Cuando alguien reserve, elige la fecha y hora que prefiere — tú la
            confirmas (o propones otra) desde Pedidos.
          </p>
        </div>
      )}

      {isDigital && (
        <div className="rounded-xl border border-brand-line p-4">
          <label className="block text-sm text-brand-ink mb-1">
            Link del archivo
          </label>
          <input
            required
            value={digitalFileUrl}
            onChange={(e) => setDigitalFileUrl(e.target.value)}
            placeholder="Ej. https://drive.google.com/..."
            className="input"
          />
          <p className="text-xs text-brand-ink-soft mt-1">
            El link que recibe quien compre, una vez pagado — Drive, Dropbox,
            WeTransfer, lo que uses. No alojamos el archivo, solo el link.
          </p>
        </div>
      )}

      {!isService && !isDigital && (
        <div className="rounded-xl border border-brand-line p-3">
          <label className="flex items-center gap-2 text-sm text-brand-ink">
            <input
              type="checkbox"
              checked={hasVariants}
              onChange={(e) => setHasVariants(e.target.checked)}
            />
            Este producto tiene variantes (talla, color, etc.)
          </label>
          {initial && hasVariants !== initial.hasVariants && (
            <p className="text-xs text-amber-600 mt-1.5">
              ⚠ Al guardar se{" "}
              {hasVariants
                ? "borra el stock/precio actual del producto — vas a tener que cargarlos de nuevo por cada variante"
                : "borran las variantes actuales y su stock — vuelve a poner el stock y precio del producto"}
              . Si alguien tiene este producto en el carrito ahora mismo, puede
              que no le funcione el pago hasta que actualice la página.
            </p>
          )}
        </div>
      )}

      {!hasVariants && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-brand-ink mb-1">Precio</label>
              <PriceInput required value={price} onChange={setPrice} />
            </div>
            <div>
              <label className="block text-sm text-brand-ink mb-1">
                Precio de promoción (opcional)
              </label>
              <PriceInput value={promoPrice} onChange={setPromoPrice} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-brand-ink mb-1">SKU</label>
              <input
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label className="block text-sm text-brand-ink mb-1">
                Código de barras (EAN)
              </label>
              <input
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="input"
              />
            </div>
          </div>

          {!isService && !isDigital && (
            <div>
              <label className="block text-sm text-brand-ink mb-1">
                Peso (opcional)
              </label>
              <WeightInput
                valueKg={weight}
                unit={weightUnit}
                onChange={(w, u) => {
                  setWeight(w);
                  setWeightUnit(u);
                }}
                placeholder="Para reglas de envío por peso"
              />
            </div>
          )}

          <div>
            <label className="block text-sm text-brand-ink mb-1">
              {isService ? "Cupos disponibles" : "Inventario disponible"}
            </label>
            <input
              required
              type="number"
              min="0"
              step="1"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="input"
            />
          </div>
        </>
      )}

      {hasVariants && (
        <div>
          <label className="block text-sm text-brand-ink mb-2">Variantes</label>
          <ProductVariantsEditor
            optionNames={optionNames}
            onOptionNamesChange={setOptionNames}
            variants={variantRows}
            onVariantsChange={setVariantRows}
          />
        </div>
      )}

      {!isService && (
        <div>
          <label className="block text-sm text-brand-ink mb-1">Colecciones</label>
          <ProductCollectionsPicker
            allCollections={allCollections}
            onAllCollectionsChange={setAllCollections}
            selectedIds={collectionIds}
            onChange={setCollectionIds}
          />
        </div>
      )}

      <fieldset className="space-y-5 rounded-xl border border-brand-line p-4">
        <legend className="px-1 text-sm font-medium text-brand-ink">Página del producto (opcional)</legend>
        <div className="space-y-2">
          <p className="text-sm text-brand-ink">Qué incluye</p>
          <input
            aria-label="Título de «Qué incluye»"
            value={includesTitle}
            onChange={(e) => setIncludesTitle(e.target.value.slice(0, 60))}
            placeholder="Qué incluye"
            className="input"
          />
          <textarea
            aria-label="Qué incluye, una línea por cosa"
            value={includesText}
            onChange={(e) => setIncludesText(e.target.value)}
            placeholder={"1 Matificador\n4 esmaltes en colores sorpresa"}
            className="input min-h-24"
          />
          <p className="text-xs text-brand-ink-soft">Una línea por cosa. Sale arriba del botón de comprar, con un ✓ en cada línea.</p>
        </div>
        <div className="space-y-2">
          <p className="text-sm text-brand-ink">Cuenta regresiva</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="product-countdown-ends" className="block text-xs text-brand-ink-soft mb-1">
                Termina el (hora de Colombia)
              </label>
              <input
                id="product-countdown-ends"
                type="datetime-local"
                value={countdownEndsAt}
                onChange={(e) => setCountdownEndsAt(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label htmlFor="product-countdown-text" className="block text-xs text-brand-ink-soft mb-1">
                Texto
              </label>
              <input
                id="product-countdown-text"
                value={countdownText}
                onChange={(e) => setCountdownText(e.target.value.slice(0, 80))}
                placeholder={DEFAULT_PRODUCT_COUNTDOWN_TEXT}
                className="input"
              />
            </div>
          </div>
          <p className="text-xs text-brand-ink-soft">
            Sale arriba del botón de comprar con los días, horas, minutos y segundos que faltan, y desaparece sola al
            llegar a cero. El producto se sigue vendiendo.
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

      <div>
        <label className="block text-sm text-brand-ink mb-1">Estado</label>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as ProductStatusValue)}
          className="input"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <p className="text-xs text-brand-ink-soft mt-1">
          {STATUS_OPTIONS.find((opt) => opt.value === status)?.description}
        </p>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex items-center gap-4 flex-wrap">
        <button
          type="submit"
          disabled={saving}
          className="bg-brand-accent text-white rounded-full px-6 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Guardando..." : "Guardar producto"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm text-brand-ink-soft hover:underline"
        >
          Cancelar
        </button>
        {initial && (onDuplicate || onDelete) && (
          <div className="flex items-center gap-4 ml-auto">
            {onDuplicate && (
              <button
                type="button"
                onClick={onDuplicate}
                className="text-sm text-brand-accent hover:underline"
              >
                Duplicar
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                disabled={deleting}
                className="text-sm text-red-600 hover:underline disabled:opacity-50"
              >
                {deleting ? "Eliminando..." : "Eliminar producto"}
              </button>
            )}
          </div>
        )}
      </div>
    </form>
  );
}

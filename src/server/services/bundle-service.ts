import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { StockMovement } from "@/lib/order-math";

/// Packs y kits con inventario compartido (pedido del 2026-12-18, La Palmera
/// Viajera): el pack Starter = 6 unidades de cada una de las 6 postales de
/// un estilo; el Tienda, 12; el Mayorista, 24; el kit, 1 de cada una.
///
/// Reglas:
/// - Un pack NO tiene inventario propio: lo que se puede vender es el menor
///   de «inventario de cada postal ÷ unidades que lleva el pack» (hacia
///   abajo). Si una postal tiene 5 y el Starter pide 6, el Starter no se
///   puede vender (0), aunque las demás sobren.
/// - Al pagar un pack se descuentan esas unidades de cada postal, y se
///   devuelven al reembolsar o borrar una compra de prueba.
/// - Un pedido sin pagar aparta las postales del pack igual que apartaría
///   las postales sueltas (ver createStoreOrder).
/// - El inventario que se ve en la tienda (variant.stock del pack) se
///   guarda ya calculado, y se recalcula cada vez que cambia el de una
///   postal (ver syncBundleStock), para que el catálogo, el carrito y las
///   etiquetas de «Agotado» funcionen sin saber nada de packs.

type Db = Prisma.TransactionClient | typeof prisma;

export type BundleRow = {
  bundleProductId: string;
  bundleVariantId: string | null;
  componentProductId: string;
  componentVariantId: string | null;
  quantity: number;
};

/// Cuántos packs alcanzan a armarse con este inventario. null = ningún
/// componente controla inventario (el pack se vende sin límite).
export function bundleCapacity(components: { quantity: number; stock: number | null }[]): number | null {
  let capacity: number | null = null;
  for (const c of components) {
    if (c.stock == null) continue;
    const fits = Math.floor(Math.max(0, c.stock) / Math.max(1, c.quantity));
    capacity = capacity == null ? fits : Math.min(capacity, fits);
  }
  return capacity;
}

const keyOf = (productId: string, variantId: string | null) => `${productId}:${variantId ?? ""}`;

/// Las filas que arman los packs a los que pertenecen estos productos/variantes (todas, si no se pasa nada).
async function bundleRowsFor(db: Db, bundleKeys?: { productId: string; variantId: string | null }[]) {
  if (!bundleKeys) return db.productBundleItem.findMany();
  if (bundleKeys.length === 0) return [];
  return db.productBundleItem.findMany({
    where: { OR: bundleKeys.map((k) => ({ bundleProductId: k.productId, bundleVariantId: k.variantId })) },
  });
}

/// Los movimientos de inventario de una compra, con cada pack cambiado por
/// las postales que lleva (y sumando si hay postales sueltas de las mismas).
export async function expandBundleMovements(db: Db, movements: StockMovement[]): Promise<StockMovement[]> {
  const rows = await bundleRowsFor(db, movements.map((m) => ({ productId: m.productId, variantId: m.variantId })));
  if (rows.length === 0) return movements;
  const byBundle = new Map<string, BundleRow[]>();
  for (const row of rows) {
    const key = keyOf(row.bundleProductId, row.bundleVariantId);
    byBundle.set(key, [...(byBundle.get(key) ?? []), row]);
  }
  const out = new Map<string, StockMovement>();
  const add = (productId: string, variantId: string | null, quantity: number) => {
    const key = keyOf(productId, variantId);
    const current = out.get(key);
    if (current) current.quantity += quantity;
    else out.set(key, { productId, variantId, quantity });
  };
  for (const move of movements) {
    const parts = byBundle.get(keyOf(move.productId, move.variantId));
    if (!parts) add(move.productId, move.variantId, move.quantity);
    else for (const part of parts) add(part.componentProductId, part.componentVariantId, part.quantity * move.quantity);
  }
  return Array.from(out.values());
}

/// Los ids de las postales de las que depende alguno de estos packs (para bloquearlas al comprar).
export async function bundleComponentProductIds(db: Db, productIds: string[]): Promise<string[]> {
  if (productIds.length === 0) return [];
  const rows = await db.productBundleItem.findMany({ where: { bundleProductId: { in: productIds } }, select: { componentProductId: true } });
  return Array.from(new Set(rows.map((r) => r.componentProductId)));
}

/// Para cada pack: de qué postales y cuántas lleva (para explicar un faltante).
export async function bundleDefinitions(db: Db, productIds: string[]) {
  return productIds.length === 0 ? [] : db.productBundleItem.findMany({ where: { bundleProductId: { in: productIds } } });
}

/// Recalcula el inventario guardado de los packs que dependen de estos
/// productos (todos los packs, si no se pasa nada). Va dentro de la misma
/// transacción que movió el inventario.
export async function syncBundleStock(db: Db, changedProductIds?: string[]): Promise<number> {
  const affected = changedProductIds
    ? await db.productBundleItem.findMany({
        where: { componentProductId: { in: changedProductIds } },
        select: { bundleProductId: true, bundleVariantId: true },
      })
    : await db.productBundleItem.findMany({ select: { bundleProductId: true, bundleVariantId: true } });
  const bundles = new Map<string, { productId: string; variantId: string | null }>();
  for (const a of affected) bundles.set(keyOf(a.bundleProductId, a.bundleVariantId), { productId: a.bundleProductId, variantId: a.bundleVariantId });
  if (bundles.size === 0) return 0;

  const rows = await bundleRowsFor(db, Array.from(bundles.values()));
  const componentIds = Array.from(new Set(rows.map((r) => r.componentProductId)));
  const products = await db.product.findMany({
    where: { id: { in: componentIds } },
    select: { id: true, stock: true, variants: { select: { id: true, stock: true } } },
  });
  const stockOf = (productId: string, variantId: string | null): number | null => {
    const product = products.find((p) => p.id === productId);
    if (!product) return 0;
    if (!variantId) return product.stock;
    return product.variants.find((v) => v.id === variantId)?.stock ?? 0;
  };

  let updated = 0;
  for (const [key, bundle] of bundles) {
    const parts = rows.filter((r) => keyOf(r.bundleProductId, r.bundleVariantId) === key);
    const capacity = bundleCapacity(parts.map((p) => ({ quantity: p.quantity, stock: stockOf(p.componentProductId, p.componentVariantId) })));
    if (bundle.variantId) {
      const r = await db.productVariant.updateMany({ where: { id: bundle.variantId, ...(capacity == null ? { stock: { not: null } } : { OR: [{ stock: null }, { stock: { not: capacity } }] }) }, data: { stock: capacity } });
      updated += r.count;
    } else {
      const r = await db.product.updateMany({ where: { id: bundle.productId, ...(capacity == null ? { stock: { not: null } } : { OR: [{ stock: null }, { stock: { not: capacity } }] }) }, data: { stock: capacity } });
      updated += r.count;
    }
  }
  return updated;
}

/// ¿Alguno de estos productos es un pack? (el inventario de un pack no se edita a mano)
export async function bundleProductIds(db: Db, productIds: string[]): Promise<Set<string>> {
  if (productIds.length === 0) return new Set();
  const rows = await db.productBundleItem.findMany({ where: { bundleProductId: { in: productIds } }, select: { bundleProductId: true }, distinct: ["bundleProductId"] });
  return new Set(rows.map((r) => r.bundleProductId));
}

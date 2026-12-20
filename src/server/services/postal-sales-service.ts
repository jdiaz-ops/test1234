import { prisma } from "@/lib/prisma";
import { parseLpv } from "@/lib/palmera-afinidad";
import { expandBundleMovements } from "@/server/services/bundle-service";
import { readProductAttributes } from "@/lib/product-attributes";

/// Postales vendidas por diseño (pedido del 2026-12-20): suma lo que llega por surtidos, por series
/// de 6 y por postales sueltas (públicas y mayoristas) de pedidos pagados, para ver qué diseños se
/// venden más. Cada surtido y cada serie se abre en las postales que lleva (ver bundle-service.ts).
export type PostalSalesRow = {
  /// Código del diseño: SMC-A1, VIR-D3…
  code: string;
  name: string;
  collection: string;
  style: string;
  retail: number;
  wholesale: number;
  total: number;
};

export type PostalSalesReport = {
  rows: PostalSalesRow[];
  byCollection: { collection: string; total: number }[];
  byStyle: { style: string; total: number }[];
  totalPostales: number;
  orders: number;
};

export async function postalSalesReport(brandId: string, options: { onlyProduction?: boolean; from?: Date; to?: Date } = {}): Promise<PostalSalesReport> {
  const orders = await prisma.storeOrder.findMany({
    where: {
      brandId,
      status: "PAID",
      kind: "PURCHASE",
      ...(options.onlyProduction === false ? {} : { paymentMode: "PRODUCTION" }),
      ...(options.from || options.to ? { createdAt: { ...(options.from ? { gte: options.from } : {}), ...(options.to ? { lt: options.to } : {}) } } : {}),
    },
    select: { wholesale: true, items: { select: { productId: true, variantId: true, quantity: true } } },
  });
  const movements = (wholesale: boolean) =>
    orders.filter((o) => o.wholesale === wholesale).flatMap((o) => o.items.filter((i) => i.productId).map((i) => ({ productId: i.productId as string, variantId: i.variantId, quantity: i.quantity })));
  const sold = new Map<string, { retail: number; wholesale: number }>();
  for (const [wholesale, moves] of [[false, movements(false)], [true, movements(true)]] as const) {
    if (moves.length === 0) continue;
    // Cada surtido y cada serie se cambia por las postales que lleva.
    for (const move of await expandBundleMovements(prisma, moves)) {
      const entry = sold.get(move.productId) ?? { retail: 0, wholesale: 0 };
      if (wholesale) entry.wholesale += move.quantity;
      else entry.retail += move.quantity;
      sold.set(move.productId, entry);
    }
  }
  const products = sold.size
    ? await prisma.product.findMany({ where: { id: { in: [...sold.keys()] }, brandId }, select: { id: true, name: true, sku: true, externalId: true, attributes: true } })
    : [];
  const rows: PostalSalesRow[] = [];
  for (const p of products) {
    const ref = parseLpv(p.externalId);
    if (ref?.kind !== "postal") continue;
    const attrs = readProductAttributes(p.attributes);
    const counts = sold.get(p.id)!;
    rows.push({
      code: `${ref.prefix}-${ref.letter}${ref.n}`,
      name: p.name.replace(/^Postal\s+/i, "").split(" · ")[0],
      collection: attrs["Colección"] ?? ref.prefix,
      style: attrs["Estilo"] ?? ref.letter,
      retail: counts.retail,
      wholesale: counts.wholesale,
      total: counts.retail + counts.wholesale,
    });
  }
  rows.sort((a, b) => b.total - a.total || a.code.localeCompare(b.code));
  const sum = (key: "collection" | "style") => {
    const map = new Map<string, number>();
    for (const r of rows) map.set(r[key], (map.get(r[key]) ?? 0) + r.total);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  };
  return {
    rows,
    byCollection: sum("collection").map(([collection, total]) => ({ collection, total })),
    byStyle: sum("style").map(([style, total]) => ({ style, total })),
    totalPostales: rows.reduce((n, r) => n + r.total, 0),
    orders: orders.length,
  };
}

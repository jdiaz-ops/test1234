/// Precio mayorista de La Palmera Viajera (pedido del 2026-12-20): el precio
/// por postal lo pone el TOTAL de postales del carrito mayorista, sumando
/// surtidos y postales sueltas. Sin IVA.
///   36 a 71 postales   → $2.500 cada una
///   72 a 143 postales  → $2.300 cada una
///   144 o más          → $2.100 cada una
/// Un surtido de 36 y 36 postales escogidas a mano cuestan igual ($90.000).
/// Lo usan el carrito (para mostrar), el pago y el servidor (para cobrar).

export const WHOLESALE_MIN_POSTALES = 36;
/// Envío gratis en pedidos mayoristas desde este monto (COP), pedido del 2026-12-22. Reemplaza al envío gratis
/// de $120.000 de la tienda, que no aplica a mayoristas.
export const WHOLESALE_FREE_SHIPPING_FROM = 150000;
/// Las postales sueltas se piden en paquetes de 6 del mismo diseño.
export const WHOLESALE_PACK_SIZE = 6;
export const WHOLESALE_TIERS = [
  { from: 36, unit: 2500 },
  { from: 72, unit: 2300 },
  { from: 144, unit: 2100 },
] as const;

/// Precio por postal para un total de postales (null si no llega al mínimo).
export function wholesaleUnitPrice(totalPostales: number): number | null {
  let unit: number | null = null;
  for (const tier of WHOLESALE_TIERS) if (totalPostales >= tier.from) unit = tier.unit;
  return unit;
}

/// El siguiente escalón: cuántas postales faltan y a cuánto quedaría cada una.
export function wholesaleNextTier(totalPostales: number): { missing: number; unit: number } | null {
  const next = WHOLESALE_TIERS.find((tier) => totalPostales < tier.from);
  return next ? { missing: next.from - totalPostales, unit: next.unit } : null;
}

export type WholesaleLine = {
  /// Postales que trae cada unidad de la línea: 1 en una postal suelta (la cantidad ya va en
  /// postales), 36/72/144 en un surtido.
  units: number;
  quantity: number;
};

export type WholesaleQuote = {
  totalPostales: number;
  /// Precio por postal vigente (el del mínimo si todavía no lo alcanza, para mostrar).
  unit: number;
  meetsMinimum: boolean;
  missingToMinimum: number;
  next: { missing: number; unit: number } | null;
  /// Precio de una unidad de cada línea (postal suelta: $ por postal; surtido: $ por surtido).
  linePrices: number[];
  subtotal: number;
};

export function wholesaleQuote(lines: WholesaleLine[]): WholesaleQuote {
  const totalPostales = lines.reduce((sum, l) => sum + l.units * l.quantity, 0);
  const unit = wholesaleUnitPrice(totalPostales) ?? WHOLESALE_TIERS[0].unit;
  const linePrices = lines.map((l) => unit * l.units);
  return {
    totalPostales,
    unit,
    meetsMinimum: totalPostales >= WHOLESALE_MIN_POSTALES,
    missingToMinimum: Math.max(0, WHOLESALE_MIN_POSTALES - totalPostales),
    next: wholesaleNextTier(totalPostales),
    linePrices,
    subtotal: lines.reduce((sum, l, i) => sum + linePrices[i] * l.quantity, 0),
  };
}

/// Precio por tarjeta de las opciones de un pack, para compararlas (pedido del
/// 2026-12-18): «$2.500 c/u», y en las opciones grandes «8% menos que el
/// Starter». Las unidades salen del nombre de la opción («Tienda · 72
/// postales…»); la opción con menos unidades es la base de comparación.
export type PackOption = { value: string; price: number };

export function unitsOf(value: string): number | null {
  const match = /^Surtido de (\d+)/.exec(value) ?? /(\d+)\s+postales/.exec(value);
  return match ? Number(match[1]) : null;
}

/// «Surtido de 36 (6 de cada diseño)» → «surtido de 36»; el formato anterior
/// «Starter · 36 postales (…)» → «Starter».
export function baseLabelOf(value: string): string {
  const head = value.split(" (")[0].split(" · ")[0];
  return head.startsWith("Surtido de ") ? `s${head.slice(1)}` : head;
}

/// Nombre corto de una opción para la lista «Escoge: 36 · 72 · 144».
export function shortOptionValue(value: string): string {
  const nuevo = /^Surtido de (\d+)/.exec(value);
  return nuevo ? nuevo[1] : value.split(" · ")[0];
}

export type PackQuote = { units: number; unit: number; discountPercent: number; fullPrice: number; baseLabel: string };

export function packQuote(option: PackOption, all: PackOption[]): PackQuote | null {
  const units = unitsOf(option.value);
  if (!units) return null;
  const sized = all.map((o) => ({ o, units: unitsOf(o.value) })).filter((x): x is { o: PackOption; units: number } => x.units != null);
  if (sized.length === 0) return null;
  const base = sized.reduce((a, b) => (b.units < a.units ? b : a));
  const baseUnit = base.o.price / base.units;
  const unit = option.price / units;
  return {
    units,
    unit,
    discountPercent: Math.max(0, Math.round((1 - unit / baseUnit) * 100)),
    fullPrice: Math.round(baseUnit * units),
    baseLabel: baseLabelOf(base.o.value),
  };
}

export const copFormat = (n: number) => `$${Math.round(n).toLocaleString("es-CO")}`;

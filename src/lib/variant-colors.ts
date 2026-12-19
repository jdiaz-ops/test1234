/// Un color por opción para diferenciar de un vistazo las opciones de un
/// producto cuando el tamaño es lo que cambia (pedido del 2026-12-18, packs de
/// La Palmera Viajera: Starter, Tienda y Mayorista). Solo aplica a los ejes
/// que se llaman «Pack»; los demás productos se ven como siempre.
const CODED_OPTIONS = new Set(["pack", "surtido", "tamaño"]);
const COLORS = ["#5d7a34", "#b8607a", "#c9871f", "#3f7f96"];

export function codeColor(optionName: string | undefined, index: number): string | null {
  if (!optionName || !CODED_OPTIONS.has(optionName.trim().toLowerCase())) return null;
  return COLORS[index % COLORS.length];
}

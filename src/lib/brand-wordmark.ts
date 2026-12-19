/// El nombre de la marca en dos líneas para el encabezado: todo menos la
/// última palabra arriba («La Palmera») y la última abajo, chica y espaciada
/// («VIAJERA»). Un nombre de una sola palabra va en una línea.
export function splitBrandName(name: string): { top: string; bottom: string } {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return { top: words[0] ?? "", bottom: "" };
  const bottom = words.pop() as string;
  return { top: words.join(" "), bottom };
}

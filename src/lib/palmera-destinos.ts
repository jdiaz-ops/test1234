import data from "../../data/destinos.json";

/// Destinos (lugares) de las postales de La Palmera Viajera, aparte de la
/// colección: una iglesia, un santo o una fiesta también sale en la página de
/// su ciudad (/destinos/{slug}). El archivo único es data/destinos.json; el
/// listado completo por postal está en data/postales.json.
export type DestinoInfo = { nombre: string; tipo: "ciudad" | "departamento" | "region" | "pais"; departamento?: string };

export const DESTINOS = data.destinos as Record<string, DestinoInfo>;
const POR_DISENO = data.porDiseno as Record<string, string[]>;
export const SIN_DESTINO = new Set<string>(data.sinDestino);

/// Los destinos de un diseño («SAM», 4 → tunja y boyacá): valen para sus 5 estilos.
export function destinosDeDiseno(prefix: string, numero: number): string[] {
  return POR_DISENO[`${prefix}-${numero}`] ?? [];
}

/// Prefijos de colección que traen destinos en el archivo.
export const PREFIJOS_CON_DESTINO = [...new Set(Object.keys(POR_DISENO).map((k) => k.split("-")[0]))];

export function destinoPrincipal(slugs: string[]): { ciudad: string | null; departamento: string | null } {
  const ciudad = slugs.map((s) => ({ s, d: DESTINOS[s] })).find((x) => x.d?.tipo === "ciudad");
  const dep = slugs.map((s) => DESTINOS[s]).find((d) => d?.tipo === "departamento");
  if (ciudad) return { ciudad: ciudad.d.nombre, departamento: ciudad.d.departamento ?? dep?.nombre ?? null };
  // Regiones naturales (Caribe, Pacífico, Eje Cafetero…): van en «Destino».
  const region = slugs.map((s) => DESTINOS[s]).find((d) => d?.tipo === "region");
  if (region && !dep) return { ciudad: region.nombre, departamento: null };
  // Solo «Colombia» (Navidad y Objetos de devoción): se ve en el filtro de destino, sin página.
  if (!dep && slugs.some((s) => DESTINOS[s]?.tipo === "pais")) return { ciudad: "Colombia", departamento: null };
  return { ciudad: null, departamento: dep?.nombre ?? null };
}

/// Un destino tiene página propia (/destinos/{slug}) solo si reúne 2 o más
/// postales (diseños, sin contar los estilos); con menos queda solo en el
/// filtro de destino (ej. Popayán y Buga, con una cada uno).
export const DESTINOS_CON_PAGINA: Set<string> = (() => {
  const minimo = (data as { minimoPostalesParaPagina?: number }).minimoPostalesParaPagina ?? 2;
  const cuenta = new Map<string, number>();
  for (const slugs of Object.values(POR_DISENO)) for (const slug of slugs) cuenta.set(slug, (cuenta.get(slug) ?? 0) + 1);
  return new Set([...cuenta].filter(([slug, n]) => n >= minimo && DESTINOS[slug]?.tipo !== "pais").map(([slug]) => slug));
})();

/// Todas las asignaciones de diseños, para el archivo data/postales.json.
export const ASIGNACION_POR_DISENO: Record<string, string[]> = POR_DISENO;

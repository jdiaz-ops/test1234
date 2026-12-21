/// Qué postales y series «se parecen» en La Palmera Viajera: las del mismo
/// motivo. Sirve para los productos similares de cada ficha (quien mira flores
/// ve más flores, no vírgenes) y para la sección de explorar otras temáticas.
/// Pedido del 2026-12-20.

export type LpvKind = "postal" | "serie" | "surtido";
export type LpvRef = { prefix: string; letter: string; kind: LpvKind; n?: number };

export const LPV_LETTERS = ["A", "B", "C", "D", "E"] as const;

/// Familias de afinidad: cada prefijo de colección en una sola.
export const AFINIDAD: Record<string, string[]> = {
  flores: ["FLO", "FLT", "FLE", "CFL"],
  aves: ["AVE", "AVC", "AVK"],
  fauna: ["FAN", "FAG", "FAR", "MAP"],
  plantas: ["PAL", "ARB", "FRU", "CAC"],
  religiosas: ["VIR", "VIS", "SAT", "SAC", "SAM", "SAO", "FNV", "FOB"],
  destinos: ["SMC", "CLA", "CTG", "BOG", "MED", "EJE"],
  agua: ["MAR", "AGU"],
  pueblos: ["PBA", "PBB", "PTA", "PTB"],
};

export function afinidadDe(prefix: string): string {
  for (const [family, prefixes] of Object.entries(AFINIDAD)) if (prefixes.includes(prefix)) return family;
  return `otro-${prefix}`;
}

export function prefixesDeAfinidad(prefix: string): string[] {
  return AFINIDAD[afinidadDe(prefix)] ?? [prefix];
}

/// Lee el externalId de un producto de la tienda: postal (lpv-A1 de Santa
/// Marta, lpv-FLO-A1), serie (lpv-FLO-A-KIT) o surtido (lpv-FLO-A-PACK).
export function parseLpv(externalId: string | null | undefined): LpvRef | null {
  if (!externalId) return null;
  let m = /^lpv-([A-E])(\d)$/.exec(externalId);
  if (m) return { prefix: "SMC", letter: m[1], kind: "postal", n: Number(m[2]) };
  m = /^lpv-([A-Z]{2,4})-([A-E])(\d)$/.exec(externalId);
  if (m) return { prefix: m[1], letter: m[2], kind: "postal", n: Number(m[3]) };
  m = /^lpv-([A-Z]{2,4})-([A-E])-(KIT|PACK)$/.exec(externalId);
  if (m) return { prefix: m[1], letter: m[2], kind: m[3] === "KIT" ? "serie" : "surtido" };
  return null;
}

export function lpvExternalId(ref: { prefix: string; kind: LpvKind; n?: number }, letter: string): string {
  if (ref.kind === "postal") return ref.prefix === "SMC" ? `lpv-${letter}${ref.n}` : `lpv-${ref.prefix}-${letter}${ref.n}`;
  return `lpv-${ref.prefix}-${letter}-${ref.kind === "serie" ? "KIT" : "PACK"}`;
}

/// Los demás estilos del mismo diseño (postal) o de la misma colección (serie).
export function siblingExternalIds(ref: LpvRef): string[] {
  return LPV_LETTERS.map((letter) => lpvExternalId(ref, letter));
}

/// Número estable entre 0 y 1 a partir de un texto (para variar los similares
/// de una ficha a otra sin que cambien en cada visita).
export function seeded(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/// Eligen los similares: mismo motivo primero (misma colección, luego las
/// de la misma familia), del mismo estilo si se puede, y sin repetir diseño.
export function rankRelated<T extends { id: string; externalId: string | null }>(
  me: { id: string; externalId: string },
  candidates: T[],
  limit: number,
): T[] {
  const mine = parseLpv(me.externalId);
  if (!mine) return [];
  const family = new Set(prefixesDeAfinidad(mine.prefix));
  const scored = candidates.flatMap((c) => {
    const ref = parseLpv(c.externalId);
    if (!ref || c.id === me.id || ref.kind !== mine.kind || !family.has(ref.prefix)) return [];
    // El mismo diseño (u otra colección de la serie) ya sale como «otros estilos».
    if (mine.kind === "postal" && ref.prefix === mine.prefix && ref.n === mine.n) return [];
    if (mine.kind !== "postal" && ref.prefix === mine.prefix) return [];
    const score = (ref.prefix === mine.prefix ? 0 : 1) + (ref.letter === mine.letter ? 0 : 0.6) + seeded(`${me.id}|${c.id}`) * 0.4;
    return [{ c, ref, score }];
  });
  scored.sort((a, b) => a.score - b.score);
  const chosen: T[] = [];
  const seen = new Set<string>();
  for (const { c, ref } of scored) {
    const design = `${ref.prefix}-${ref.kind === "postal" ? ref.n : ref.letter}`;
    if (seen.has(design)) continue;
    seen.add(design);
    chosen.push(c);
    if (chosen.length >= limit) break;
  }
  return chosen;
}

/// De los surtidos mayoristas para explorar: de otras familias, uno por colección
/// (del mismo estilo si se puede) y alternando entre familias.
export function pickExploreSurtidos<T extends { id: string; externalId: string | null }>(
  me: { id: string; externalId: string },
  candidates: T[],
  limit: number,
): T[] {
  const mine = parseLpv(me.externalId);
  if (!mine) return [];
  const ownFamily = afinidadDe(mine.prefix);
  const best = new Map<string, { item: T; score: number }>();
  for (const c of candidates) {
    const ref = parseLpv(c.externalId);
    if (!ref || ref.kind !== "surtido" || afinidadDe(ref.prefix) === ownFamily) continue;
    const score = (ref.letter === mine.letter ? 0 : 1) + seeded(`${me.id}|${c.id}`) * 0.5;
    const current = best.get(ref.prefix);
    if (!current || score < current.score) best.set(ref.prefix, { item: c, score });
  }
  const items = [...best.values()].map(({ item }) => ({ slug: item.externalId!, item }));
  return pickExplore(items, (slug) => parseLpv(slug)?.prefix ?? null, null, me.id, limit).map((x) => x.item);
}

/// Las colecciones para explorar: de otras familias, alternando entre ellas.
export function pickExplore<T extends { slug: string }>(
  collections: T[],
  prefixOfSlug: (slug: string) => string | null,
  ownFamily: string | null,
  seed: string,
  limit: number,
): T[] {
  const byFamily = new Map<string, T[]>();
  for (const c of collections) {
    const prefix = prefixOfSlug(c.slug);
    const family = prefix ? afinidadDe(prefix) : `otro-${c.slug}`;
    if (ownFamily && family === ownFamily) continue;
    byFamily.set(family, [...(byFamily.get(family) ?? []), c]);
  }
  const lists = [...byFamily.entries()]
    .sort((a, b) => seeded(`${seed}|${a[0]}`) - seeded(`${seed}|${b[0]}`))
    .map(([, list]) => [...list].sort((a, b) => seeded(`${seed}|${a.slug}`) - seeded(`${seed}|${b.slug}`)));
  const out: T[] = [];
  for (let round = 0; out.length < limit; round++) {
    let added = false;
    for (const list of lists) {
      if (list[round]) {
        out.push(list[round]);
        added = true;
        if (out.length >= limit) break;
      }
    }
    if (!added) break;
  }
  return out;
}

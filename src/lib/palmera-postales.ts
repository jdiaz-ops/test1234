import { DESTINOS, destinoPrincipal, destinosDeDiseno } from "@/lib/palmera-destinos";
import { stylesOf } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { NEW_COLLECTIONS } from "@/server/services/store-presets/lapalmeraviajera-colecciones";
import { SMC_COLLECTION } from "@/server/services/store-presets/lapalmeraviajera-listings";

export type PostalData = {
  codigo: string;
  titulo: string;
  coleccion: string;
  estilo: string;
  estiloNombre: string;
  ciudad: string | null;
  departamento: string | null;
  destinos: string[];
};

/// Una entrada por postal de las colecciones publicadas (1 SMC y las de NEW_COLLECTIONS).
export function construirPostales(): PostalData[] {
  const out: PostalData[] = [];
  const cols = [{ ...SMC_COLLECTION, styles: ["A", "B", "C"] as string[] | undefined }, ...NEW_COLLECTIONS] as { prefix: string; name: string; designs?: string[]; styles?: string[]; styleNames?: Record<string, string> }[];
  for (const c of cols) {
    for (const style of stylesOf(c)) {
      for (const [i, design] of (c.designs ?? []).entries()) {
        const slugs = destinosDeDiseno(c.prefix, i + 1).filter((s) => DESTINOS[s]);
        const { ciudad, departamento } = destinoPrincipal(slugs);
        out.push({ codigo: `${c.prefix}-${style.letter}${i + 1}`, titulo: design, coleccion: c.name, estilo: style.letter, estiloNombre: style.name, ciudad, departamento, destinos: slugs });
      }
    }
  }
  return out;
}

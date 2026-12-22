import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { putR2, r2Config } from "@/lib/r2";
import { quitarTituloSurtido } from "@/lib/retoque-titulo";

/// Surtidos de prueba para borrar el título «Surtido Starter» pintado en sus fotos.
export const RETOQUE_PILOTO_SLUGS = [
  "surtido-mayorista-de-postales-aves-de-la-sierra-nevada-oleo",
  "surtido-mayorista-santa-marta-clasica-oleo",
  "surtido-mayorista-de-postales-virgenes-de-colombia-oleo",
];

/// 2026-12-22: por cada foto de los surtidos indicados baja el archivo, le borra el título y sube una copia
/// nueva en «retocadas/». La foto original NO se borra (se puede volver atrás cambiando la dirección).
/// Si la foto no tiene el diseño esperado, no se toca. Se puede repetir: lo ya retocado se salta.
/// Devuelve un resumen corto; null si no hay R2 configurado todavía.
export async function applyPalmeraRetoqueSurtidos(brandId: string, slugs: string[] | "todos"): Promise<string | null> {
  const config = r2Config();
  if (!config) return null;
  const products = await prisma.product.findMany({
    where: {
      brandId,
      externalId: { startsWith: "lpv-", endsWith: "-PACK" },
      ...(slugs === "todos" ? {} : { slug: { in: slugs } }),
    },
    select: { id: true, slug: true, imageUrl: true, images: { select: { id: true, url: true } }, variants: { select: { id: true, imageUrl: true, images: true } } },
  });
  const cache = new Map<string, string | null>();
  let pintadas = 0;
  let sinTocar = 0;
  let fallos = 0;
  const nuevaUrl = async (url: string | null): Promise<string | null> => {
    if (!url || url.includes("/retocadas/")) return url;
    if (cache.has(url)) return cache.get(url)!;
    let out: string | null = url;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      const original = Buffer.from(await res.arrayBuffer());
      const r = await quitarTituloSurtido(original);
      if (r.ok) {
        const hash = crypto.createHash("sha1").update(original).digest("hex").slice(0, 24);
        out = await putR2(config, `marcas/${brandId}/fotos/retocadas/${hash}.webp`, r.buffer, "image/webp");
        pintadas++;
      } else {
        sinTocar++;
      }
    } catch {
      fallos++;
    }
    cache.set(url, out);
    return out;
  };
  for (const p of products) {
    const imageUrl = await nuevaUrl(p.imageUrl);
    if (imageUrl !== p.imageUrl) await prisma.product.update({ where: { id: p.id }, data: { imageUrl } });
    for (const img of p.images) {
      const url = await nuevaUrl(img.url);
      if (url && url !== img.url) await prisma.productImage.update({ where: { id: img.id }, data: { url } });
    }
    for (const v of p.variants) {
      const vi = await nuevaUrl(v.imageUrl);
      const list: string[] = [];
      for (const u of v.images) list.push((await nuevaUrl(u)) ?? u);
      if (vi !== v.imageUrl || list.some((u, i) => u !== v.images[i])) {
        await prisma.productVariant.update({ where: { id: v.id }, data: { imageUrl: vi, images: list } });
      }
    }
  }
  const nota = `${products.length} surtidos · ${pintadas} fotos retocadas · ${sinTocar} sin tocar · ${fallos} con error`;
  await prisma.storeDataStepRun.upsert({
    where: { stepId: "informe:retoque-surtidos" },
    create: { stepId: "informe:retoque-surtidos", result: "done", note: nota },
    update: { note: nota, runs: { increment: 1 } },
  });
  return nota;
}

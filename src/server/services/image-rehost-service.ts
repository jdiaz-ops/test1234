import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { optimizeImageUpload } from "@/lib/image-optimize";
import { uploadFile } from "@/lib/file-upload";
import { r2PublicHost } from "@/lib/r2";
import { downloadImage } from "@/server/services/shopify-design-import-service";
import type { FetchLike } from "@/server/services/shopify-store-reader";

/// Copia a Marcolini las fotos que todavía viven en otro servidor (las
/// importadas de Shopify quedan enlazadas a cdn.shopify.com) — de
/// productos (también las que van dentro de la descripción), variantes,
/// colecciones, secciones de la home y páginas: se
/// descargan, se comprimen como cualquier foto subida (ver
/// image-optimize.ts) y se suben al almacenamiento de Marcolini, y todas
/// las filas que apuntaban a la URL vieja pasan a la nueva. Así el día que
/// la marca cierre su Shopify no se rompe nada. Se hace de a pocas por
/// request (el navegador repite hasta que no quede ninguna) para caber en
/// el tiempo máximo de una función de Vercel. Ver conversación del
/// 2026-10-18.

/// Lo que ya es nuestro: rutas relativas (public/uploads en local) y el
/// Blob de Vercel.
const OWN_HOST_SUFFIXES = ["vercel-storage.com", "marcolini.lat"];
/// Las fotos de Shopify pueden pesar bastante antes de comprimirlas.
const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
const MAX_SCAN = 2000;

/// Los nombres de servidor que cuentan como «propios» (para no volver a copiar sus fotos).
function ownHosts(): string[] {
  const r2Host = r2PublicHost();
  return [...OWN_HOST_SUFFIXES, ...(r2Host ? [r2Host] : [])];
}

export function isExternalImageUrl(url: string | null | undefined): url is string {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    const r2Host = r2PublicHost();
    if (r2Host && host === r2Host) return false;
    return !OWN_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

const CONFIG_IMAGE_KEYS = new Set(["imageUrl", "mobileImageUrl", "iconUrl"]);

/// Las URLs de imagen dentro del config (JSON) de una sección de la home:
/// slides[].imageUrl, items[].imageUrl, images[]…
export function imageUrlsInConfig(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) if (item && typeof item === "object") imageUrlsInConfig(item, out);
    return out;
  }
  if (!value || typeof value !== "object") return out;
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (CONFIG_IMAGE_KEYS.has(key)) {
      if (typeof item === "string") out.push(item);
    } else if (key === "images" && Array.isArray(item)) {
      for (const url of item) if (typeof url === "string") out.push(url);
    } else if (item && typeof item === "object") {
      imageUrlsInConfig(item, out);
    }
  }
  return out;
}

export function imageUrlsInHtml(html: string): string[] {
  return Array.from(html.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)).map((m) => m[1]);
}

/// URLs externas distintas, de más antigua a más nueva, sin las que ya se
/// intentaron y fallaron en esta pasada.
async function findExternalImages(brandId: string, exclude: Set<string>) {
  const [images, products, variants, variantGalleries, collections, sections, pages, descriptions, theme] = await Promise.all([
    // Solo las que NO están ya en nuestro almacenamiento: con miles de fotos propias, mirar solo
    // las primeras 2000 dejaba fuera a las que faltaban y el copiado daba todo por terminado.
    prisma.productImage.findMany({
      where: {
        product: { brandId },
        url: { startsWith: "http" },
        AND: ownHosts().map((host) => ({ NOT: { url: { contains: host } } })),
      },
      select: { url: true },
      orderBy: { createdAt: "asc" },
      take: MAX_SCAN,
    }),
    prisma.product.findMany({
      where: { brandId, imageUrl: { startsWith: "http" } },
      select: { imageUrl: true },
      take: MAX_SCAN,
    }),
    prisma.productVariant.findMany({
      where: { product: { brandId }, imageUrl: { startsWith: "http" } },
      select: { imageUrl: true },
      take: MAX_SCAN,
    }),
    // Fotos propias de las variantes (ver ProductVariant.images).
    prisma.productVariant.findMany({
      where: { product: { brandId }, NOT: { images: { isEmpty: true } } },
      select: { images: true },
      take: MAX_SCAN,
    }),
    prisma.brandCollection.findMany({
      where: { brandId },
      select: { imageUrl: true, bannerUrl: true, bannerMobileUrl: true },
    }),
    prisma.storefrontSection.findMany({ where: { brandId }, select: { config: true } }),
    prisma.storePage.findMany({ where: { brandId }, select: { body: true } }),
    prisma.product.findMany({
      where: { brandId, description: { contains: "<img" } },
      select: { description: true },
      take: MAX_SCAN,
    }),
    // Imágenes del tema (p. ej. la de la ventana de bienvenida).
    prisma.brandTheme.findUnique({ where: { brandId }, select: { draftConfig: true, publishedConfig: true } }),
  ]);
  const urls: string[] = [];
  const seen = new Set<string>();
  const add = (url: string | null) => {
    if (!isExternalImageUrl(url) || seen.has(url) || exclude.has(url)) return;
    seen.add(url);
    urls.push(url);
  };
  for (const i of images) add(i.url);
  for (const p of products) add(p.imageUrl);
  for (const v of variants) add(v.imageUrl);
  for (const v of variantGalleries) for (const url of v.images) add(url);
  for (const c of collections) {
    add(c.imageUrl);
    add(c.bannerUrl);
    add(c.bannerMobileUrl);
  }
  for (const s of sections) for (const url of imageUrlsInConfig(s.config)) add(url);
  for (const config of [theme?.draftConfig, theme?.publishedConfig]) for (const url of imageUrlsInConfig(config)) add(url);
  for (const p of pages) for (const url of imageUrlsInHtml(p.body)) add(url);
  for (const d of descriptions) for (const url of imageUrlsInHtml(d.description ?? "")) add(url);
  return urls;
}

/// Reemplaza la URL vieja por la nueva en las secciones de la home y en
/// el cuerpo de las páginas que la usen (JSON y HTML, respectivamente).
async function replaceInSectionsAndPages(brandId: string, url: string, newUrl: string) {
  const theme = await prisma.brandTheme.findUnique({ where: { brandId }, select: { draftConfig: true, publishedConfig: true } });
  if (theme) {
    for (const key of ["draftConfig", "publishedConfig"] as const) {
      const json = JSON.stringify(theme[key]);
      if (theme[key] && json.includes(url)) {
        await prisma.brandTheme.update({ where: { brandId }, data: { [key]: JSON.parse(json.split(url).join(newUrl)) as Prisma.InputJsonValue } });
      }
    }
  }
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, select: { id: true, config: true } });
  for (const section of sections) {
    const json = JSON.stringify(section.config);
    if (!json.includes(url)) continue;
    await prisma.storefrontSection.update({
      where: { id: section.id },
      data: { config: JSON.parse(json.split(url).join(newUrl)) as Prisma.InputJsonValue },
    });
  }
  const pages = await prisma.storePage.findMany({ where: { brandId, body: { contains: url } }, select: { id: true, body: true } });
  for (const page of pages) {
    await prisma.storePage.update({ where: { id: page.id }, data: { body: page.body.split(url).join(newUrl) } });
  }
  const products = await prisma.product.findMany({
    where: { brandId, description: { contains: url } },
    select: { id: true, description: true },
  });
  for (const product of products) {
    await prisma.product.update({ where: { id: product.id }, data: { description: (product.description ?? "").split(url).join(newUrl) } });
  }
}

export async function countExternalImages(brandId: string, exclude: string[] = []) {
  const urls = await findExternalImages(brandId, new Set(exclude));
  return { total: urls.length };
}

export type RehostResult = {
  saved: { url: string; newUrl: string }[];
  failed: { url: string; error: string }[];
  /// Cuántas externas quedan (sin contar las que fallaron en esta pasada
  /// ni las que el navegador pidió saltar).
  remaining: number;
  /// El almacenamiento (Vercel Blob) rechazó una subida (límite del plan, pausa…): no tiene caso seguir intentando en esta corrida.
  storageDown?: boolean;
};

export async function rehostImages(
  brandId: string,
  options: { limit?: number; skip?: string[]; /// Cuántas fotos se descargan y suben a la vez (por defecto 1).
    concurrency?: number } = {},
  fetchImpl?: FetchLike,
): Promise<RehostResult> {
  const limit = Math.max(1, Math.min(24, options.limit ?? 6));
  const concurrency = Math.max(1, Math.min(8, options.concurrency ?? 1));
  const exclude = new Set(options.skip ?? []);
  const pending = await findExternalImages(brandId, exclude);
  const saved: RehostResult["saved"] = [];
  const failed: RehostResult["failed"] = [];
  const fail = (url: string, err: unknown) => {
    const error = err instanceof Error ? err.message : "No se pudo copiar esta foto.";
    console.error(`[fotos] ${url}:`, error);
    failed.push({ url, error });
    exclude.add(url);
  };

  const batch = pending.slice(0, limit);
  let storageDown = false;
  for (let start = 0; start < batch.length && !storageDown; start += concurrency) {
    // Lo lento (descargar, optimizar, subir) va en paralelo; los cambios en la
    // base se aplican de a uno para no pisarse (las secciones comparten JSON).
    const uploads = await Promise.all(
      batch.slice(start, start + concurrency).map(async (url) => {
        try {
          // Hasta 3 intentos con pausa: GitHub y otros a veces responden 429 o 5xx si se les pide mucho junto.
          let file: File | null = null;
          for (let attempt = 0; attempt < 3 && !file; attempt++) {
            try {
              file = await downloadImage(url, "foto", fetchImpl, MAX_DOWNLOAD_BYTES);
            } catch (err) {
              if (attempt === 2) throw err;
              await new Promise((r) => setTimeout(r, 600 * (attempt + 1) ** 2));
            }
          }
          if (!file) throw new Error("No se pudo descargar la foto.");
          const optimized = await optimizeImageUpload(file);
          return { url, newUrl: await uploadFile(optimized, `marcas/${brandId}/fotos`) };
        } catch (err) {
          return { url, err };
        }
      }),
    );
    for (const up of uploads) {
      if ("err" in up) {
        // Un error al SUBIR (no al descargar) suele ser el almacenamiento: se deja de insistir en esta corrida.
        if (up.err instanceof Error && /No se pudo subir el archivo/.test(up.err.message)) storageDown = true;
        fail(up.url, up.err);
        continue;
      }
      const { url, newUrl } = up;
      try {
        await prisma.$transaction([
          prisma.productImage.updateMany({ where: { url, product: { brandId } }, data: { url: newUrl } }),
          prisma.product.updateMany({ where: { brandId, imageUrl: url }, data: { imageUrl: newUrl } }),
          prisma.productVariant.updateMany({ where: { imageUrl: url, product: { brandId } }, data: { imageUrl: newUrl } }),
          prisma.$executeRaw`UPDATE "ProductVariant" SET "images" = array_replace("images", ${url}, ${newUrl}) WHERE ${url} = ANY("images") AND "productId" IN (SELECT "id" FROM "Product" WHERE "brandId" = ${brandId})`,
          prisma.brandCollection.updateMany({ where: { brandId, imageUrl: url }, data: { imageUrl: newUrl } }),
          prisma.brandCollection.updateMany({ where: { brandId, bannerUrl: url }, data: { bannerUrl: newUrl } }),
          prisma.brandCollection.updateMany({ where: { brandId, bannerMobileUrl: url }, data: { bannerMobileUrl: newUrl } }),
        ]);
        await replaceInSectionsAndPages(brandId, url, newUrl);
        saved.push({ url, newUrl });
      } catch (err) {
        fail(url, err);
      }
    }
  }

  const remaining = (await findExternalImages(brandId, exclude)).length;
  return { saved, failed, remaining, ...(storageDown ? { storageDown } : {}) };
}

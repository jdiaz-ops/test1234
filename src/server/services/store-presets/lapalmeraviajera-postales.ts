import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseLpv } from "@/lib/palmera-afinidad";
import { isRetiredProduct } from "@/server/services/store-presets/lapalmeraviajera-retirar";
import { splitStyleFromName } from "@/components/storefront/product-card";

export const POSTALES_SUELTAS_NOMBRE = "Postales sueltas";
const MAX_MUESTRA = 12; // las que se ven en cada visita
const POR_COLECCION = 4;
const MAX_RESERVA = 100;

/// 2026-12-22: sección «Postales sueltas» en la portada de la tienda, con el diseño de «Una colección, una pared»,
/// justo encima de ella. Muestra una postal por colección (la de estilo óleo si hay), cada una con enlace a su
/// página. Si la sección ya existe se actualiza (se puede repetir). "later" si todavía no hay postales o la fila de
/// colecciones no existe.
export async function applyPalmeraPostalesSueltas(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const nameOf = (x: { config: unknown }) => (x.config as { name?: string } | null)?.name;
  const colecciones = sections.find((x) => x.type === "CUSTOM_BLOCK" && ["Una colección, una pared", "Colecciones para enamorarse"].includes(nameOf(x) ?? ""));
  if (!colecciones) return "later";

  const rows = await prisma.product.findMany({
    where: { brandId, manual: true, status: "ACTIVE", available: true, externalId: { startsWith: "lpv-" }, slug: { not: null }, imageUrl: { not: null } },
    select: { name: true, slug: true, imageUrl: true, externalId: true, attributes: true },
    orderBy: { createdAt: "asc" },
  });
  const postales = rows.filter((r) => parseLpv(r.externalId)?.kind === "postal" && !isRetiredProduct(r.externalId, r.attributes));
  const attrs = (r: { attributes: unknown }) => (r.attributes as Record<string, string> | null) ?? {};
  // Hasta 4 por colección (de estilo óleo si las hay): una reserva de la que cada visita sortea 12.
  const byCollection = new Map<string, (typeof postales)[number][]>();
  for (const p of postales) {
    const key = attrs(p)["Colección"] ?? attrs(p).Coleccion ?? p.name;
    byCollection.set(key, [...(byCollection.get(key) ?? []), p]);
  }
  const picked = [...byCollection.values()].flatMap((list) => {
    const oleo = list.filter((p) => attrs(p).Estilo === "Óleo");
    return (oleo.length > 0 ? oleo : list).slice(0, POR_COLECCION);
  }).slice(0, MAX_RESERVA);
  if (picked.length < 5) return "later";

  const items = picked.map((p) => {
    const { title, style } = splitStyleFromName(p.name, attrs(p));
    return { imageUrl: p.imageUrl!, title, text: "", buttonText: style ? `Estilo: ${style}` : "", link: `/products/${p.slug}` };
  });
  const config = {
    name: POSTALES_SUELTAS_NOMBRE,
    title: "Una postal, un recuerdo",
    text: "Sueltas, para regalar o guardar. Escoge la que te hable.",
    buttonText: "Ver todas las postales →",
    buttonLink: "/coleccion/todas-las-postales",
    imageUrl: "",
    imagePosition: "left",
    columns: 3,
    align: "center",
    background: "",
    textColor: "",
    layout: "postcards",
    // Se muestran 12 al azar de la reserva; `items` queda con las primeras 12 por si el sorteo no está disponible.
    items: items.slice(0, MAX_MUESTRA),
    pool: items,
    sample: MAX_MUESTRA,
  };
  const existing = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === POSTALES_SUELTAS_NOMBRE);
  const row = existing
    ? await prisma.storefrontSection.update({ where: { id: existing.id }, data: { enabled: true, config: config as Prisma.InputJsonValue } })
    : await prisma.storefrontSection.create({ data: { brandId, position: colecciones.position, enabled: true, type: "CUSTOM_BLOCK", config: config as Prisma.InputJsonValue } });
  const all = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const rest = all.filter((x) => x.id !== row.id);
  const at = rest.findIndex((x) => x.id === colecciones.id);
  rest.splice(at, 0, row);
  for (const [position, sec] of rest.entries()) if (sec.position !== position) await prisma.storefrontSection.update({ where: { id: sec.id }, data: { position } });
  return "done";
}

/// 2026-12-22: en el menú de la tienda, «Series de 6 postales» pasa a llamarse «Colecciones enteras» (el enlace sigue
/// llevando a la misma colección). Cambia solo el ítem del menú. Se puede repetir. "later" si el menú todavía no existe.
export async function applyPalmeraMenuColeccionesEnteras(brandId: string): Promise<"done" | "later"> {
  const items = await prisma.storefrontMenuItem.findMany({ where: { brandId, url: "/coleccion/series-de-6" }, select: { id: true, label: true } });
  if (items.length === 0) return "later";
  for (const item of items) if (item.label !== "Colecciones enteras") await prisma.storefrontMenuItem.update({ where: { id: item.id }, data: { label: "Colecciones enteras" } });
  return "done";
}

/// 2026-12-22: las colecciones enteras de «Santa Marta Clásica» no tenían categoría (sus postales no traen el dato
/// «Colección» ni están en una colección del menú). Se les pone la etiqueta de lugar «Santa Marta»: así caen en
/// Destinos → Santa Marta. Devuelve cuántas etiquetó. Se puede repetir.
export async function applyPalmeraSurtidosSantaMarta(brandId: string): Promise<number> {
  const surtidos = await prisma.product.findMany({
    where: { brandId, name: { startsWith: "Santa Marta Clásica" }, externalId: { endsWith: "-PACK" } },
    select: { id: true },
  });
  let tagged = 0;
  for (const s of surtidos) {
    const exists = await prisma.productDestination.findUnique({ where: { productId_slug: { productId: s.id, slug: "santa-marta" } }, select: { id: true } });
    if (exists) continue;
    await prisma.productDestination.create({ data: { brandId, productId: s.id, slug: "santa-marta", name: "Santa Marta", kind: "ciudad" } });
    tagged++;
  }
  return tagged;
}

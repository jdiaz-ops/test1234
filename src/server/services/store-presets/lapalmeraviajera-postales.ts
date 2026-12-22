import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseLpv } from "@/lib/palmera-afinidad";
import { copFormat } from "@/lib/pack-pricing";
import { isRetiredProduct } from "@/server/services/store-presets/lapalmeraviajera-retirar";
import { splitStyleFromName } from "@/components/storefront/product-card";

export const POSTALES_SUELTAS_NOMBRE = "Postales sueltas";
const MAX_POSTALES = 12;

/// 2026-12-22: sección «Postales sueltas» en la portada de la tienda, con el diseño de «Una colección, una pared»,
/// justo encima de ella. Muestra una postal por colección (la de estilo óleo si hay), cada una con enlace a su
/// página. Si la sección ya existe se actualiza (se puede repetir). "later" si todavía no hay postales o la fila de
/// colecciones no existe.
export async function applyPalmeraPostalesSueltas(brandId: string): Promise<"done" | "later"> {
  const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
  const nameOf = (x: { config: unknown }) => (x.config as { name?: string } | null)?.name;
  const colecciones = sections.find((x) => x.type === "CUSTOM_BLOCK" && nameOf(x) === "Colecciones para enamorarse");
  if (!colecciones) return "later";

  const rows = await prisma.product.findMany({
    where: { brandId, manual: true, status: "ACTIVE", available: true, externalId: { startsWith: "lpv-" }, slug: { not: null }, imageUrl: { not: null } },
    select: { name: true, slug: true, imageUrl: true, price: true, externalId: true, attributes: true },
    orderBy: { createdAt: "asc" },
  });
  const postales = rows.filter((r) => parseLpv(r.externalId)?.kind === "postal" && !isRetiredProduct(r.externalId, r.attributes));
  const attrs = (r: { attributes: unknown }) => (r.attributes as Record<string, string> | null) ?? {};
  // Una por colección, de estilo óleo si la hay.
  const byCollection = new Map<string, (typeof postales)[number]>();
  for (const p of postales) {
    const key = attrs(p)["Colección"] ?? attrs(p).Coleccion ?? p.name;
    const current = byCollection.get(key);
    if (!current || (attrs(current).Estilo !== "Óleo" && attrs(p).Estilo === "Óleo")) byCollection.set(key, p);
  }
  const picked = [...byCollection.values()].slice(0, MAX_POSTALES);
  if (picked.length < 5) return "later";

  const items = picked.map((p) => {
    const { title, style } = splitStyleFromName(p.name, attrs(p));
    return { imageUrl: p.imageUrl!, title, text: [style, copFormat(Number(p.price))].filter(Boolean).join(" · "), buttonText: "", link: `/products/${p.slug}` };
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
    items,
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

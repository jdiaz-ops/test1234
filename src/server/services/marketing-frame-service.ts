import { prisma } from "@/lib/prisma";
import { shuffled } from "@/lib/shuffle";
import type { EmailFrame } from "@/lib/marketing-email";

/// El encabezado (franja de envíos, logo y menú) y el pie (los recuadros de «¿Qué postal buscas hoy?») de los
/// correos de La Palmera Viajera (pedido del 2026-12-29). Los recuadros se leen de la portada de la tienda, así
/// que si cambian allá, cambian en los correos. Otras marcas: sin marco.

const NAV: { label: string; path: string }[] = [
  { label: "Todas las postales", path: "/coleccion/todas-las-postales" },
  { label: "Destinos", path: "/destinos" },
  { label: "Naturaleza", path: "/coleccion/toda-la-naturaleza" },
  { label: "Religiosas", path: "/coleccion/todo-lo-religioso" },
  { label: "Colecciones enteras", path: "/coleccion/series-de-6" },
  { label: "Mayoristas", path: "/mayoristas" },
];

type Item = { imageUrl?: string; title?: string; text?: string; link?: string; buttonText?: string };

export async function marketingFrameFor(brand: { id: string; storefrontSlug: string | null }, storeUrl: string): Promise<EmailFrame | null> {
  if (brand.storefrontSlug !== "lapalmeraviajera") return null;
  const abs = (url: string) => (/^https?:\/\//i.test(url) ? url : `${storeUrl}${url.startsWith("/") ? "" : "/"}${url}`);
  const sections = await prisma.storefrontSection.findMany({ where: { brandId: brand.id, type: "CUSTOM_BLOCK" }, select: { config: true } });
  const sec = sections.map((x) => x.config as { name?: string; title?: string; text?: string; items?: Item[] } | null).find((x) => x?.name === "¿Qué postal buscas hoy?");
  const montageCfg = sections.map((x) => x.config as { name?: string; title?: string; pool?: Item[]; items?: Item[] } | null).find((x) => x?.name === "Montaje de postales");
  const pool = (montageCfg?.pool?.length ? montageCfg.pool : montageCfg?.items ?? []).map((i) => i.imageUrl ?? "").filter((u) => /^https:\/\//i.test(u));
  const picked = shuffled(pool).slice(0, 8);
  const cards = (sec?.items ?? []).flatMap((i) =>
    i.imageUrl && /^https:\/\//i.test(i.imageUrl) && i.title && i.link ? [{ imageUrl: i.imageUrl, title: i.title, text: i.text ?? "", url: abs(i.link), cta: i.buttonText || "Ver postales →" }] : [],
  );
  return {
    announcement: "Envíos a todo el país",
    montage: picked.length >= 4 ? { title: montageCfg?.title || "Más de mil postales de Colombia", images: picked.length % 2 ? picked.slice(0, -1) : picked } : null,
    nav: NAV.map((n) => ({ label: n.label, url: abs(n.path) })),
    footerTitle: sec?.title || "¿Qué postal buscas hoy?",
    footerText: sec?.text || "Para ti, para enmarcar o para regalar",
    cards,
  };
}

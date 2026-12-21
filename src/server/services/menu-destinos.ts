import { prisma } from "@/lib/prisma";
import { createStorefrontMenuItem } from "@/server/services/store-page-service";

/// El menú de La Palmera Viajera (pedido del 2026-12-21): «Destinos» va dentro de «Temas»
/// (Temas → Destinos → ciudades y colecciones de lugares).

export async function temasMenuRoot(brandId: string) {
  return (
    (await prisma.storefrontMenuItem.findFirst({ where: { brandId, label: "Temas", parentId: null } })) ??
    (await createStorefrontMenuItem(brandId, { label: "Temas", url: "#", parentId: null }))
  );
}

/// El ítem «Destinos» (solo abre el submenú), donde esté; si no existe, se crea dentro de «Temas».
export async function destinosMenuRoot(brandId: string) {
  const existing = await prisma.storefrontMenuItem.findFirst({ where: { brandId, label: "Destinos", url: "#" }, orderBy: { createdAt: "asc" } });
  if (existing) return existing;
  const temas = await temasMenuRoot(brandId);
  return createStorefrontMenuItem(brandId, { label: "Destinos", url: "#", parentId: temas.id });
}

/// Mueve «Destinos» dentro de «Temas» (primero entre sus hijos) y aplana lo que quedaría en un
/// cuarto nivel: los grupos «Santa Marta», «Tayrona»… (sin link) se deshacen y sus colecciones
/// pasan a colgar de «Destinos». No se repite.
export async function moveDestinosIntoTemas(brandId: string): Promise<boolean> {
  const destinos = await prisma.storefrontMenuItem.findFirst({ where: { brandId, label: "Destinos", url: "#" }, orderBy: { createdAt: "asc" } });
  if (!destinos) return false;
  const temas = await temasMenuRoot(brandId);
  let changed = false;
  if (destinos.parentId !== temas.id) {
    await prisma.storefrontMenuItem.update({ where: { id: destinos.id }, data: { parentId: temas.id } });
    changed = true;
  }
  // Grupos sin link dentro de «Destinos»: sus hijos suben un nivel.
  const groups = await prisma.storefrontMenuItem.findMany({ where: { brandId, parentId: destinos.id, url: "#" }, orderBy: { position: "asc" } });
  for (const group of groups) {
    const kids = await prisma.storefrontMenuItem.findMany({ where: { parentId: group.id }, orderBy: { position: "asc" } });
    for (const kid of kids) {
      await prisma.storefrontMenuItem.update({ where: { id: kid.id }, data: { parentId: destinos.id } });
    }
    await prisma.storefrontMenuItem.delete({ where: { id: group.id } });
    changed = true;
  }
  // Orden: «Destinos» primero en «Temas»; sus hijos, en el orden en que estaban.
  const sorted = async (parentId: string) => prisma.storefrontMenuItem.findMany({ where: { brandId, parentId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  const temasKids = await sorted(temas.id);
  const orderedTemas = [destinos, ...temasKids.filter((k) => k.id !== destinos.id)];
  for (const [position, item] of orderedTemas.entries()) {
    if (item.position !== position || item.id === destinos.id) await prisma.storefrontMenuItem.update({ where: { id: item.id }, data: { position } });
  }
  const destinosKids = await sorted(destinos.id);
  for (const [position, item] of destinosKids.entries()) {
    if (item.position !== position) await prisma.storefrontMenuItem.update({ where: { id: item.id }, data: { position } });
  }
  return changed;
}

export const MENU_VER_TODAS = "Ver todas las postales";
export const MENU_SERIES = "Series de 6 postales";

/// El orden de «Temas» (pedido del 2026-12-21): primero «Ver todas las postales» (la colección de
/// postales sueltas), luego las series de 6, luego «Destinos» y después los demás temas. Las dos
/// primeras salen del primer nivel del menú. No se repite.
export async function organizeTemasMenu(brandId: string): Promise<void> {
  const temas = await temasMenuRoot(brandId);
  await moveDestinosIntoTemas(brandId);
  const take = async (urls: string[], label: string, url: string) => {
    const found = await prisma.storefrontMenuItem.findFirst({ where: { brandId, url: { in: urls } }, orderBy: { createdAt: "asc" } });
    if (found) return prisma.storefrontMenuItem.update({ where: { id: found.id }, data: { label, url, parentId: temas.id } });
    return createStorefrontMenuItem(brandId, { label, url, parentId: temas.id });
  };
  const todas = await take(["/coleccion/todas-las-postales"], MENU_VER_TODAS, "/coleccion/todas-las-postales");
  // La colección de las series se llama series-de-6 (antes kits-de-6, mientras no se haya renombrado).
  const hasSeries = await prisma.brandCollection.findFirst({ where: { brandId, slug: "series-de-6" }, select: { id: true } });
  const hasOld = hasSeries ? null : await prisma.brandCollection.findFirst({ where: { brandId, slug: "kits-de-6" }, select: { id: true } });
  const series = await take(["/coleccion/series-de-6", "/coleccion/kits-de-6"], MENU_SERIES, hasOld ? "/coleccion/kits-de-6" : "/coleccion/series-de-6");
  const destinos = await prisma.storefrontMenuItem.findFirst({ where: { brandId, label: "Destinos", url: "#" } });
  const kids = await prisma.storefrontMenuItem.findMany({ where: { brandId, parentId: temas.id }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  const first = [todas.id, series.id, ...(destinos ? [destinos.id] : [])];
  const ordered = [...first, ...kids.map((k) => k.id).filter((id) => !first.includes(id))];
  for (const [position, id] of ordered.entries()) {
    await prisma.storefrontMenuItem.update({ where: { id }, data: { position } });
  }
}

/// Los destinos que salen en el menú (el resto se encuentra en «Ver todos los destinos»).
export const MENU_DESTINOS_CURADOS = ["santa-marta", "cartagena", "bogota", "medellin", "eje-cafetero", "boyaca"];

/// Menú de la reforma del 2026-12-21: arriba «Todas las postales», «Temas», «Destinos», «Series de 6
/// postales» y «Mayoristas»; «Aves» y «Animales» son un solo grupo; «Ciudades y regiones» desaparece
/// del menú (esas colecciones se encuentran en su destino); «Destinos» queda con un puñado de ciudades
/// y «Ver todos los destinos» al final. No borra páginas ni colecciones, solo ítems del menú. No se repite.
export async function organizeMenuV2(brandId: string): Promise<void> {
  const db = prisma.storefrontMenuItem;
  const temas = await temasMenuRoot(brandId);
  const destinos = await destinosMenuRoot(brandId);

  // Aves + Animales → «Aves y animales».
  const aves = await db.findFirst({ where: { brandId, label: "Aves", url: "#" } });
  const animales = await db.findFirst({ where: { brandId, label: "Animales", url: "#" } });
  if (aves && animales) {
    // Primero lo de «Aves», luego lo de «Animales», cada uno en su orden.
    const sorted = (parentId: string) => db.findMany({ where: { brandId, parentId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
    const merged = [...(await sorted(aves.id)), ...(await sorted(animales.id))];
    for (const [position, item] of merged.entries()) await db.update({ where: { id: item.id }, data: { parentId: aves.id, position } });
    await db.delete({ where: { id: animales.id } });
  }
  if (aves) await db.update({ where: { id: aves.id }, data: { label: "Aves y animales" } });
  else if (animales) await db.update({ where: { id: animales.id }, data: { label: "Aves y animales" } });

  // «Ciudades y regiones» sale del menú.
  const ciudades = await db.findFirst({ where: { brandId, label: "Ciudades y regiones", url: "#" } });
  if (ciudades) await db.delete({ where: { id: ciudades.id } });

  // «Destinos»: solo los destinos curados, y «Ver todos los destinos» al final.
  const kids = await db.findMany({ where: { brandId, parentId: destinos.id }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  const keep = new Map<string, string>();
  const drop: string[] = [];
  for (const k of kids) {
    const slug = k.url.startsWith("/destinos/") ? k.url.slice("/destinos/".length) : null;
    if (slug && MENU_DESTINOS_CURADOS.includes(slug)) keep.set(slug, k.id);
    else if (k.url !== "/destinos") drop.push(k.id);
  }
  if (drop.length > 0) await db.deleteMany({ where: { id: { in: drop } } });
  let verTodos = kids.find((k) => k.url === "/destinos");
  if (!verTodos) verTodos = await createStorefrontMenuItem(brandId, { label: "Ver todos los destinos", url: "/destinos", parentId: destinos.id });
  const orderedDest = [...MENU_DESTINOS_CURADOS.flatMap((slug) => (keep.has(slug) ? [keep.get(slug)!] : [])), verTodos.id];
  for (const [position, id] of orderedDest.entries()) await db.update({ where: { id }, data: { position } });

  // Primer nivel: Todas las postales · Temas · Destinos · Series de 6 postales · Mayoristas.
  const takeRoot = async (urls: string[], label: string) => {
    const found = await db.findFirst({ where: { brandId, url: { in: urls } }, orderBy: { createdAt: "asc" } });
    if (!found) return null;
    return db.update({ where: { id: found.id }, data: { label, parentId: null } });
  };
  const todas = await takeRoot(["/coleccion/todas-las-postales"], "Todas las postales");
  const series = await takeRoot(["/coleccion/series-de-6", "/coleccion/kits-de-6"], MENU_SERIES);
  await db.update({ where: { id: destinos.id }, data: { parentId: null } });
  const mayoristas = await db.findFirst({ where: { brandId, parentId: null, label: "Mayoristas" } });
  const top = [todas?.id, temas.id, destinos.id, series?.id, mayoristas?.id].filter((x): x is string => Boolean(x));
  const rest = (await db.findMany({ where: { brandId, parentId: null }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] })).map((r) => r.id).filter((id) => !top.includes(id));
  for (const [position, id] of [...top, ...rest].entries()) await db.update({ where: { id }, data: { position } });

  // Dentro de «Temas»: sin los dos primeros que subieron; el resto en su orden.
  const temaKids = await db.findMany({ where: { brandId, parentId: temas.id }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  for (const [position, k] of temaKids.entries()) if (k.position !== position) await db.update({ where: { id: k.id }, data: { position } });
}

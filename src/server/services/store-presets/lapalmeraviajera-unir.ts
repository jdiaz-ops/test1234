import { prisma } from "@/lib/prisma";
import { parseLpv } from "@/lib/palmera-afinidad";
import { createBrandCollection } from "@/server/services/brand-collection-service";
import { saveRedirects } from "@/server/services/storefront-redirect-service";
import { createStorefrontMenuItem } from "@/server/services/store-page-service";
import { destinosMenuRoot, temasMenuRoot } from "@/server/services/menu-destinos";

/// Colecciones que se juntan (pedido del 2026-12-21): menos entradas en el menú y en «Todas las
/// categorías». Las postales, series y surtidos pasan a la colección nueva, la vieja se borra y su
/// dirección redirige a la nueva. `target`: una colección que ya existe y recibe a las demás.
export type MergePlan = { name: string; target?: string; sources: string[] };
export const MERGE_PLANS: MergePlan[] = [
  { name: "Vírgenes de Colombia", target: "virgenes-de-colombia", sources: ["virgenes-de-colombia-ii"] },
  { name: "Aves de Colombia", sources: ["aves-de-la-sierra-nevada", "aves-emblematicas-de-colombia", "aves-del-caribe"] },
  { name: "Flores de Colombia", sources: ["orquideas-de-colombia", "flores-tropicales", "flores-de-exportacion-y-silleta", "colibri-y-su-flor"] },
  { name: "Árboles y palmas de Colombia", sources: ["palmas-de-colombia", "arboles-emblematicos"] },
  { name: "Frutas, café y cacao", sources: ["frutas-tropicales", "cafe-y-cacao"] },
  { name: "Mar y aguas de Colombia", sources: ["arrecifes-y-vida-marina", "aguas-dulces"] },
  { name: "Pueblos de Colombia", sources: ["pueblos-i-boyaca-y-santander", "pueblos-ii-antioquia-y-eje-cafetero"] },
  { name: "Puertas y ventanas de Colombia", sources: ["puertas-y-ventanas-i-caribe", "puertas-y-ventanas-ii-andes"] },
];

/// Junta las colecciones del plan. Se puede repetir: lo que ya no existe se salta.
export async function mergeStoreCollections(brandId: string, plans: MergePlan[] = MERGE_PLANS): Promise<{ merged: number; moved: number }> {
  let merged = 0;
  let moved = 0;
  for (const plan of plans) {
    const sources = await prisma.brandCollection.findMany({ where: { brandId, slug: { in: plan.sources } }, orderBy: { position: "asc" } });
    if (sources.length === 0) continue;
    const ordered = plan.sources.flatMap((slug) => sources.filter((s) => s.slug === slug));
    let target = plan.target
      ? await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug: plan.target } } })
      : await prisma.brandCollection.findFirst({ where: { brandId, name: plan.name } });
    if (!target) {
      target = await createBrandCollection(brandId, { name: plan.name });
      // Va donde estaba la primera de las que junta.
      await prisma.brandCollection.update({ where: { id: target.id }, data: { position: ordered[0].position } });
    }
    let next = await prisma.productBrandCollection.count({ where: { collectionId: target.id } });
    for (const source of ordered) {
      const rows = await prisma.productBrandCollection.findMany({ where: { collectionId: source.id }, orderBy: { position: "asc" } });
      for (const row of rows) {
        const already = await prisma.productBrandCollection.findFirst({ where: { collectionId: target.id, productId: row.productId }, select: { id: true } });
        if (!already) {
          await prisma.productBrandCollection.create({ data: { productId: row.productId, collectionId: target.id, position: next++ } });
          moved++;
        }
      }
      if (!target.imageUrl && source.imageUrl) target = await prisma.brandCollection.update({ where: { id: target.id }, data: { imageUrl: source.imageUrl } });
    }
    await saveRedirects(brandId, ordered.map((s) => ({ fromPath: `/collections/${s.slug}`, toPath: `/coleccion/${target!.slug}` })));
    await prisma.brandCollection.deleteMany({ where: { id: { in: ordered.map((s) => s.id) } } });
    merged++;
  }
  return { merged, moved };
}

/// El menú después de juntar: Religiosas con una sola «Vírgenes de Colombia»; «Aves y animales» con
/// «Aves de Colombia» primero (y las mariposas); «Naturaleza» con flores, árboles y palmas, frutas y
/// café, y mar y aguas; y «Pueblos y puertas» pasa a «Destinos». Solo toca ítems del menú. No se repite.
export async function organizeMenuV3(brandId: string): Promise<void> {
  const db = prisma.storefrontMenuItem;
  const temas = await temasMenuRoot(brandId);
  const destinos = await destinosMenuRoot(brandId);
  const slugOf = async (name: string) => (await prisma.brandCollection.findFirst({ where: { brandId, name }, select: { slug: true } }))?.slug ?? null;
  const group = (label: string) => db.findFirst({ where: { brandId, label, url: "#", parentId: temas.id } });
  const sources = MERGE_PLANS.flatMap((p) => p.sources);
  // Fuera del menú lo que ya no existe como colección.
  await db.deleteMany({ where: { brandId, url: { in: sources.map((s) => `/coleccion/${s}`) } } });

  const place = async (parentId: string, entries: { name: string; slug?: string | null }[]) => {
    let position = 0;
    for (const e of entries) {
      const slug = e.slug ?? (await slugOf(e.name));
      if (!slug) continue;
      const url = `/coleccion/${slug}`;
      let item = await db.findFirst({ where: { brandId, url } });
      if (item) item = await db.update({ where: { id: item.id }, data: { parentId, label: e.name, position } });
      else item = await createStorefrontMenuItem(brandId, { label: e.name, url, parentId });
      await db.update({ where: { id: item.id }, data: { position: position++ } });
    }
  };

  const aves = await group("Aves y animales");
  if (aves) {
    const rest = await db.findMany({ where: { brandId, parentId: aves.id }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
    const mariposas = await slugOf("Mariposas de Colombia");
    const fixed = ["Aves de Colombia"];
    const tail = rest.filter((r) => !fixed.includes(r.label) && !(mariposas && r.url === `/coleccion/${mariposas}`));
    await place(aves.id, [{ name: "Aves de Colombia" }, ...tail.map((t) => ({ name: t.label, slug: t.url.replace("/coleccion/", "") })), { name: "Mariposas de Colombia" }]);
  }
  const naturaleza = await group("Naturaleza");
  if (naturaleza) await place(naturaleza.id, [{ name: "Flores de Colombia" }, { name: "Árboles y palmas de Colombia" }, { name: "Frutas, café y cacao" }, { name: "Mar y aguas de Colombia" }]);

  const pueblos = await group("Pueblos y puertas");
  const destKids = await db.findMany({ where: { brandId, parentId: destinos.id, NOT: { url: "/destinos" } }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  // «Pueblos de Colombia» y «Puertas y ventanas de Colombia» cuelgan de «Destinos», antes de «Ver todos».
  const base = destKids.length;
  for (const [i, name] of ["Pueblos de Colombia", "Puertas y ventanas de Colombia"].entries()) {
    const slug = await slugOf(name);
    if (!slug) continue;
    const url = `/coleccion/${slug}`;
    const existing = await db.findFirst({ where: { brandId, url } });
    if (existing) await db.update({ where: { id: existing.id }, data: { parentId: destinos.id, label: name, position: base + i } });
    else await createStorefrontMenuItem(brandId, { label: name, url, parentId: destinos.id });
  }
  const kids = await db.findMany({ where: { brandId, parentId: destinos.id }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  const ordered = [...kids.filter((k) => k.url !== "/destinos"), ...kids.filter((k) => k.url === "/destinos")];
  for (const [position, k] of ordered.entries()) if (k.position !== position) await db.update({ where: { id: k.id }, data: { position } });
  if (pueblos) await db.delete({ where: { id: pueblos.id } });

  // Religiosas: lo que quedó, en su orden.
  const religiosas = await group("Religiosas");
  if (religiosas) {
    const kidsR = await db.findMany({ where: { brandId, parentId: religiosas.id }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
    for (const [position, k] of kidsR.entries()) if (k.position !== position) await db.update({ where: { id: k.id }, data: { position } });
  }
}

/// Colecciones «de todo» para los «Ver todo…» del menú (pedido del 2026-12-21): reúnen las postales,
/// series y surtidos de varias colecciones SIN quitárselas. No salen en «Todas las categorías».
export type GroupPlan = { name: string; sources: string[] };
export const GROUP_PLANS: GroupPlan[] = [
  { name: "Todo lo religioso", sources: ["Vírgenes de Colombia", "Santuarios e iglesias", "Santuarios e iglesias I", "Iglesias de Cartagena", "Mompox, Tunja y Boyacá", "Templos de Bogotá", "Navidad", "Objetos de devoción"] },
  { name: "Todas las aves y animales", sources: ["Aves de Colombia", "Mamíferos de Colombia", "Reptiles y anfibios de Colombia", "Vida de agua dulce y mar de Colombia", "Mariposas de Colombia"] },
  {
    name: "Toda la naturaleza",
    sources: ["Aves de Colombia", "Mamíferos de Colombia", "Reptiles y anfibios de Colombia", "Vida de agua dulce y mar de Colombia", "Mariposas de Colombia", "Flores de Colombia", "Árboles y palmas de Colombia", "Frutas, café y cacao", "Mar y aguas de Colombia"],
  },
];

export async function groupStoreCollections(brandId: string, plans: GroupPlan[] = GROUP_PLANS): Promise<{ created: number; added: number }> {
  let created = 0;
  let added = 0;
  for (const plan of plans) {
    const sources = await prisma.brandCollection.findMany({ where: { brandId, name: { in: plan.sources } } });
    if (sources.length === 0) continue;
    let target = await prisma.brandCollection.findFirst({ where: { brandId, name: plan.name } });
    if (!target) {
      target = await createBrandCollection(brandId, { name: plan.name });
      created++;
    }
    if (target.showInCategories || !target.imageUrl) {
      const image = sources.find((s) => s.imageUrl)?.imageUrl ?? null;
      target = await prisma.brandCollection.update({ where: { id: target.id }, data: { showInCategories: false, ...(target.imageUrl || !image ? {} : { imageUrl: image }) } });
    }
    let next = await prisma.productBrandCollection.count({ where: { collectionId: target.id } });
    const have = new Set((await prisma.productBrandCollection.findMany({ where: { collectionId: target.id }, select: { productId: true } })).map((r) => r.productId));
    for (const source of plan.sources.flatMap((n) => sources.filter((s) => s.name === n))) {
      // Solo postales sueltas (como «Todas las postales»): las series y los surtidos tienen su propia colección.
      const rows = await prisma.productBrandCollection.findMany({ where: { collectionId: source.id }, orderBy: { position: "asc" }, include: { product: { select: { externalId: true } } } });
      for (const row of rows) {
        if (parseLpv(row.product.externalId)?.kind !== "postal") continue;
        if (have.has(row.productId)) continue;
        have.add(row.productId);
        await prisma.productBrandCollection.create({ data: { productId: row.productId, collectionId: target.id, position: next++ } });
        added++;
      }
    }
  }
  return { created, added };
}

/// Menú en orden alfabético con «Ver todo…» primero en cada submenú (pedido del 2026-12-21). «Aves y
/// animales» pasa dentro de «Naturaleza» (el menú llega a tres niveles: sus colecciones van sueltas).
/// «Destinos» lleva «Ver todos los destinos» de primero. No se repite.
export async function organizeMenuV4(brandId: string): Promise<void> {
  const db = prisma.storefrontMenuItem;
  const temas = await temasMenuRoot(brandId);
  const destinos = await destinosMenuRoot(brandId);
  const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, "es", { sensitivity: "base" });
  const kidsOf = (parentId: string) => db.findMany({ where: { brandId, parentId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  const slugOf = async (name: string) => (await prisma.brandCollection.findFirst({ where: { brandId, name }, select: { slug: true } }))?.slug ?? null;
  const setOrder = async (ids: string[]) => {
    for (const [position, id] of ids.entries()) await db.update({ where: { id }, data: { position } });
  };
  /// Pone «Ver todo…» (si la colección existe) primero y el resto por orden alfabético.
  const arrange = async (parentId: string, verTodo: { label: string; name: string }[]) => {
    const heads: string[] = [];
    for (const v of verTodo) {
      const slug = await slugOf(v.name);
      if (!slug) continue;
      const url = `/coleccion/${slug}`;
      let item = await db.findFirst({ where: { brandId, url } });
      if (item) item = await db.update({ where: { id: item.id }, data: { parentId, label: v.label } });
      else item = await createStorefrontMenuItem(brandId, { label: v.label, url, parentId });
      heads.push(item.id);
    }
    const rest = (await kidsOf(parentId)).filter((k) => !heads.includes(k.id));
    const verTodos = rest.filter((k) => k.url === "/destinos");
    await setOrder([...heads, ...verTodos.map((k) => k.id), ...rest.filter((k) => k.url !== "/destinos").sort(byLabel).map((k) => k.id)]);
  };

  // «Aves y animales» entra a «Naturaleza» (sus colecciones, sueltas).
  const group = (label: string) => db.findFirst({ where: { brandId, label, url: "#", parentId: temas.id } });
  const naturaleza = await group("Naturaleza");
  const aves = await group("Aves y animales");
  if (naturaleza) {
    if (aves) {
      await db.updateMany({ where: { parentId: aves.id }, data: { parentId: naturaleza.id } });
      await db.delete({ where: { id: aves.id } });
    }
    await arrange(naturaleza.id, [
      { label: "Ver toda la naturaleza", name: "Toda la naturaleza" },
      { label: "Ver todas las aves y animales", name: "Todas las aves y animales" },
    ]);
  }
  const religiosas = await group("Religiosas");
  if (religiosas) await arrange(religiosas.id, [{ label: "Ver todo lo religioso", name: "Todo lo religioso" }]);
  await arrange(destinos.id, []);

  // «Temas»: sus submenús en orden alfabético.
  const temaKids = await kidsOf(temas.id);
  await setOrder(temaKids.sort(byLabel).map((k) => k.id));
}

/// Las cuatro colecciones de iglesias pasan a una sola (pedido del 2026-12-21).
export const MERGE_PLANS_IGLESIAS: MergePlan[] = [
  { name: "Santuarios e iglesias", sources: ["santuarios-e-iglesias-i", "iglesias-de-cartagena", "mompox-tunja-y-boyaca", "templos-de-bogota"] },
];

/// Menú después de juntar las iglesias: fuera las cuatro, y «Santuarios e iglesias» dentro de «Religiosas».
export async function organizeMenuIglesias(brandId: string): Promise<void> {
  const db = prisma.storefrontMenuItem;
  const temas = await temasMenuRoot(brandId);
  const religiosas = await db.findFirst({ where: { brandId, label: "Religiosas", url: "#", parentId: temas.id } });
  const plan = MERGE_PLANS_IGLESIAS[0];
  await db.deleteMany({ where: { brandId, url: { in: plan.sources.map((s) => `/coleccion/${s}`) } } });
  const target = await prisma.brandCollection.findFirst({ where: { brandId, name: plan.name }, select: { slug: true } });
  if (!religiosas || !target) return;
  const url = `/coleccion/${target.slug}`;
  const existing = await db.findFirst({ where: { brandId, url } });
  if (existing) await db.update({ where: { id: existing.id }, data: { parentId: religiosas.id, label: plan.name } });
  else await createStorefrontMenuItem(brandId, { label: plan.name, url, parentId: religiosas.id });
}

/// Menú sin «Temas» (pedido del 2026-12-21): Destinos, Naturaleza y Religiosas suben al primer nivel,
/// con nombres cortos y sin «de Colombia»; cada submenú con «Ver todo…» primero y en orden alfabético.
/// Primer nivel: Todas las postales · Destinos · Naturaleza · Religiosas · Series de 6 postales · Mayoristas.
export async function organizeMenuV5(brandId: string): Promise<void> {
  const db = prisma.storefrontMenuItem;
  const temas = await db.findFirst({ where: { brandId, label: "Temas", url: "#", parentId: null } });
  const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, "es", { sensitivity: "base" });
  const short = (label: string) => label.replace(/\s+de Colombia$/i, "");
  const group = async (label: string) =>
    (await db.findFirst({ where: { brandId, label, url: "#", parentId: null } })) ?? (temas ? await db.findFirst({ where: { brandId, label, url: "#", parentId: temas.id } }) : null);
  const groups = [await group("Destinos"), await group("Naturaleza"), await group("Religiosas")];
  for (const g of groups) {
    if (!g) continue;
    await db.update({ where: { id: g.id }, data: { parentId: null } });
    const kids = await db.findMany({ where: { brandId, parentId: g.id }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
    const heads = kids.filter((k) => /^Ver (todo|toda|todos|todas)\b/i.test(k.label));
    const rest = kids.filter((k) => !heads.includes(k));
    const ordered = [
      ...heads.sort((a, b) => (a.url === "/destinos" ? 0 : 1) - (b.url === "/destinos" ? 0 : 1)),
      ...rest.map((k) => ({ ...k, label: short(k.label) })).sort(byLabel),
    ];
    for (const [position, k] of ordered.entries()) await db.update({ where: { id: k.id }, data: { label: heads.some((h) => h.id === k.id) ? k.label : short(k.label), position } });
  }
  if (temas) await db.delete({ where: { id: temas.id } }); // ya sin hijos
  const take = async (urls: string[], label: string) => {
    const found = await db.findFirst({ where: { brandId, url: { in: urls } }, orderBy: { createdAt: "asc" } });
    return found ? db.update({ where: { id: found.id }, data: { label, parentId: null } }) : null;
  };
  const todas = await take(["/coleccion/todas-las-postales"], "Todas las postales");
  const series = await take(["/coleccion/series-de-6", "/coleccion/kits-de-6"], "Series de 6 postales");
  const mayoristas = await db.findFirst({ where: { brandId, parentId: null, label: "Mayoristas" } });
  const top = [todas?.id, groups[0]?.id, groups[1]?.id, groups[2]?.id, series?.id, mayoristas?.id].filter((x): x is string => Boolean(x));
  const rest = (await db.findMany({ where: { brandId, parentId: null }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] })).map((r) => r.id).filter((id) => !top.includes(id));
  for (const [position, id] of [...top, ...rest].entries()) await db.update({ where: { id }, data: { position } });
}

/// Las colecciones «Todo lo religioso», «Todas las aves y animales» y «Toda la naturaleza» llevan solo
/// postales sueltas (arregla las que ya se habían armado con series). No se repite. Devuelve cuántas quitó.
export async function applyPalmeraTodoSoloPostales(brandId: string): Promise<number> {
  const collections = await prisma.brandCollection.findMany({ where: { brandId, name: { in: GROUP_PLANS.map((p) => p.name) } }, select: { id: true } });
  if (collections.length === 0) return 0;
  const rows = await prisma.productBrandCollection.findMany({ where: { collectionId: { in: collections.map((c) => c.id) } }, include: { product: { select: { externalId: true } } } });
  const drop = rows.filter((r) => parseLpv(r.product.externalId)?.kind !== "postal").map((r) => r.id);
  if (drop.length > 0) await prisma.productBrandCollection.deleteMany({ where: { id: { in: drop } } });
  return drop.length;
}

/// Menú de «Naturaleza» (pedido del 2026-12-22): «Aves y animales» vuelve a ser un submenú dentro de
/// «Naturaleza» (sin «Temas» ya caben los tres niveles), con «Ver todas las aves y animales» primero.
/// Naturaleza: «Ver toda la naturaleza», y luego en orden alfabético: Árboles y palmas, Aves y animales ›,
/// Flores, Frutas café y cacao, Mar y aguas. No se repite.
export async function organizeMenuV6(brandId: string): Promise<void> {
  const db = prisma.storefrontMenuItem;
  const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, "es", { sensitivity: "base" });
  const naturaleza = await db.findFirst({ where: { brandId, label: "Naturaleza", url: "#", parentId: null } });
  if (!naturaleza) return;
  const animalNames = ["Aves de Colombia", "Mamíferos de Colombia", "Mariposas de Colombia", "Reptiles y anfibios de Colombia", "Vida de agua dulce y mar de Colombia", "Todas las aves y animales"];
  const animals = await prisma.brandCollection.findMany({ where: { brandId, name: { in: animalNames } }, select: { slug: true } });
  const animalUrls = animals.map((a) => `/coleccion/${a.slug}`);
  let group = await db.findFirst({ where: { brandId, label: "Aves y animales", url: "#", parentId: naturaleza.id } });
  if (!group) group = await createStorefrontMenuItem(brandId, { label: "Aves y animales", url: "#", parentId: naturaleza.id });
  const kids = await db.findMany({ where: { brandId, parentId: naturaleza.id } });
  const moving = kids.filter((k) => animalUrls.includes(k.url));
  for (const m of moving) await db.update({ where: { id: m.id }, data: { parentId: group.id } });

  const inGroup = await db.findMany({ where: { brandId, parentId: group.id } });
  const head = inGroup.filter((k) => /^Ver todas?\b/i.test(k.label));
  const rest = inGroup.filter((k) => !head.includes(k)).sort(byLabel);
  for (const [position, k] of [...head, ...rest].entries()) await db.update({ where: { id: k.id }, data: { position } });

  const top = await db.findMany({ where: { brandId, parentId: naturaleza.id } });
  const topHead = top.filter((k) => /^Ver toda\b/i.test(k.label));
  const topRest = top.filter((k) => !topHead.includes(k)).sort(byLabel);
  for (const [position, k] of [...topHead, ...topRest].entries()) await db.update({ where: { id: k.id }, data: { position } });
}

/// 2026-12-22: «Aves y animales» deja de ser un submenú dentro de «Naturaleza»: queda como un solo enlace a
/// «Ver todas las aves y animales» (las aves, mamíferos, etc. se escogen con los filtros de esa colección).
/// No se repite. Devuelve "later" si el menú todavía no está armado.
export async function applyPalmeraAvesSinSubmenu(brandId: string): Promise<"done" | "later"> {
  const db = prisma.storefrontMenuItem;
  const naturaleza = await db.findFirst({ where: { brandId, label: "Naturaleza", url: "#", parentId: null } });
  if (!naturaleza) return "later";
  const group = await db.findFirst({ where: { brandId, label: "Aves y animales", parentId: naturaleza.id } });
  if (!group) return "done";
  const kids = await db.findMany({ where: { brandId, parentId: group.id } });
  const head = kids.find((k) => /^Ver todas?\b/i.test(k.label) && k.url !== "#");
  if (kids.length > 0 && !head) return "later";
  if (head) await db.update({ where: { id: group.id }, data: { url: head.url } });
  await db.deleteMany({ where: { brandId, parentId: group.id } });
  return "done";
}

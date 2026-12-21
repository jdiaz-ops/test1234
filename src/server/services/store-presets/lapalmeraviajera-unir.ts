import { prisma } from "@/lib/prisma";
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

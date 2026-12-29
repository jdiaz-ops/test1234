import { prisma } from "@/lib/prisma";
import { REVIEWS_ENABLED } from "@/lib/features";
import { sendMarketingEmail } from "@/lib/email";
import { publicStoreUrl } from "@/lib/store-url";
import { unsubscribeToken } from "@/lib/marketing-identity";
import { applyOverride, copyFor, marketingHtml, PALMERA_PALETTE, FLOW_LABEL, type EmailProduct, type FlowKey } from "@/lib/marketing-email";
import { marketingFrameFor } from "@/server/services/marketing-frame-service";
import { getFreeShippingThreshold } from "@/server/services/shipping-zone-service";

/// Marketing automático de la tienda (2026-12-20): qué mira cada persona que
/// dejó su correo y los correos que salen solos a partir de eso. Todo nace
/// apagado (StoreMarketingSetting.enabled) hasta que el correo esté
/// configurado. Máximo un correo cada 5 días por persona (carrito abandonado y
/// bienvenida, uno por día), y nunca a quien se dio de baja.

const DAY = 86_400_000;
const HOUR = 3_600_000;
const GENERIC_COLLECTIONS = new Set(["todas-las-postales", "series-de-6", "kits-de-6", "mayoristas"]);
const MAX_PER_FLOW_PER_RUN = 40;

export const SETTING_KEYS = ["welcome", "abandonedCart", "browse", "postPurchase", "repurchase", "reviewRequest", "wholesale"] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];
export const FLOW_SETTING: Record<FlowKey, SettingKey> = {
  bienvenida: "welcome",
  "carrito-abandonado": "abandonedCart",
  "miro-y-no-compro": "browse",
  "compra-sugerencia": "postPurchase",
  recompra: "repurchase",
  resena: "reviewRequest",
  mayoristas: "wholesale",
};

export async function getMarketingSetting(brandId: string) {
  return (
    (await prisma.storeMarketingSetting.findUnique({ where: { brandId } })) ?? {
      brandId, enabled: false, welcome: true, abandonedCart: true, browse: true, postPurchase: true, repurchase: true, reviewRequest: true, wholesale: true,
    }
  );
}

export async function saveMarketingSetting(brandId: string, data: Partial<Record<SettingKey | "enabled", boolean>>) {
  const clean: Record<string, boolean> = {};
  for (const key of ["enabled", ...SETTING_KEYS] as const) if (typeof data[key] === "boolean") clean[key] = data[key] as boolean;
  return prisma.storeMarketingSetting.upsert({ where: { brandId }, create: { brandId, ...clean }, update: clean });
}

/// «/coleccion/aves» o «/serie-de-6-postales-…» → qué es y cómo se llama.
async function resolvePath(brandId: string, rawPath: string): Promise<{ kind: "coleccion" | "producto"; key: string; label: string; collection?: { key: string; label: string } } | null> {
  const path = rawPath.split(/[?#]/)[0].replace(/\/+$/, "");
  const col = /^\/coleccion\/([a-z0-9-]+)$/.exec(path);
  if (col) {
    const c = await prisma.brandCollection.findUnique({ where: { brandId_slug: { brandId, slug: col[1] } }, select: { slug: true, name: true } });
    return c ? { kind: "coleccion", key: c.slug, label: c.name } : null;
  }
  const prod = /^\/([a-z0-9-]+)$/.exec(path);
  if (!prod || ["carrito", "checkout", "coleccion", "pedido"].includes(prod[1])) return null;
  const p = await prisma.product.findFirst({
    where: { brandId, slug: prod[1], status: "ACTIVE" },
    select: { slug: true, name: true, brandCollections: { select: { collection: { select: { slug: true, name: true } } } } },
  });
  if (!p?.slug) return null;
  const main = p.brandCollections.map((c) => c.collection).find((c) => !GENERIC_COLLECTIONS.has(c.slug));
  const wholesale = p.brandCollections.map((c) => c.collection).find((c) => c.slug === "mayoristas");
  const collection = main ?? wholesale;
  return { kind: "producto", key: p.slug, label: p.name, ...(collection ? { collection: { key: collection.slug, label: collection.name } } : {}) };
}

/// Guarda lo que miró una persona suscrita (solo si aceptó recibir novedades).
export async function recordInterest(brandId: string, email: string, path: string): Promise<boolean> {
  const customer = await prisma.storeCustomer.findUnique({ where: { brandId_email: { brandId, email } }, select: { emailSubscribed: true } });
  if (!customer?.emailSubscribed) return false;
  const found = await resolvePath(brandId, path);
  if (!found) return false;
  const now = new Date();
  const bump = (kind: string, key: string, label: string) =>
    prisma.storeInterest.upsert({
      where: { brandId_email_kind_key: { brandId, email, kind, key } },
      create: { brandId, email, kind, key, label, lastSeenAt: now },
      update: { count: { increment: 1 }, lastSeenAt: now, label },
    });
  await bump(found.kind, found.key, found.label);
  // Mirar un producto también cuenta como interés en su colección.
  if (found.kind === "producto" && found.collection) await bump("coleccion", found.collection.key, found.collection.label);
  return true;
}

type BrandInfo = { id: string; companyName: string; logoUrl: string | null; storefrontSlug: string | null; customDomain: string | null; customDomainActiveAt: Date | null };

export const productSelect = { name: true, slug: true, imageUrl: true, price: true, compareAtPrice: true } as const;
export function toEmailProduct(p: { name: string; slug: string | null; imageUrl: string | null; price: unknown; compareAtPrice: unknown }, storeUrl: string): EmailProduct {
  return { name: p.name, url: `${storeUrl}/${p.slug ?? ""}`, imageUrl: p.imageUrl, price: Number(p.price), compareAtPrice: p.compareAtPrice == null ? null : Number(p.compareAtPrice) };
}

async function productsOfCollection(brandId: string, collectionSlug: string, storeUrl: string, take = 4): Promise<EmailProduct[]> {
  const rows = await prisma.productBrandCollection.findMany({
    where: { collection: { brandId, slug: collectionSlug }, product: { status: "ACTIVE", available: true } },
    orderBy: { position: "asc" },
    take,
    select: { product: { select: productSelect } },
  });
  return rows.map((r) => toEmailProduct(r.product, storeUrl));
}

export type DeliveryResult = "sent" | "failed" | "skipped";

/// Aplica las reglas (suscrito, sin repetir, tope por persona) y manda un correo.
export async function deliver(
  brand: BrandInfo,
  email: string,
  flow: FlowKey,
  dedupeKey: string,
  build: (ctx: { storeUrl: string; firstName: string | null; code: string | null; freeShippingFrom: number | null }) => Promise<{ products: EmailProduct[]; ctaUrl: string; topic?: string | null; code?: string | null } | null>,
  options: { now?: Date; code?: string | null } = {},
): Promise<DeliveryResult> {
  const now = options.now ?? new Date();
  const storeUrl = publicStoreUrl(brand);
  if (!storeUrl) return "skipped";
  const customer = await prisma.storeCustomer.findUnique({ where: { brandId_email: { brandId: brand.id, email } }, select: { emailSubscribed: true, name: true } });
  if (!customer?.emailSubscribed) return "skipped";

  const previous = await prisma.marketingSend.findUnique({ where: { brandId_email_dedupeKey: { brandId: brand.id, email, dedupeKey } } });
  if (previous && (previous.status === "SENT" || previous.createdAt.getTime() > now.getTime() - DAY)) return "skipped";

  // Tope: un correo cada 5 días (uno por día para bienvenida y carrito).
  const capDays = flow === "bienvenida" || flow === "carrito-abandonado" ? 1 : 5;
  const recent = await prisma.marketingSend.count({ where: { brandId: brand.id, email, status: "SENT", createdAt: { gt: new Date(now.getTime() - capDays * DAY) } } });
  if (recent > 0) return "skipped";

  const firstName = customer.name?.trim().split(/\s+/)[0] || null;
  const freeShippingFrom = await getFreeShippingThreshold(brand.id);
  const built = await build({ storeUrl, firstName, code: options.code ?? null, freeShippingFrom });
  if (!built) return "skipped";

  const palmera = brand.storefrontSlug === "lapalmeraviajera";
  const code = built.code ?? options.code ?? null;
  const override = await prisma.marketingTemplate.findUnique({ where: { brandId_flowKey: { brandId: brand.id, flowKey: flow } } });
  const copy = applyOverride(copyFor(flow, { brandName: brand.companyName, palmera, firstName, code, freeShippingFrom, topic: built.topic ?? null }), override, { firstName, code, topic: built.topic ?? null, freeShippingFrom });
  const unsubscribeUrl = `${storeUrl}/api/tienda/${brand.storefrontSlug}/baja?e=${encodeURIComponent(email)}&t=${unsubscribeToken(brand.id, email)}`;
  const html = marketingHtml({ brandName: brand.companyName, logoUrl: brand.logoUrl, copy, products: built.products, ctaUrl: built.ctaUrl, unsubscribeUrl, palette: palmera ? PALMERA_PALETTE : undefined, frame: await marketingFrameFor(brand, storeUrl) });
  const result = await sendMarketingEmail(email, copy.subject, html, brand.companyName, unsubscribeUrl);
  const status = result.ok ? "SENT" : "FAILED";
  const error = result.ok ? null : result.error.slice(0, 300);
  await prisma.marketingSend.upsert({
    where: { brandId_email_dedupeKey: { brandId: brand.id, email, dedupeKey } },
    create: { brandId: brand.id, email, flowKey: flow, dedupeKey, status, error, createdAt: now },
    update: { status, error, createdAt: now },
  });
  return result.ok ? "sent" : "failed";
}

type Counts = Record<DeliveryResult, number>;
const empty = (): Counts => ({ sent: 0, failed: 0, skipped: 0 });

async function brandsToRun(brandId?: string): Promise<BrandInfo[]> {
  const settings = await prisma.storeMarketingSetting.findMany({ where: { enabled: true, ...(brandId ? { brandId } : {}) }, select: { brandId: true } });
  if (settings.length === 0) return [];
  return prisma.brandProfile.findMany({
    where: { id: { in: settings.map((s) => s.brandId) }, storefrontSlug: { not: null } },
    select: { id: true, companyName: true, logoUrl: true, storefrontSlug: true, customDomain: true, customDomainActiveAt: true },
  });
}

/// Correo de bienvenida (se llama al suscribirse). Lleva el código de primera compra, si hay.
export async function sendWelcome(brandId: string, email: string, code: string | null): Promise<DeliveryResult> {
  const setting = await getMarketingSetting(brandId);
  if (!setting.enabled || !setting.welcome) return "skipped";
  const [brand] = await brandsToRun(brandId);
  if (!brand) return "skipped";
  return deliver(brand, email, "bienvenida", "bienvenida", async ({ storeUrl }) => ({ products: [], ctaUrl: storeUrl, code }), { code }).catch((err) => {
    console.error("[marketing] bienvenida:", err);
    return "failed" as const;
  });
}

/// Corre todos los flujos de las tiendas que lo tienen prendido. Lo llama el cron diario.
export async function runMarketingFlows(options: { brandId?: string; now?: Date } = {}): Promise<Record<string, Counts>> {
  const now = options.now ?? new Date();
  const totals: Record<string, Counts> = {};
  for (const brand of await brandsToRun(options.brandId)) {
    const setting = await getMarketingSetting(brand.id);
    const run = async (flow: FlowKey, fn: (brand: BrandInfo, now: Date) => Promise<Counts>) => {
      if (!setting[FLOW_SETTING[flow]]) return;
      try {
        const counts = await fn(brand, now);
        const t = (totals[flow] ??= empty());
        t.sent += counts.sent; t.failed += counts.failed; t.skipped += counts.skipped;
      } catch (err) {
        console.error(`[marketing] ${flow}:`, err);
      }
    };
    await run("carrito-abandonado", abandonedCart);
    await run("miro-y-no-compro", browsed);
    await run("compra-sugerencia", postPurchase);
    await run("recompra", repurchase);
    if (REVIEWS_ENABLED) await run("resena", reviewRequest);
    await run("mayoristas", wholesaleInterest);
  }
  return totals;
}

const tally = (counts: Counts, r: DeliveryResult) => void (counts[r] += 1);
const hasPaidSince = (brandId: string, email: string, since: Date) =>
  prisma.storeOrder.count({ where: { brandId, buyerEmail: { equals: email, mode: "insensitive" }, status: "PAID", paidAt: { gt: since } } }).then((n) => n > 0);

/// Pedidos que se empezaron (checkout) y no se pagaron: entre 2 horas y 3 días.
async function abandonedCart(brand: BrandInfo, now: Date): Promise<Counts> {
  const counts = empty();
  const orders = await prisma.storeOrder.findMany({
    where: { brandId: brand.id, status: "PENDING", createdAt: { gt: new Date(now.getTime() - 3 * DAY), lt: new Date(now.getTime() - 2 * HOUR) } },
    orderBy: { createdAt: "asc" },
    take: MAX_PER_FLOW_PER_RUN,
    select: { id: true, buyerEmail: true, createdAt: true, items: { select: { product: { select: productSelect } } } },
  });
  for (const order of orders) {
    const email = order.buyerEmail.toLowerCase();
    if (await hasPaidSince(brand.id, email, order.createdAt)) continue;
    const r = await deliver(brand, email, "carrito-abandonado", `carrito:${order.id}`, async ({ storeUrl }) => {
      const products = order.items.map((i) => i.product).filter((p): p is NonNullable<typeof p> => Boolean(p)).slice(0, 4).map((p) => toEmailProduct(p, storeUrl));
      return products.length ? { products, ctaUrl: products[0].url } : null;
    }, { now });
    tally(counts, r);
  }
  return counts;
}

/// Quien miró una colección 2 veces o más (entre 3 horas y 7 días atrás) y no compró.
async function browsed(brand: BrandInfo, now: Date): Promise<Counts> {
  const counts = empty();
  const rows = await prisma.storeInterest.findMany({
    where: { brandId: brand.id, kind: "coleccion", count: { gte: 2 }, key: { notIn: ["mayoristas"] }, lastSeenAt: { gt: new Date(now.getTime() - 7 * DAY), lt: new Date(now.getTime() - 3 * HOUR) } },
    orderBy: [{ count: "desc" }, { lastSeenAt: "desc" }],
    take: MAX_PER_FLOW_PER_RUN * 3,
  });
  const done = new Set<string>();
  for (const row of rows) {
    if (done.has(row.email) || counts.sent + counts.failed >= MAX_PER_FLOW_PER_RUN) continue;
    if (await hasPaidSince(brand.id, row.email, row.lastSeenAt)) continue;
    const period = Math.floor(now.getTime() / (14 * DAY));
    const r = await deliver(brand, row.email, "miro-y-no-compro", `miro:${row.key}:${period}`, async ({ storeUrl }) => {
      const products = await productsOfCollection(brand.id, row.key, storeUrl);
      return products.length ? { products, ctaUrl: `${storeUrl}/coleccion/${row.key}`, topic: row.label } : null;
    }, { now });
    if (r !== "skipped") done.add(row.email);
    tally(counts, r);
  }
  return counts;
}

/// Compras pagadas hace 7 a 30 días: otra colección del mismo estilo.
async function postPurchase(brand: BrandInfo, now: Date): Promise<Counts> {
  const counts = empty();
  const orders = await prisma.storeOrder.findMany({
    where: { brandId: brand.id, status: "PAID", paidAt: { gt: new Date(now.getTime() - 30 * DAY), lt: new Date(now.getTime() - 7 * DAY) } },
    orderBy: { paidAt: "asc" },
    take: MAX_PER_FLOW_PER_RUN,
    select: { id: true, buyerEmail: true, items: { select: { productId: true, product: { select: { attributes: true, brandCollections: { select: { collection: { select: { slug: true } } } } } } } } },
  });
  for (const order of orders) {
    const bought = new Set(order.items.map((i) => i.productId).filter((x): x is string => Boolean(x)));
    const boughtCollections = new Set(order.items.flatMap((i) => i.product?.brandCollections.map((c) => c.collection.slug) ?? []));
    const style = order.items.map((i) => (i.product?.attributes as Record<string, unknown> | null)?.Estilo).find((s): s is string => typeof s === "string");
    const r = await deliver(brand, order.buyerEmail.toLowerCase(), "compra-sugerencia", `compra:${order.id}`, async ({ storeUrl }) => {
      const candidates = await prisma.product.findMany({
        where: { brandId: brand.id, status: "ACTIVE", available: true, id: { notIn: [...bought] }, brandCollections: { none: { collection: { slug: { in: [...boughtCollections].filter((s) => !GENERIC_COLLECTIONS.has(s)) } } } }, NOT: { brandCollections: { some: { collection: { slug: "mayoristas" } } } }, ...(style ? { attributes: { path: ["Estilo"], equals: style } } : {}) },
        orderBy: { createdAt: "desc" },
        take: 4,
        select: productSelect,
      });
      const products = candidates.map((p) => toEmailProduct(p, storeUrl));
      return products.length ? { products, ctaUrl: products[0].url } : null;
    }, { now });
    tally(counts, r);
  }
  return counts;
}

/// Última compra hace 30 a 45 días: novedades.
async function repurchase(brand: BrandInfo, now: Date): Promise<Counts> {
  const counts = empty();
  const orders = await prisma.storeOrder.findMany({
    where: { brandId: brand.id, status: "PAID", paidAt: { gt: new Date(now.getTime() - 45 * DAY), lt: new Date(now.getTime() - 30 * DAY) } },
    orderBy: { paidAt: "asc" },
    take: MAX_PER_FLOW_PER_RUN,
    select: { id: true, buyerEmail: true, paidAt: true },
  });
  for (const order of orders) {
    const email = order.buyerEmail.toLowerCase();
    if (order.paidAt && (await hasPaidSince(brand.id, email, order.paidAt))) continue;
    const r = await deliver(brand, email, "recompra", `recompra:${order.id}`, async ({ storeUrl }) => {
      const latest = await prisma.product.findMany({ where: { brandId: brand.id, status: "ACTIVE", available: true, NOT: { brandCollections: { some: { collection: { slug: "mayoristas" } } } } }, orderBy: { createdAt: "desc" }, take: 4, select: productSelect });
      const products = latest.map((p) => toEmailProduct(p, storeUrl));
      return products.length ? { products, ctaUrl: storeUrl } : null;
    }, { now });
    tally(counts, r);
  }
  return counts;
}

/// Compras pagadas hace 10 a 20 días: pedir reseña (solo si las reseñas están prendidas).
async function reviewRequest(brand: BrandInfo, now: Date): Promise<Counts> {
  const counts = empty();
  const orders = await prisma.storeOrder.findMany({
    where: { brandId: brand.id, status: "PAID", paidAt: { gt: new Date(now.getTime() - 20 * DAY), lt: new Date(now.getTime() - 10 * DAY) } },
    orderBy: { paidAt: "asc" },
    take: MAX_PER_FLOW_PER_RUN,
    select: { id: true, buyerEmail: true, items: { take: 1, select: { product: { select: productSelect } } } },
  });
  for (const order of orders) {
    const product = order.items[0]?.product;
    if (!product) continue;
    const r = await deliver(brand, order.buyerEmail.toLowerCase(), "resena", `resena:${order.id}`, async ({ storeUrl }) => {
      const card = toEmailProduct(product, storeUrl);
      return { products: [card], ctaUrl: `${card.url}#resenas` };
    }, { now });
    tally(counts, r);
  }
  return counts;
}

/// Quien miró los surtidos mayoristas 2 veces o más en los últimos 14 días.
async function wholesaleInterest(brand: BrandInfo, now: Date): Promise<Counts> {
  const counts = empty();
  const rows = await prisma.storeInterest.findMany({
    where: { brandId: brand.id, kind: "coleccion", key: "mayoristas", count: { gte: 2 }, lastSeenAt: { gt: new Date(now.getTime() - 14 * DAY), lt: new Date(now.getTime() - 3 * HOUR) } },
    take: MAX_PER_FLOW_PER_RUN,
  });
  for (const row of rows) {
    const bought = await prisma.storeOrderItem.count({ where: { order: { brandId: brand.id, status: "PAID", buyerEmail: { equals: row.email, mode: "insensitive" } }, product: { brandCollections: { some: { collection: { slug: "mayoristas" } } } } } });
    if (bought > 0) continue;
    const r = await deliver(brand, row.email, "mayoristas", `mayoristas:${Math.floor(now.getTime() / (30 * DAY))}`, async ({ storeUrl }) => {
      const products = await productsOfCollection(brand.id, "mayoristas", storeUrl);
      return products.length ? { products, ctaUrl: `${storeUrl}/coleccion/mayoristas` } : null;
    }, { now });
    tally(counts, r);
  }
  return counts;
}

/// Resultados de los últimos 30 días por flujo: enviados, fallidos y cuántos compraron en los 7 días siguientes.
export async function marketingStats(brandId: string, now = new Date()) {
  const since = new Date(now.getTime() - 30 * DAY);
  const sends = await prisma.marketingSend.findMany({ where: { brandId, createdAt: { gt: since } }, select: { email: true, flowKey: true, status: true, createdAt: true, error: true }, take: 5000 });
  const emails = [...new Set(sends.map((s) => s.email))];
  const orders = emails.length
    ? await prisma.storeOrder.findMany({ where: { brandId, status: "PAID", paidAt: { gt: since }, buyerEmail: { in: emails, mode: "insensitive" } }, select: { buyerEmail: true, paidAt: true, totalCents: true } })
    : [];
  const flows = (Object.keys(FLOW_LABEL) as FlowKey[]).map((flow) => {
    const mine = sends.filter((s) => s.flowKey === flow);
    const sent = mine.filter((s) => s.status === "SENT");
    const converted = new Set<string>();
    let revenueCents = 0;
    for (const s of sent) {
      const hit = orders.find((o) => o.buyerEmail.toLowerCase() === s.email && o.paidAt && o.paidAt > s.createdAt && o.paidAt.getTime() - s.createdAt.getTime() <= 7 * DAY);
      if (hit && !converted.has(`${s.email}:${hit.paidAt!.getTime()}`)) {
        converted.add(`${s.email}:${hit.paidAt!.getTime()}`);
        revenueCents += hit.totalCents;
      }
    }
    return { flow, label: FLOW_LABEL[flow], sent: sent.length, failed: mine.length - sent.length, purchases: converted.size, revenueCents };
  });
  const lastError = sends.filter((s) => s.status === "FAILED" && s.error).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]?.error ?? null;
  const topInterests = await prisma.storeInterest.groupBy({ by: ["key", "label"], where: { brandId, kind: "coleccion", lastSeenAt: { gt: since } }, _sum: { count: true }, orderBy: { _sum: { count: "desc" } }, take: 5 });
  const subscribers = await prisma.storeCustomer.count({ where: { brandId, emailSubscribed: true } });
  return { flows, lastError, subscribers, topInterests: topInterests.map((t) => ({ key: t.key, label: t.label, views: t._sum.count ?? 0 })) };
}

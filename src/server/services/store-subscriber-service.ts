import { prisma } from "@/lib/prisma";

/// Suscritos a correos: los clientes (StoreCustomer) con `emailSubscribed`.
/// Llegan de la ventana de bienvenida de la tienda, de la casilla del
/// checkout o de un archivo importado, y de ahí se sacan para envíos de
/// correo (broadcast) y para audiencias de anuncios (retargeting, p. ej. una
/// audiencia personalizada de Meta con el CSV). Pedido del 2026-12-19.

export class SubscriberError extends Error {}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (email.length > 200 || !EMAIL.test(email)) throw new SubscriberError("Escribe un correo válido.");
  return email;
}

export const SUBSCRIBE_SOURCES = {
  welcome: "ventana-de-bienvenida",
  checkout: "checkout",
  import: "importado",
  manual: "manual",
} as const;

/// Suscribe un correo (lo crea como cliente si no existe). Devuelve si es
/// nuevo en la lista de suscritos. Nunca desuscribe a nadie.
export async function subscribeEmail(brandId: string, rawEmail: string, source: string, name?: string | null) {
  const email = normalizeEmail(rawEmail);
  const existing = await prisma.storeCustomer.findUnique({ where: { brandId_email: { brandId, email } }, select: { emailSubscribed: true } });
  if (!existing) {
    await prisma.storeCustomer.createMany({
      data: [{ brandId, email, name: name ?? null, emailSubscribed: true, subscribedAt: new Date(), subscribeSource: source }],
      skipDuplicates: true,
    });
    return { email, isNew: true };
  }
  if (!existing.emailSubscribed) {
    await prisma.storeCustomer.update({
      where: { brandId_email: { brandId, email } },
      data: { emailSubscribed: true, subscribedAt: new Date(), subscribeSource: source },
    });
    return { email, isNew: true };
  }
  return { email, isNew: false };
}

export async function setSubscribed(brandId: string, rawEmail: string, subscribed: boolean) {
  const email = normalizeEmail(rawEmail);
  const result = await prisma.storeCustomer.updateMany({
    where: { brandId, email },
    data: subscribed ? { emailSubscribed: true, subscribedAt: new Date() } : { emailSubscribed: false },
  });
  return result.count > 0;
}

export type SubscriberSource = "todos" | "ventana-de-bienvenida" | "checkout" | "importado" | "manual";

export async function listSubscribers(brandId: string, opts: { search?: string; source?: SubscriberSource; page?: number; pageSize?: number } = {}) {
  const pageSize = opts.pageSize ?? 50;
  const search = opts.search?.trim();
  const where = {
    brandId,
    emailSubscribed: true,
    ...(opts.source && opts.source !== "todos" ? { subscribeSource: opts.source } : {}),
    ...(search ? { OR: [{ email: { contains: search, mode: "insensitive" as const } }, { name: { contains: search, mode: "insensitive" as const } }] } : {}),
  };
  const [total, grouped] = await Promise.all([
    prisma.storeCustomer.count({ where }),
    prisma.storeCustomer.groupBy({ by: ["subscribeSource"], where: { brandId, emailSubscribed: true }, _count: { _all: true } }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, opts.page ?? 1), totalPages);
  const subscribers = await prisma.storeCustomer.findMany({
    where,
    orderBy: [{ subscribedAt: "desc" }, { createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: { email: true, name: true, subscribeSource: true, subscribedAt: true, createdAt: true },
  });
  const counts: Record<string, number> = {};
  let all = 0;
  for (const g of grouped) {
    counts[g.subscribeSource ?? "otro"] = g._count._all;
    all += g._count._all;
  }
  return { subscribers, total, page, totalPages, counts, all };
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/// CSV de todos los suscritos: email, nombre y fecha. Sirve para subirlo como
/// audiencia personalizada de Meta (solo lee la columna email) o para una
/// herramienta de envío de correos.
export async function subscribersCsv(brandId: string): Promise<string> {
  const rows = await prisma.storeCustomer.findMany({
    where: { brandId, emailSubscribed: true },
    orderBy: [{ subscribedAt: "desc" }, { createdAt: "desc" }],
    select: { email: true, name: true, subscribeSource: true, subscribedAt: true, createdAt: true },
  });
  const lines = ["email,nombre,origen,fecha"];
  for (const r of rows) {
    lines.push([r.email, r.name ?? "", r.subscribeSource ?? "", (r.subscribedAt ?? r.createdAt).toISOString().slice(0, 10)].map(csvCell).join(","));
  }
  return lines.join("\n") + "\n";
}

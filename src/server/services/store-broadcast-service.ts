import { prisma } from "@/lib/prisma";
import { sendMarketingEmail, isPlaceholderEmail } from "@/lib/email";
import { publicStoreUrl } from "@/lib/store-url";
import { unsubscribeToken } from "@/lib/marketing-identity";
import { marketingFrameFor } from "@/server/services/marketing-frame-service";
import { marketingHtml, PALMERA_PALETTE, type EmailFrame } from "@/lib/marketing-email";

/// Correo masivo de la tienda (2026-12-29): la marca escribe una difusión y la manda a todos sus suscritos.
/// Cada envío queda en MarketingSend (flowKey «difusion», dedupeKey «difusion:{id}»): nadie recibe la misma
/// dos veces y un envío largo se retoma donde quedó (botón «Continuar» o el cron diario).

export class StoreBroadcastError extends Error {}

export const BROADCAST_FLOW = "difusion";
const dedupeKey = (id: string) => `${BROADCAST_FLOW}:${id}`;

/// Resend deja 2 correos por segundo: se manda de a dos y se espera para no pasarse.
const PAIR_PACE_MS = 1100;
const DEFAULT_BUDGET_MS = 40_000;
const BATCH = 100;

export type BroadcastInput = {
  subject: string;
  preheader?: string | null;
  title: string;
  body: string;
  imageUrl?: string | null;
  ctaLabel: string;
  ctaUrl: string;
};

function cleanHttpsUrl(value: string | null | undefined, label: string, required: boolean): string | null {
  const text = (value ?? "").trim();
  if (!text) {
    if (required) throw new StoreBroadcastError(`Falta ${label}.`);
    return null;
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new StoreBroadcastError(`${label} no es una dirección válida.`);
  }
  if (url.protocol !== "https:") throw new StoreBroadcastError(`${label} debe empezar por https://`);
  return url.toString();
}

export function validateBroadcast(input: BroadcastInput) {
  const subject = (input.subject ?? "").trim();
  const title = (input.title ?? "").trim();
  const body = (input.body ?? "").trim();
  const ctaLabel = (input.ctaLabel ?? "").trim();
  if (!subject) throw new StoreBroadcastError("Falta el asunto.");
  if (subject.length > 120) throw new StoreBroadcastError("El asunto es muy largo (máximo 120 letras).");
  if (!title) throw new StoreBroadcastError("Falta el título.");
  if (title.length > 120) throw new StoreBroadcastError("El título es muy largo (máximo 120 letras).");
  if (!body) throw new StoreBroadcastError("Falta el mensaje.");
  if (body.length > 4000) throw new StoreBroadcastError("El mensaje es muy largo (máximo 4.000 letras).");
  if (!ctaLabel) throw new StoreBroadcastError("Falta el texto del botón.");
  if (ctaLabel.length > 40) throw new StoreBroadcastError("El texto del botón es muy largo (máximo 40 letras).");
  const preheader = (input.preheader ?? "").trim().slice(0, 140) || null;
  return {
    subject,
    preheader,
    title,
    body,
    ctaLabel,
    ctaUrl: cleanHttpsUrl(input.ctaUrl, "El enlace del botón", true)!,
    imageUrl: cleanHttpsUrl(input.imageUrl, "La dirección de la foto", false),
  };
}

type BrandInfo = { id: string; companyName: string; logoUrl: string | null; storefrontSlug: string | null; customDomain: string | null; customDomainActiveAt: Date | null };

async function brandInfo(brandId: string): Promise<BrandInfo> {
  const brand = await prisma.brandProfile.findUnique({
    where: { id: brandId },
    select: { id: true, companyName: true, logoUrl: true, storefrontSlug: true, customDomain: true, customDomainActiveAt: true },
  });
  if (!brand) throw new StoreBroadcastError("Marca no encontrada.");
  return brand;
}

function renderFor(brand: BrandInfo, frame: EmailFrame | null, b: { subject: string; preheader: string | null; title: string; body: string; imageUrl: string | null; ctaLabel: string; ctaUrl: string }, email: string) {
  const storeUrl = publicStoreUrl(brand);
  if (!storeUrl) throw new StoreBroadcastError("La tienda todavía no tiene dirección pública.");
  const unsubscribeUrl = `${storeUrl}/api/tienda/${brand.storefrontSlug}/baja?e=${encodeURIComponent(email)}&t=${unsubscribeToken(brand.id, email)}`;
  const html = marketingHtml({
    brandName: brand.companyName,
    logoUrl: brand.logoUrl,
    copy: { subject: b.subject, preheader: b.preheader ?? b.title, title: b.title, intro: b.body, cta: b.ctaLabel },
    products: [],
    ctaUrl: b.ctaUrl,
    unsubscribeUrl,
    imageUrl: b.imageUrl,
    palette: brand.storefrontSlug === "lapalmeraviajera" ? PALMERA_PALETTE : undefined,
    frame,
  });
  return { html, unsubscribeUrl };
}

export async function createBroadcast(brandId: string, input: BroadcastInput) {
  return prisma.marketingBroadcast.create({ data: { brandId, ...validateBroadcast(input) } });
}

async function ownDraft(brandId: string, id: string) {
  const row = await prisma.marketingBroadcast.findFirst({ where: { id, brandId } });
  if (!row) throw new StoreBroadcastError("No encontré ese correo.");
  return row;
}

export async function updateBroadcast(brandId: string, id: string, input: BroadcastInput) {
  const row = await ownDraft(brandId, id);
  if (row.status !== "DRAFT") throw new StoreBroadcastError("Un correo que ya salió no se puede editar.");
  return prisma.marketingBroadcast.update({ where: { id }, data: validateBroadcast(input) });
}

export async function deleteBroadcast(brandId: string, id: string) {
  const row = await ownDraft(brandId, id);
  if (row.status !== "DRAFT") throw new StoreBroadcastError("Un correo que ya salió no se puede borrar.");
  await prisma.marketingBroadcast.delete({ where: { id } });
}

export async function countSubscribers(brandId: string): Promise<number> {
  const rows = await prisma.storeCustomer.findMany({ where: { brandId, emailSubscribed: true }, select: { email: true } });
  return rows.filter((r) => !isPlaceholderEmail(r.email)).length;
}

/// Un correo de prueba a una dirección (la de quien escribe), con la misma pinta que recibirán los suscritos.
export async function sendBroadcastTest(brandId: string, id: string, to: string) {
  const row = await ownDraft(brandId, id);
  const brand = await brandInfo(brandId);
  const frame = await marketingFrameFor(brand, publicStoreUrl(brand) ?? "");
  const { html, unsubscribeUrl } = renderFor(brand, frame, row, to.trim().toLowerCase());
  const result = await sendMarketingEmail(to, `[Prueba] ${row.subject}`, html, brand.companyName, unsubscribeUrl);
  if (!result.ok) throw new StoreBroadcastError(`No salió el correo de prueba: ${result.error}`);
}

async function pendingRecipients(brandId: string, id: string, take: number) {
  const done = await prisma.marketingSend.findMany({ where: { brandId, dedupeKey: dedupeKey(id) }, select: { email: true } });
  const doneEmails = done.map((d) => d.email);
  const rows = await prisma.storeCustomer.findMany({
    where: { brandId, emailSubscribed: true, ...(doneEmails.length ? { email: { notIn: doneEmails } } : {}) },
    select: { email: true },
    orderBy: { createdAt: "asc" },
    take,
  });
  return rows.map((r) => r.email).filter((e) => !isPlaceholderEmail(e));
}

export type BroadcastProgress = { status: string; total: number; sent: number; failed: number; pending: number };

export async function broadcastProgress(brandId: string, id: string): Promise<BroadcastProgress> {
  const row = await ownDraft(brandId, id);
  const [sent, failed] = await Promise.all([
    prisma.marketingSend.count({ where: { brandId, dedupeKey: dedupeKey(id), status: "SENT" } }),
    prisma.marketingSend.count({ where: { brandId, dedupeKey: dedupeKey(id), status: "FAILED" } }),
  ]);
  return { status: row.status, total: row.totalRecipients, sent, failed, pending: Math.max(0, row.totalRecipients - sent - failed) };
}

/// Manda lo que falte de una difusión que ya empezó, hasta agotar el tiempo disponible.
export async function processBroadcast(id: string, options: { budgetMs?: number; now?: () => number } = {}): Promise<{ sent: number; failed: number; finished: boolean }> {
  const clock = options.now ?? Date.now;
  const deadline = clock() + (options.budgetMs ?? DEFAULT_BUDGET_MS);
  const row = await prisma.marketingBroadcast.findUnique({ where: { id } });
  if (!row || row.status !== "SENDING") return { sent: 0, failed: 0, finished: row?.status === "SENT" };
  const brand = await brandInfo(row.brandId);
  const frame = await marketingFrameFor(brand, publicStoreUrl(brand) ?? "");
  let sent = 0;
  let failed = 0;
  let finished = false;

  while (clock() < deadline) {
    const batch = await pendingRecipients(row.brandId, id, BATCH);
    if (batch.length === 0) {
      finished = true;
      break;
    }
    for (let i = 0; i < batch.length && clock() < deadline; i += 2) {
      const startedAt = clock();
      await Promise.all(
        batch.slice(i, i + 2).map(async (email) => {
          let status: "SENT" | "FAILED" = "FAILED";
          let error: string | null = null;
          try {
            const { html, unsubscribeUrl } = renderFor(brand, frame, row, email);
            const result = await sendMarketingEmail(email, row.subject, html, brand.companyName, unsubscribeUrl);
            if (result.ok) status = "SENT";
            else error = result.error.slice(0, 300);
          } catch (err) {
            error = (err instanceof Error ? err.message : String(err)).slice(0, 300);
          }
          await prisma.marketingSend.upsert({
            where: { brandId_email_dedupeKey: { brandId: row.brandId, email, dedupeKey: dedupeKey(id) } },
            create: { brandId: row.brandId, email, flowKey: BROADCAST_FLOW, dedupeKey: dedupeKey(id), status, error },
            update: { status, error },
          });
          if (status === "SENT") sent += 1;
          else failed += 1;
        }),
      );
      const wait = PAIR_PACE_MS - (clock() - startedAt);
      if (wait > 0 && clock() + wait < deadline) await new Promise((r) => setTimeout(r, wait));
    }
  }

  if (finished) await prisma.marketingBroadcast.update({ where: { id }, data: { status: "SENT", finishedAt: new Date() } });
  return { sent, failed, finished };
}

/// Empieza el envío a todos los suscritos y manda el primer tramo. Si no alcanza el tiempo, queda en
/// «SENDING» y se retoma con «Continuar» o con el cron diario.
export async function startBroadcast(brandId: string, id: string, options: { budgetMs?: number } = {}) {
  const row = await ownDraft(brandId, id);
  if (row.status !== "DRAFT") throw new StoreBroadcastError("Ese correo ya empezó a enviarse.");
  const brand = await brandInfo(brandId);
  if (!publicStoreUrl(brand)) throw new StoreBroadcastError("La tienda todavía no tiene dirección pública.");
  const total = await countSubscribers(brandId);
  if (total === 0) throw new StoreBroadcastError("Todavía no hay suscritos a quienes enviarle el correo.");
  const claimed = await prisma.marketingBroadcast.updateMany({ where: { id, brandId, status: "DRAFT" }, data: { status: "SENDING", totalRecipients: total, startedAt: new Date() } });
  if (claimed.count === 0) throw new StoreBroadcastError("Ese correo ya empezó a enviarse.");
  return processBroadcast(id, options);
}

export async function continueBroadcast(brandId: string, id: string, options: { budgetMs?: number } = {}) {
  const row = await ownDraft(brandId, id);
  if (row.status !== "SENDING") throw new StoreBroadcastError("Ese correo no tiene envíos pendientes.");
  return processBroadcast(id, options);
}

/// El cron diario retoma lo que haya quedado a medias.
export async function continueAllBroadcasts(options: { budgetMs?: number } = {}) {
  const running = await prisma.marketingBroadcast.findMany({ where: { status: "SENDING" }, select: { id: true }, orderBy: { startedAt: "asc" }, take: 5 });
  const results: Record<string, { sent: number; failed: number; finished: boolean }> = {};
  for (const r of running) results[r.id] = await processBroadcast(r.id, { budgetMs: options.budgetMs ?? 20_000 });
  return results;
}

export async function listBroadcasts(brandId: string) {
  const rows = await prisma.marketingBroadcast.findMany({ where: { brandId }, orderBy: { createdAt: "desc" }, take: 30 });
  const ids = rows.map((r) => r.id);
  const grouped = ids.length
    ? await prisma.marketingSend.groupBy({ by: ["dedupeKey", "status"], where: { brandId, flowKey: BROADCAST_FLOW, dedupeKey: { in: ids.map(dedupeKey) } }, _count: { _all: true } })
    : [];
  const count = (id: string, status: string) => grouped.find((g) => g.dedupeKey === dedupeKey(id) && g.status === status)?._count._all ?? 0;
  return rows.map((r) => ({ ...r, sent: count(r.id, "SENT"), failed: count(r.id, "FAILED") }));
}

import { prisma } from "@/lib/prisma";
import { sendMarketingEmail } from "@/lib/email";
import { publicStoreUrl } from "@/lib/store-url";
import { applyOverride, copyFor, marketingHtml, PALMERA_PALETTE, COPY_FIELDS, FLOW_LABEL, type CopyOverride, type EmailProduct, type FlowKey, type MarketingCopy } from "@/lib/marketing-email";
import { getFreeShippingThreshold } from "@/server/services/shipping-zone-service";
import { marketingFrameFor } from "@/server/services/marketing-frame-service";
import { productSelect, toEmailProduct } from "@/server/services/marketing-service";

/// Texto propio de cada correo automático (2026-12-29): ver cómo queda, cambiarlo, volver al de fábrica y
/// mandarse una prueba. Los tiempos y las reglas de envío siguen en marketing-service.ts.

export class MarketingTemplateError extends Error {}

export const FLOW_KEYS = Object.keys(FLOW_LABEL) as FlowKey[];

/// Cuándo sale cada uno (solo para mostrarlo: lo fija marketing-service.ts).
export const FLOW_WHEN: Record<FlowKey, string> = {
  bienvenida: "Apenas alguien deja su correo en la ventana de bienvenida.",
  "carrito-abandonado": "Entre 2 horas y 3 días después de empezar un pedido sin pagarlo.",
  "miro-y-no-compro": "A quien miró una colección 2 veces o más y no compró.",
  "compra-sugerencia": "7 días después de una compra.",
  recompra: "30 días después de la compra.",
  resena: "10 días después de la compra (solo si las reseñas están activas).",
  mayoristas: "A quien miró los surtidos mayoristas 2 veces o más y no ha comprado uno.",
};

export type TemplateInput = Partial<Record<(typeof COPY_FIELDS)[number], string | null | undefined>>;

const LIMITS: Record<(typeof COPY_FIELDS)[number], number> = { subject: 120, preheader: 140, title: 120, intro: 4000, cta: 40 };

function clean(input: TemplateInput): Record<(typeof COPY_FIELDS)[number], string | null> {
  const out = {} as Record<(typeof COPY_FIELDS)[number], string | null>;
  for (const k of COPY_FIELDS) {
    const v = typeof input[k] === "string" ? (input[k] as string).trim() : "";
    if (v.length > LIMITS[k]) throw new MarketingTemplateError(`El texto de «${k}» es demasiado largo (máximo ${LIMITS[k]} caracteres).`);
    out[k] = v || null;
  }
  return out;
}

function assertFlow(flow: string): FlowKey {
  if (!FLOW_KEYS.includes(flow as FlowKey)) throw new MarketingTemplateError("No conozco ese correo.");
  return flow as FlowKey;
}

type BrandRow = { id: string; companyName: string; logoUrl: string | null; storefrontSlug: string | null; customDomain: string | null; customDomainActiveAt: Date | null };
async function brandRow(brandId: string): Promise<BrandRow> {
  const brand = await prisma.brandProfile.findUnique({ where: { id: brandId }, select: { id: true, companyName: true, logoUrl: true, storefrontSlug: true, customDomain: true, customDomainActiveAt: true } });
  if (!brand) throw new MarketingTemplateError("No encontré la tienda.");
  return brand;
}

/// El texto de fábrica y el propio de cada correo (para la pantalla).
export async function listFlowTemplates(brandId: string) {
  const brand = await brandRow(brandId);
  const palmera = brand.storefrontSlug === "lapalmeraviajera";
  const saved = await prisma.marketingTemplate.findMany({ where: { brandId } });
  const freeShippingFrom = await getFreeShippingThreshold(brandId);
  return FLOW_KEYS.map((flow) => {
    const base = copyFor(flow, { brandName: brand.companyName, palmera, firstName: "{nombre}", code: "{codigo}", freeShippingFrom: null, topic: "{tema}" });
    const row = saved.find((s) => s.flowKey === flow);
    const own = row ? { subject: row.subject ?? "", preheader: row.preheader ?? "", title: row.title ?? "", intro: row.intro ?? "", cta: row.cta ?? "" } : { subject: "", preheader: "", title: "", intro: "", cta: "" };
    return { flow, label: FLOW_LABEL[flow], when: FLOW_WHEN[flow], base, own, customized: COPY_FIELDS.some((k) => own[k]), freeShippingFrom };
  });
}

export async function saveFlowTemplate(brandId: string, flowKey: string, input: TemplateInput) {
  const flow = assertFlow(flowKey);
  const data = clean(input);
  return prisma.marketingTemplate.upsert({ where: { brandId_flowKey: { brandId, flowKey: flow } }, create: { brandId, flowKey: flow, ...data }, update: data });
}

export async function resetFlowTemplate(brandId: string, flowKey: string) {
  const flow = assertFlow(flowKey);
  await prisma.marketingTemplate.deleteMany({ where: { brandId, flowKey: flow } });
}

const WITH_PRODUCTS: FlowKey[] = ["carrito-abandonado", "miro-y-no-compro", "compra-sugerencia", "recompra", "mayoristas"];

/// El correo armado con datos de ejemplo (Ana, el código PRIMERA10 y dos postales de la tienda) y, si se da,
/// con el texto que se está escribiendo en la pantalla (sin guardarlo).
export async function renderFlowSample(brandId: string, flowKey: string, draft?: TemplateInput) {
  const flow = assertFlow(flowKey);
  const brand = await brandRow(brandId);
  const storeUrl = publicStoreUrl(brand) ?? "https://ejemplo.com";
  const palmera = brand.storefrontSlug === "lapalmeraviajera";
  const freeShippingFrom = await getFreeShippingThreshold(brandId);
  const sample = { firstName: "Ana", code: "PRIMERA10", topic: "Vírgenes de Colombia", freeShippingFrom };
  let products: EmailProduct[] = [];
  if (WITH_PRODUCTS.includes(flow)) {
    const rows = await prisma.product.findMany({ where: { brandId, status: "ACTIVE", available: true, imageUrl: { not: null }, slug: { not: null } }, orderBy: { createdAt: "asc" }, take: 2, select: productSelect });
    products = rows.map((p) => toEmailProduct(p, storeUrl));
  }
  const saved = await prisma.marketingTemplate.findUnique({ where: { brandId_flowKey: { brandId, flowKey: flow } } });
  const override: CopyOverride | null = draft ? clean(draft) : saved;
  const copy: MarketingCopy = applyOverride(copyFor(flow, { brandName: brand.companyName, palmera, ...sample }), override, sample);
  const unsubscribeUrl = `${storeUrl}/baja-de-ejemplo`;
  const html = marketingHtml({ brandName: brand.companyName, logoUrl: brand.logoUrl, copy, products, ctaUrl: products[0]?.url ?? storeUrl, unsubscribeUrl, palette: palmera ? PALMERA_PALETTE : undefined, frame: await marketingFrameFor(brand, storeUrl) });
  return { subject: copy.subject, html, brand, unsubscribeUrl };
}

/// Se manda a quien pide la prueba, con el asunto marcado «[Prueba]».
export async function sendFlowTest(brandId: string, flowKey: string, to: string, draft?: TemplateInput) {
  const { subject, html, brand, unsubscribeUrl } = await renderFlowSample(brandId, flowKey, draft);
  const result = await sendMarketingEmail(to, `[Prueba] ${subject}`, html, brand.companyName, unsubscribeUrl);
  if (!result.ok) throw new MarketingTemplateError("No se pudo mandar la prueba. Revisa que el correo de envío esté configurado.");
}

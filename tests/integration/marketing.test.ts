import { beforeEach, describe, expect, it, vi } from "vitest";

const sent: { to: string; subject: string; html: string }[] = [];
let failSends = false;
vi.mock("@/lib/email", async (orig) => ({
  ...(await orig<typeof import("@/lib/email")>()),
  sendMarketingEmail: vi.fn(async (to: string, subject: string, html: string) => {
    if (failSends) return { ok: false as const, error: "Falta RESEND_API_KEY" };
    sent.push({ to, subject, html });
    return { ok: true as const, id: "x" };
  }),
}));

import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { createStoreOrder } from "@/server/services/store-order-service";
import { subscribeEmail, SUBSCRIBE_SOURCES } from "@/server/services/store-subscriber-service";
import { marketingStats, recordInterest, runMarketingFlows, saveMarketingSetting, sendWelcome } from "@/server/services/marketing-service";
import { BUYER, createProduct, createSellingBrand, hasDb } from "./helpers";

const DAY = 86_400_000;

async function setup() {
  const brand = await createSellingBrand();
  const brandId = brand.id;
  const slug = brand.storefrontSlug!;
  await prisma.brandProfile.update({ where: { id: brandId }, data: { companyName: "Tienda Marketing" } });
  const col = await prisma.brandCollection.create({ data: { brandId, name: "Aves", slug: "aves" } });
  const col2 = await prisma.brandCollection.create({ data: { brandId, name: "Mar", slug: "mar" } });
  const mk = async (name: string, slugName: string, colId: string) => {
    const p = await createProduct(brandId, { name, price: 6000, stock: 10 });
    await prisma.product.update({ where: { id: p.id }, data: { slug: slugName, attributes: { Estilo: "Óleo" } } });
    await prisma.productBrandCollection.create({ data: { productId: p.id, collectionId: colId } });
    return p;
  };
  const a1 = await mk("Postal Quetzal", "quetzal", col.id);
  await mk("Postal Cóndor", "condor", col.id);
  await mk("Postal Faro", "faro", col2.id);
  return { brandId, slug, a1 };
}

describe.skipIf(!hasDb)("marketing automático", () => {
  beforeEach(() => { sent.length = 0; failSends = false; });

  it("guarda lo que mira un suscrito (producto y su colección) y nada de quien no se suscribió", async () => {
    const { brandId } = await setup();
    expect(await recordInterest(brandId, "nadie@x.co", "/quetzal")).toBe(false);
    await subscribeEmail(brandId, "ana@x.co", SUBSCRIBE_SOURCES.welcome);
    expect(await recordInterest(brandId, "ana@x.co", "/quetzal")).toBe(true);
    expect(await recordInterest(brandId, "ana@x.co", "/coleccion/aves")).toBe(true);
    expect(await recordInterest(brandId, "ana@x.co", "/carrito")).toBe(false);
    expect(await recordInterest(brandId, "ana@x.co", "/no-existe")).toBe(false);
    const rows = await prisma.storeInterest.findMany({ where: { brandId, email: "ana@x.co" }, orderBy: { key: "asc" } });
    expect(rows.map((r) => [r.kind, r.key, r.count])).toEqual([["coleccion", "aves", 2], ["producto", "quetzal", 1]]);
  });

  it("apagado no manda nada; prendido manda «miró y no compró» una vez y respeta el tope", async () => {
    const { brandId } = await setup();
    await subscribeEmail(brandId, "ana@x.co", SUBSCRIBE_SOURCES.welcome);
    await recordInterest(brandId, "ana@x.co", "/coleccion/aves");
    await recordInterest(brandId, "ana@x.co", "/coleccion/aves");
    await prisma.storeInterest.updateMany({ where: { brandId }, data: { lastSeenAt: new Date(Date.now() - 5 * HOUR) } });

    expect(await runMarketingFlows({ brandId })).toEqual({});
    expect(sent).toHaveLength(0);

    await saveMarketingSetting(brandId, { enabled: true });
    const first = await runMarketingFlows({ brandId });
    expect(first["miro-y-no-compro"]).toMatchObject({ sent: 1 });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("ana@x.co");
    expect(sent[0].html).toContain("Postal Quetzal");
    expect(sent[0].html).toContain("Darme de baja");
    const again = await runMarketingFlows({ brandId });
    expect(again["miro-y-no-compro"]?.sent ?? 0).toBe(0);
    expect(sent).toHaveLength(1);
  });

  it("no manda a quien se dio de baja ni cuando un flujo está apagado", async () => {
    const { brandId } = await setup();
    await subscribeEmail(brandId, "ana@x.co", SUBSCRIBE_SOURCES.welcome);
    await recordInterest(brandId, "ana@x.co", "/coleccion/aves");
    await recordInterest(brandId, "ana@x.co", "/coleccion/aves");
    await prisma.storeInterest.updateMany({ where: { brandId }, data: { lastSeenAt: new Date(Date.now() - 5 * HOUR) } });
    await saveMarketingSetting(brandId, { enabled: true, browse: false });
    await runMarketingFlows({ brandId });
    expect(sent).toHaveLength(0);
    await saveMarketingSetting(brandId, { browse: true });
    await prisma.storeCustomer.updateMany({ where: { brandId }, data: { emailSubscribed: false } });
    await runMarketingFlows({ brandId });
    expect(sent).toHaveLength(0);
  });

  it("bienvenida con el código y sin repetirse; un envío fallido se registra y se reintenta pasado un día", async () => {
    const { brandId } = await setup();
    await saveMarketingSetting(brandId, { enabled: true });
    await subscribeEmail(brandId, "ana@x.co", SUBSCRIBE_SOURCES.welcome);
    failSends = true;
    expect(await sendWelcome(brandId, "ana@x.co", "PRIMERA10")).toBe("failed");
    expect((await marketingStats(brandId)).lastError).toContain("RESEND_API_KEY");
    expect(await sendWelcome(brandId, "ana@x.co", "PRIMERA10")).toBe("skipped"); // el mismo día no insiste
    await prisma.marketingSend.updateMany({ where: { brandId }, data: { createdAt: new Date(Date.now() - 2 * DAY) } });
    failSends = false;
    expect(await sendWelcome(brandId, "ana@x.co", "PRIMERA10")).toBe("sent");
    expect(sent[0].html).toContain("PRIMERA10");
    expect(await sendWelcome(brandId, "ana@x.co", "PRIMERA10")).toBe("skipped");
  });

  it("carrito abandonado: pedido pendiente de hace 5 horas; no si ya pagó después", async () => {
    const { brandId, slug, a1 } = await setup();
    await saveMarketingSetting(brandId, { enabled: true });
    await subscribeEmail(brandId, "ana@x.co", SUBSCRIBE_SOURCES.welcome);
    const { order } = await createStoreOrder(slug, { ...BUYER, buyerEmail: "ana@x.co", acceptsMarketing: true, items: [{ productId: a1.id, quantity: 1 }] });
    await prisma.storeOrder.update({ where: { id: order.id }, data: { createdAt: new Date(Date.now() - 5 * HOUR) } });
    const first = await runMarketingFlows({ brandId });
    expect(first["carrito-abandonado"]).toMatchObject({ sent: 1 });
    expect(sent[0].html).toContain("Postal Quetzal");
    // Si ya pagó después, no se le insiste (otro pedido pagado más reciente).
    sent.length = 0;
    await prisma.marketingSend.deleteMany({ where: { brandId } });
    await prisma.storeOrder.update({ where: { id: order.id }, data: { status: "PAID", paidAt: new Date(Date.now() - 4 * HOUR) } });
    await runMarketingFlows({ brandId });
    expect(sent.filter((m) => m.subject.includes("esperándote") || m.subject.includes("carrito"))).toHaveLength(0);
  });

  it("estadísticas: cuenta enviados y compras de los 7 días siguientes", async () => {
    const { brandId } = await setup();
    const past = new Date(Date.now() - 3 * DAY);
    await prisma.marketingSend.create({ data: { brandId, email: "ana@x.co", flowKey: "miro-y-no-compro", dedupeKey: "t1", status: "SENT", createdAt: past } });
    await prisma.marketingSend.create({ data: { brandId, email: "luis@x.co", flowKey: "miro-y-no-compro", dedupeKey: "t2", status: "FAILED", error: "x", createdAt: past } });
    const stats = await marketingStats(brandId);
    const f = stats.flows.find((x) => x.flow === "miro-y-no-compro")!;
    expect([f.sent, f.failed, f.purchases]).toEqual([1, 1, 0]);
  });
});

const HOUR = 3_600_000;

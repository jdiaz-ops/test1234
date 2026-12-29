import { beforeEach, describe, expect, it, vi } from "vitest";

const sent: { to: string; subject: string; html: string }[] = [];
vi.mock("@/lib/email", async (orig) => ({
  ...(await orig<typeof import("@/lib/email")>()),
  sendMarketingEmail: vi.fn(async (to: string, subject: string, html: string) => {
    sent.push({ to, subject, html });
    return { ok: true as const, id: "x" };
  }),
}));

import { prisma } from "@/lib/prisma";
import { subscribeEmail, SUBSCRIBE_SOURCES } from "@/server/services/store-subscriber-service";
import {
  broadcastProgress,
  continueBroadcast,
  createBroadcast,
  sendBroadcastTest,
  startBroadcast,
  StoreBroadcastError,
  updateBroadcast,
} from "@/server/services/store-broadcast-service";
import { createSellingBrand, hasDb } from "./helpers";

const input = { subject: "Llegó la serie nueva", title: "Serie nueva", body: "Hola\n\nMira las postales nuevas.", ctaLabel: "Ver postales", ctaUrl: "https://ejemplo.com/coleccion/nueva" };

describe.skipIf(!hasDb)("correo masivo de la tienda", () => {
  beforeEach(() => {
    sent.length = 0;
  });

  it("rechaza un correo incompleto o con enlaces que no son https", async () => {
    const brand = await createSellingBrand();
    await expect(createBroadcast(brand.id, { ...input, subject: " " })).rejects.toBeInstanceOf(StoreBroadcastError);
    await expect(createBroadcast(brand.id, { ...input, ctaUrl: "http://ejemplo.com" })).rejects.toThrow(/https/);
    await expect(createBroadcast(brand.id, { ...input, imageUrl: "no-es-un-enlace" })).rejects.toThrow(/válida/);
  });

  it("manda a cada suscrito una sola vez, con su enlace de baja, y no a quien no se suscribió", async () => {
    const brand = await createSellingBrand();
    await subscribeEmail(brand.id, "ana@x.co", SUBSCRIBE_SOURCES.welcome);
    await subscribeEmail(brand.id, "luis@x.co", SUBSCRIBE_SOURCES.welcome);
    await prisma.storeCustomer.create({ data: { brandId: brand.id, email: "nosub@x.co", emailSubscribed: false } });

    const draft = await createBroadcast(brand.id, input);
    const result = await startBroadcast(brand.id, draft.id, { budgetMs: 20_000 });
    expect(result.finished).toBe(true);
    expect(sent.map((s) => s.to).sort()).toEqual(["ana@x.co", "luis@x.co"]);
    expect(sent[0].subject).toBe("Llegó la serie nueva");
    expect(sent[0].html).toContain("/baja?e=");
    expect(sent[0].html).toContain("Mira las postales nuevas.");

    const progress = await broadcastProgress(brand.id, draft.id);
    expect(progress).toMatchObject({ status: "SENT", total: 2, sent: 2, failed: 0, pending: 0 });

    // Ya salió: no se puede volver a enviar ni editar.
    await expect(startBroadcast(brand.id, draft.id)).rejects.toThrow(/ya empezó/);
    await expect(updateBroadcast(brand.id, draft.id, input)).rejects.toThrow(/ya salió/);
  });

  it("retoma un envío a medias sin repetir a nadie", async () => {
    const brand = await createSellingBrand();
    for (const e of ["a@x.co", "b@x.co", "c@x.co"]) await subscribeEmail(brand.id, e, SUBSCRIBE_SOURCES.welcome);
    const draft = await createBroadcast(brand.id, input);
    // Sin tiempo: se reclama el envío pero no alcanza a mandar nada.
    const first = await startBroadcast(brand.id, draft.id, { budgetMs: 0 });
    expect(first.finished).toBe(false);
    expect(sent).toHaveLength(0);
    const rest = await continueBroadcast(brand.id, draft.id, { budgetMs: 20_000 });
    expect(rest.finished).toBe(true);
    expect(sent).toHaveLength(3);
    expect(new Set(sent.map((s) => s.to)).size).toBe(3);
  });

  it("no empieza si no hay suscritos y la prueba sale solo a la dirección pedida", async () => {
    const brand = await createSellingBrand();
    const draft = await createBroadcast(brand.id, input);
    await expect(startBroadcast(brand.id, draft.id)).rejects.toThrow(/suscritos/);
    await sendBroadcastTest(brand.id, draft.id, "yo@x.co");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "yo@x.co", subject: "[Prueba] Llegó la serie nueva" });
  });
});

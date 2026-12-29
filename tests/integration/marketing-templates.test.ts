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
import { applyOverride, copyFor } from "@/lib/marketing-email";
import { listFlowTemplates, MarketingTemplateError, renderFlowSample, resetFlowTemplate, saveFlowTemplate, sendFlowTest } from "@/server/services/marketing-template-service";
import { sendWelcome } from "@/server/services/marketing-service";
import { subscribeEmail, SUBSCRIBE_SOURCES } from "@/server/services/store-subscriber-service";
import { createSellingBrand, hasDb } from "./helpers";

describe("applyOverride", () => {
  it("cambia solo lo escrito y llena nombre, código, tema y envío", () => {
    const base = copyFor("bienvenida", { brandName: "X", palmera: false, firstName: "Ana", code: "C1" });
    const out = applyOverride(base, { subject: "Hola {nombre}", intro: "Usa {codigo} en {tema}. Envío gratis desde {envio}.", title: "  ", cta: null }, { firstName: "Ana", code: "PRIMERA10", topic: "Aves", freeShippingFrom: 120000 });
    expect(out.subject).toBe("Hola Ana");
    expect(out.intro).toBe("Usa PRIMERA10 en Aves. Envío gratis desde $120.000.");
    expect(out.title).toBe(base.title);
    expect(out.cta).toBe(base.cta);
  });
  it("sin nombre no deja «Hola ,»", () => {
    const base = copyFor("bienvenida", { brandName: "X", palmera: false });
    expect(applyOverride(base, { intro: "Hola {nombre}, gracias." }, {}).intro).toBe("Hola, gracias.");
  });
});

describe.skipIf(!hasDb)("texto propio de los correos automáticos", () => {
  beforeEach(() => {
    sent.length = 0;
  });

  it("guarda, se ve en la vista previa, se manda de prueba y vuelve al original", async () => {
    const brand = await createSellingBrand();
    await saveFlowTemplate(brand.id, "bienvenida", { subject: "Bienvenida de prueba", title: "Mi título propio", intro: "" });
    const row = (await listFlowTemplates(brand.id)).find((f) => f.flow === "bienvenida")!;
    expect(row.customized).toBe(true);
    expect(row.own.subject).toBe("Bienvenida de prueba");

    const view = await renderFlowSample(brand.id, "bienvenida");
    expect(view.subject).toBe("Bienvenida de prueba");
    expect(view.html).toContain("Mi título propio");
    // Lo que se está escribiendo (sin guardar) manda sobre lo guardado.
    expect((await renderFlowSample(brand.id, "bienvenida", { title: "Borrador" })).html).toContain("Borrador");

    await sendFlowTest(brand.id, "bienvenida", "yo@x.co");
    expect(sent[0]).toMatchObject({ to: "yo@x.co", subject: "[Prueba] Bienvenida de prueba" });

    await resetFlowTemplate(brand.id, "bienvenida");
    expect((await listFlowTemplates(brand.id)).find((f) => f.flow === "bienvenida")!.customized).toBe(false);
  });

  it("rechaza un correo que no existe y un texto demasiado largo", async () => {
    const brand = await createSellingBrand();
    await expect(saveFlowTemplate(brand.id, "no-existe", {})).rejects.toBeInstanceOf(MarketingTemplateError);
    await expect(saveFlowTemplate(brand.id, "bienvenida", { subject: "x".repeat(200) })).rejects.toThrow(/largo/);
  });

  it("el correo que sale de verdad usa el texto propio", async () => {
    const brand = await createSellingBrand();
    await prisma.storeMarketingSetting.create({ data: { brandId: brand.id, enabled: true } });
    await saveFlowTemplate(brand.id, "bienvenida", { subject: "Asunto propio {codigo}" });
    await subscribeEmail(brand.id, "ana@x.co", SUBSCRIBE_SOURCES.welcome);
    sent.length = 0;
    await sendWelcome(brand.id, "ana@x.co", "PRIMERA10");
    expect(sent[0]?.subject).toBe("Asunto propio PRIMERA10");
  });
});

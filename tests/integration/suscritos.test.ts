import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { ensureStoreCustomerExists } from "@/server/services/store-customer-service";
import { listSubscribers, setSubscribed, subscribeEmail, subscribersCsv, SubscriberError } from "@/server/services/store-subscriber-service";
import { POST as welcomePost } from "@/app/api/tienda/[slug]/bienvenida/route";
import { deepMergeThemeConfig } from "@/lib/brand-theme";
import { hasDb } from "./helpers";

describe.skipIf(!hasDb)("suscritos a correos", () => {
  it("la ventana de bienvenida suscribe el correo, la lista los muestra con su origen y el CSV los exporta", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "suscritos-test" } });
    const user = await createBrandManually({ companyName: "Tienda Suscritos", storefrontSlug: "suscritos-test" });
    const brandId = user.brandProfile!.id;

    // Ventana apagada: no recibe correos.
    const call = (email: unknown) =>
      welcomePost(new Request("http://x", { method: "POST", body: JSON.stringify({ email }) }), { params: Promise.resolve({ slug: "suscritos-test" }) });
    expect((await call("ana@correo.com")).status).toBe(404);

    // Se enciende la ventana con código.
    const config = deepMergeThemeConfig({}, { popup: { enabled: true, imageUrl: "/x.jpg", emailCapture: true, discountCode: "PRIMERA10" } });
    await prisma.brandTheme.upsert({
      where: { brandId },
      create: { brandId, draftConfig: config as never, publishedConfig: config as never },
      update: { draftConfig: config as never, publishedConfig: config as never },
    });

    const res = await call("  Ana@Correo.com ");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, isNew: true, code: "PRIMERA10" });
    expect(((await call("ana@correo.com")).status)).toBe(200); // repetir no duplica
    expect((await call("no-es-un-correo")).status).toBe(400);

    // Una compra con casilla de novedades, otra que no, y uno que ya estaba importado.
    await ensureStoreCustomerExists(brandId, { email: "luis@correo.com", name: "Luis", phone: "300", emailSubscribed: true });
    await ensureStoreCustomerExists(brandId, { email: "paula@correo.com", name: "Paula", phone: "301", emailSubscribed: false });
    await subscribeEmail(brandId, "paula@correo.com", "manual", "Paula");

    const all = await listSubscribers(brandId);
    expect(all.all).toBe(3);
    expect(all.subscribers.map((s) => [s.email, s.subscribeSource]).sort()).toEqual([
      ["ana@correo.com", "ventana-de-bienvenida"],
      ["luis@correo.com", "checkout"],
      ["paula@correo.com", "manual"],
    ]);
    expect((await listSubscribers(brandId, { source: "checkout" })).total).toBe(1);
    expect((await listSubscribers(brandId, { search: "ANA@" })).total).toBe(1);
    expect(await prisma.storeCustomer.count({ where: { brandId, email: "ana@correo.com" } })).toBe(1);

    // Quien ya estaba suscrito no cambia de origen al comprar de nuevo.
    await ensureStoreCustomerExists(brandId, { email: "ana@correo.com", name: "Ana", phone: "302", emailSubscribed: true });
    expect((await prisma.storeCustomer.findUniqueOrThrow({ where: { brandId_email: { brandId, email: "ana@correo.com" } } })).subscribeSource).toBe("ventana-de-bienvenida");

    // Darse de baja la saca de la lista y del CSV.
    expect(await setSubscribed(brandId, "luis@correo.com", false)).toBe(true);
    const csv = await subscribersCsv(brandId);
    expect(csv.split("\n")[0]).toBe("email,nombre,origen,fecha");
    expect(csv).toContain("ana@correo.com");
    expect(csv).not.toContain("luis@correo.com");
    await expect(subscribeEmail(brandId, "mal", "manual")).rejects.toBeInstanceOf(SubscriberError);
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "suscritos-test" } });
  });
});

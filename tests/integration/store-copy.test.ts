import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { parseThemeConfig } from "@/lib/brand-theme";
import { DEFAULT_SECTION_CONFIG } from "@/lib/storefront-sections";
import { AdminBrandError, createBrandManually } from "@/server/services/admin-brand-service";
import { createBrand, hasDb } from "./helpers";

async function sourceStore() {
  const source = await createBrand();
  const theme = parseThemeConfig({
    colors: { principal: "#123456" },
    announcementBar: { enabled: true, messages: [{ text: "Envío gratis en H", link: "" }] },
    footer: { aboutUs: { show: true, title: "Somos H", description: "Nuestra historia" }, seals: [{ imageUrl: "https://x/sello.png" }] },
    popup: { enabled: true, imageUrl: "https://x/popup.png", phrase: "10% off", link: null },
    customCss: "body { color: red }",
  });
  const config = theme as unknown as object;
  await prisma.brandTheme.create({ data: { brandId: source.id, draftConfig: config, publishedConfig: config, publishedAt: new Date() } });
  await prisma.storefrontSection.createMany({
    data: [
      { brandId: source.id, type: "BANNER", position: 0, enabled: true, config: { title: "Hola H", slides: [] } },
      { brandId: source.id, type: "PRODUCT_CATALOG", position: 1, enabled: true, config: { title: "Catálogo de H" } },
      { brandId: source.id, type: "TEXT", position: 2, enabled: false, config: { title: "Quiénes somos H" } },
    ],
  });
  await prisma.product.create({
    data: { brandId: source.id, externalId: `manual-${randomUUID()}`, manual: true, name: "Esmalte de H", price: 9000, url: "/t/x/e", slug: "esmalte-h", stock: 5 },
  });
  return source;
}

describe.skipIf(!hasDb)("copiar una tienda a una marca nueva", () => {
  it("la nueva nace con su link, el diseño y la estructura, sin el contenido de la otra", async () => {
    const source = await sourceStore();
    const slug = `nueva-${randomUUID().slice(0, 8)}`;
    const user = await createBrandManually({ companyName: "La Nueva", storefrontSlug: slug, copyFromBrandId: source.id });
    const brandId = user.brandProfile!.id;

    const brand = await prisma.brandProfile.findUniqueOrThrow({ where: { id: brandId } });
    expect(brand.storefrontSlug).toBe(slug);
    expect(brand.companyName).toBe("La Nueva");

    // Diseño copiado, publicado, y sin lo propio de la otra marca.
    const theme = await prisma.brandTheme.findUniqueOrThrow({ where: { brandId } });
    expect(theme.publishedAt).not.toBeNull();
    const published = parseThemeConfig(theme.publishedConfig);
    expect(published.colors.principal).toBe("#123456");
    expect(published.announcementBar.enabled).toBe(false);
    expect(published.announcementBar.messages).toEqual([]);
    expect(published.footer.aboutUs.show).toBe(false);
    expect(published.footer.aboutUs.description).toBe("");
    expect(published.footer.seals).toEqual([]);
    expect(published.popup.enabled).toBe(false);
    expect(published.customCss).toBe("");

    // Mismas secciones, mismo orden, contenido en blanco.
    const sections = await prisma.storefrontSection.findMany({ where: { brandId }, orderBy: { position: "asc" } });
    expect(sections.map((s) => [s.type, s.enabled])).toEqual([
      ["BANNER", true],
      ["PRODUCT_CATALOG", true],
      ["TEXT", false],
    ]);
    expect(sections[0].config).toEqual(DEFAULT_SECTION_CONFIG.BANNER);

    // Nada de productos y la de origen queda intacta.
    expect(await prisma.product.count({ where: { brandId } })).toBe(0);
    expect(await prisma.product.count({ where: { brandId: source.id } })).toBe(1);
    expect(await prisma.storefrontSection.count({ where: { brandId: source.id } })).toBe(3);
    expect(parseThemeConfig((await prisma.brandTheme.findUniqueOrThrow({ where: { brandId: source.id } })).publishedConfig).announcementBar.messages).toHaveLength(1);
  });

  it("con un link ocupado o reservado no crea nada", async () => {
    const source = await sourceStore();
    const before = await prisma.user.count();
    await expect(
      createBrandManually({ companyName: "Otra", storefrontSlug: source.storefrontSlug!, copyFromBrandId: source.id }),
    ).rejects.toThrow(AdminBrandError);
    await expect(createBrandManually({ companyName: "Otra", storefrontSlug: "www" })).rejects.toThrow(/reservado/);
    await expect(createBrandManually({ companyName: "Otra", storefrontSlug: "otra-tienda", copyFromBrandId: "no-existe" })).rejects.toThrow(/No se encontró/);
    await expect(createBrandManually({ companyName: "Otra", copyFromBrandId: source.id })).rejects.toThrow(/link/);
    expect(await prisma.user.count()).toBe(before);
  });

  it("sin tienda para copiar, crea la marca con su link como siempre", async () => {
    const slug = `sola-${randomUUID().slice(0, 8)}`;
    const user = await createBrandManually({ companyName: "Sola", storefrontSlug: slug });
    expect((await prisma.brandProfile.findUniqueOrThrow({ where: { id: user.brandProfile!.id } })).storefrontSlug).toBe(slug);
    expect(await prisma.brandTheme.count({ where: { brandId: user.brandProfile!.id } })).toBe(0);
  });
});

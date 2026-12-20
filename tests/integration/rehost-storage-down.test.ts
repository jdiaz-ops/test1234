import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/file-upload", async (orig) => {
  const real = await orig<typeof import("@/lib/file-upload")>();
  return {
    ...real,
    uploadFile: vi.fn(async () => {
      throw new real.FileUploadError("No se pudo subir el archivo a Vercel Blob (limite). Revisa que el Blob Store esté conectado a este proyecto.");
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { createBrandManually } from "@/server/services/admin-brand-service";
import { createManualProduct } from "@/server/services/brand-store-product-service";
import { rehostImages } from "@/server/services/image-rehost-service";
import { hasDb } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

describe.skipIf(!hasDb)("copiado de fotos con el almacenamiento caído", () => {
  it("avisa que el almacenamiento no responde y deja de insistir en esa corrida", async () => {
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "almacenamiento-caido" } });
    const user = await createBrandManually({ companyName: "Almacenamiento caído", storefrontSlug: "almacenamiento-caido" });
    const brandId = user.brandProfile!.id;
    await createManualProduct(brandId, { name: "Postal", slug: "postal-x", price: 6000, hasVariants: false, optionNames: [], images: ["https://fotos.test/1.png", "https://fotos.test/2.png", "https://fotos.test/3.png", "https://fotos.test/4.png"] } as never);
    let downloads = 0;
    const fakeFetch = async () => {
      downloads++;
      return new Response(PNG, { status: 200, headers: { "content-type": "image/png" } });
    };
    const result = await rehostImages(brandId, { limit: 10, concurrency: 2 }, fakeFetch);
    expect(result.storageDown).toBe(true);
    expect(result.saved).toHaveLength(0);
    expect(downloads).toBeLessThanOrEqual(2); // solo la primera tanda; no sigue con las otras 2
    await prisma.brandProfile.deleteMany({ where: { storefrontSlug: "almacenamiento-caido" } });
  });
});

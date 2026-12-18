import { prisma } from "@/lib/prisma";
import type { DataStep } from "@/server/data-steps/runner";
import { applyLaPalmeraViajeraPreset, defineLaPalmeraBundles, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { importLaPalmeraPhotos, publishLaPalmeraProducts } from "@/server/services/store-presets/lapalmeraviajera-photos";

/// La lista de pasos, en orden. Se agregan al final; ninguno se edita
/// después de haber corrido (ver runner.ts).

async function palmeraBrandId() {
  const brand = await prisma.brandProfile.findUnique({ where: { storefrontSlug: LA_PALMERA_VIAJERA_SLUG }, select: { id: true } });
  return brand?.id ?? null;
}

export const DATA_STEPS: DataStep[] = [
  {
    // La tienda de La Palmera Viajera: diseño, envío, colección, productos,
    // menú, página de inicio y Mayoristas.
    id: "lapalmeraviajera:001-armar-tienda",
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyLaPalmeraViajeraPreset(brandId);
      return "done";
    },
  },
  {
    // Las 108 fotos de las postales y el logo, desde Drive (carpetas
    // compartidas por link), copiados a Marcolini.
    id: "lapalmeraviajera:002-fotos-y-logo",
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      const skip: string[] = [];
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip });
        skip.push(...result.failed);
        if (result.remaining === 0) return skip.length === 0 ? "done" : "later";
        if (result.saved === 0 && result.failed.length === 0) return "later";
      }
      return "later";
    },
  },
  {
    // A la venta: todo lo que ya tiene sus fotos en Marcolini. El
    // inventario no se toca (lo pone la marca, o el sistema de packs).
    id: "lapalmeraviajera:003-publicar",
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      const { waitingForPhotos } = await publishLaPalmeraProducts(brandId, null);
      return waitingForPhotos === 0 ? "done" : "later";
    },
  },
  {
    // Packs y kit con inventario compartido: el Starter lleva 6 de cada
    // postal, el Tienda 12, el Mayorista 24 y el kit 1; solo se venden si
    // alcanzan las unidades de las 6 postales.
    id: "lapalmeraviajera:004-packs-con-inventario",
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      const defined = await defineLaPalmeraBundles(brandId);
      return defined > 0 ? "done" : "later";
    },
  },
];

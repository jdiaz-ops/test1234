import { retireFromCatalog, RETIRED_COLLECTION_PREFIXES } from "@/server/services/store-presets/lapalmeraviajera-retirar";
import { prisma } from "@/lib/prisma";
import { applyPalmeraMenuColeccionesEnteras, applyPalmeraPostalesSueltas, applyPalmeraSurtidosSantaMarta } from "@/server/services/store-presets/lapalmeraviajera-postales";
import { applyPalmeraRetoqueSurtidos, RETOQUE_PILOTO_SLUGS } from "@/server/services/store-presets/lapalmeraviajera-retoque";
import { syncMetaSets } from "@/server/services/meta-sets-service";
import { applyPalmeraTodoSoloPostales, groupStoreCollections, MERGE_PLANS_IGLESIAS, mergeStoreCollections, organizeMenuIglesias, organizeMenuV3, organizeMenuV4, organizeMenuV5, organizeMenuV6, applyPalmeraAvesSinSubmenu } from "@/server/services/store-presets/lapalmeraviajera-unir";
import { syncMetaAudiences } from "@/server/services/meta-audiences-service";
import { createPausedTestCampaign } from "@/server/services/meta-campaigns-service";
import { moveDestinosIntoTemas, organizeMenuV2, organizeTemasMenu } from "@/server/services/menu-destinos";
import { ensureDestinationMenu, pruneDestinationMenu, tagAllDestinations } from "@/server/services/destination-service";
import type { DataStep } from "@/server/data-steps/runner";
import { applyLaPalmeraViajeraPreset, defineLaPalmeraBundles, LA_PALMERA_VIAJERA_SLUG } from "@/server/services/store-presets/lapalmeraviajera";
import { importLaPalmeraPhotos, publishLaPalmeraProducts } from "@/server/services/store-presets/lapalmeraviajera-photos";
import { applyPalmeraAjustes, applyPalmeraOrden, applyPalmeraInventarioYTextos, applyPalmeraNombresDePack, applyPalmeraDescripciones, applyPalmeraSinCuadroQueIncluye, applyPalmeraPrecioTachadoKits, applyPalmeraTitulosConPostal, applyPalmeraFotoCompleta, applyPalmeraWhatsapp, applyPalmeraPortada, applyPalmeraCodigoPrimeraCompra, applyPalmeraAjustesPortada, applyPalmeraNombreEnEncabezado, applyPalmeraOcultarWhatsapp, applyPalmeraBanners, applyPalmeraValores, applyPalmeraFraseDeMarca, applyPalmeraSerieYSurtido, applyPalmeraSinTextoEnColecciones, applyPalmeraSlugsYPaginas, applyPalmeraImagenesVocabulario, applyPalmeraSurtidosPorNumero, applyPalmeraFotosApoyoVirgenes, applyPalmeraSinParedEnOtrosEstilos, applyPalmeraQuitarColeccion, applyPalmeraTodasSoloSueltas, applyPalmeraBarraMovil, applyPalmeraPortadasFaltantes, applyPalmeraValorOpciones, applyPalmeraTextosGoogle, applyPalmeraPortadaV2, applyPalmeraSeriesVariadas, applyPalmeraPortadaV3, applyPalmeraHeroTextos, applyPalmeraExploraTodas, applyPalmeraEncuentraTuPostal, applyPalmeraColeccionesBanner, applyPalmeraVerPostales, applyPalmeraSinCarrusel, applyPalmeraQueBuscasPrimero, applyPalmeraColeccionesTextosB, applyPalmeraColeccionesMas, applyPalmeraBuscador, applyPalmeraNombresCortos, applyPalmeraMayoristasVitrina, applyPalmeraFranjas, applyPalmeraPieDePagina, applyPalmeraMayoristasEnlaces, applyPalmeraMontaje, applyPalmeraSurtidoUnico, applyPalmeraHeroSoloImagen, applyPalmeraPortadaSinFilas, applyPalmeraTodasImagen, applyPalmeraPopupFoto, applyPalmeraZonaDestinosEspeciales, applyPalmeraEnvioNacional } from "@/server/services/store-presets/lapalmeraviajera-ajustes";
import { publishCollectionSpec, setPackPhotos, stylesOf } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import type { CollectionSpec } from "@/server/services/store-presets/lapalmeraviajera-catalog";
import { applyPalmeraListings, applyPalmeraPackFotos, SMC_COLLECTION } from "@/server/services/store-presets/lapalmeraviajera-listings";
import { DESTINATION_SERIES, publishDestinationSeries } from "@/server/services/store-presets/lapalmeraviajera-destino-series";
import { rehostImages } from "@/server/services/image-rehost-service";
import { countBlobPhotos, recoverBlobPhotos } from "@/server/services/store-presets/lapalmeraviajera-recuperar";
import { r2Config } from "@/lib/r2";
import { NEW_COLLECTIONS } from "@/server/services/store-presets/lapalmeraviajera-colecciones";

/// La lista de pasos, en orden. Se agregan al final; ninguno se edita
/// después de haber corrido (ver runner.ts).

/// Las fotos exactas de cada opción de pack de una colección.
async function applyCollectionPackPhotos(brandId: string, spec: CollectionSpec) {
  for (const style of stylesOf(spec)) await setPackPhotos(brandId, spec, style.letter);
}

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
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      const skip: string[] = [];
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip });
        skip.push(...result.failed);
        if (result.storageDown) return "later"; // el almacenamiento de fotos no responde: se reintenta en otra corrida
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
    independent: true,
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
  {
    // Ajustes tras revisar la tienda en el celular y definir el catálogo por
    // destinos y temas: sin la frase del código ni «N disponibles», códigos
    // con prefijo (SMC-A1), kits y packs en sus colecciones, y el menú.
    id: "lapalmeraviajera:005-ajustes-y-menu",
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraAjustes(brandId);
      return "done";
    },
  },
  {
    // Orden de la Colección 1: arriba el kit, luego óleo 1 a 6, serigrafía 1
    // a 6 y minimal 1 a 6; los packs solo en Mayoristas.
    id: "lapalmeraviajera:006-orden-y-packs-fuera-del-publico",
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraOrden(brandId);
      return "done";
    },
  },
  {
    id: "lapalmeraviajera:007-inventario-100-y-sin-iva",
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraInventarioYTextos(brandId);
      return "done";
    },
  },
  {
    // Kits y packs de la Colección 1 por estilo (SMC-A-KIT, SMC-A-P36…): se
    // crean, se copian todas las fotos que falten desde Drive y se publica
    // lo que ya tiene sus fotos. Independiente: no espera a los demás.
    id: "lapalmeraviajera:008-kits-y-packs-oleo",
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraListings(brandId);
      const skip: string[] = [];
      let photosDone = false;
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip });
        skip.push(...result.failed);
        if (result.storageDown) return "later"; // el almacenamiento de fotos no responde: se reintenta en otra corrida
        if (result.remaining === 0) {
          photosDone = skip.length === 0;
          break;
        }
        if (result.saved === 0 && result.failed.length === 0) break;
      }
      const { waitingForPhotos } = await publishLaPalmeraProducts(brandId, null);
      return photosDone && waitingForPhotos === 0 ? "done" : "later";
    },
  },
  {
    // Versión final (2026-12-18): kits y packs de los 3 estilos con 11 fotos cada uno (4 + pared + 6 portadas); se
    // crean, se copian todas las fotos que falten desde Drive y se publica
    // lo que ya tiene sus fotos. Independiente: no espera a los demás.
    id: "lapalmeraviajera:009-kits-y-packs-3-estilos",
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraListings(brandId, { wall: true });
      const skip: string[] = [];
      let photosDone = false;
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip });
        skip.push(...result.failed);
        if (result.storageDown) return "later"; // el almacenamiento de fotos no responde: se reintenta en otra corrida
        if (result.remaining === 0) {
          photosDone = skip.length === 0;
          break;
        }
        if (result.saved === 0 && result.failed.length === 0) break;
      }
      const { waitingForPhotos } = await publishLaPalmeraProducts(brandId, null);
      return photosDone && waitingForPhotos === 0 ? "done" : "later";
    },
  },
  {
    // Packs mayoristas como un producto por estilo con 3 opciones (SMC-A-PACK): reemplaza a los productos por pack del paso 009 (que ya había corrido, por eso es un paso nuevo). Se
    // crean, se copian todas las fotos que falten desde Drive y se publica
    // lo que ya tiene sus fotos. Independiente: no espera a los demás.
    id: "lapalmeraviajera:010-packs-con-opciones",
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraListings(brandId);
      const skip: string[] = [];
      let photosDone = false;
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip });
        skip.push(...result.failed);
        if (result.storageDown) return "later"; // el almacenamiento de fotos no responde: se reintenta en otra corrida
        if (result.remaining === 0) {
          photosDone = skip.length === 0;
          break;
        }
        if (result.saved === 0 && result.failed.length === 0) break;
      }
      const { waitingForPhotos } = await publishLaPalmeraProducts(brandId, null);
      return photosDone && waitingForPhotos === 0 ? "done" : "later";
    },
  },
  {
    id: "lapalmeraviajera:011-nombres-de-pack",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraNombresDePack(brandId);
      return "done";
    },
  },
  {
    id: "lapalmeraviajera:012-descripciones-kits-y-packs",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraDescripciones(brandId, [SMC_COLLECTION, ...NEW_COLLECTIONS]);
      return "done";
    },
  },
  {
    // Cada opción de pack (Starter, Tienda, Mayorista) con sus fotos exactas, y
    // las fotos que faltan se copian desde Drive. Paso nuevo: el 010 ya había corrido.
    id: "lapalmeraviajera:013-fotos-por-opcion-de-pack",
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraPackFotos(brandId);
      const skip: string[] = [];
      let photosDone = false;
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip });
        skip.push(...result.failed);
        if (result.storageDown) return "later"; // el almacenamiento de fotos no responde: se reintenta en otra corrida
        if (result.remaining === 0) {
          photosDone = skip.length === 0;
          break;
        }
        if (result.saved === 0 && result.failed.length === 0) break;
      }
      const { waitingForPhotos } = await publishLaPalmeraProducts(brandId, null);
      return photosDone && waitingForPhotos === 0 ? "done" : "later";
    },
  },
  {
    id: "lapalmeraviajera:014-sin-cuadro-que-incluye",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraSinCuadroQueIncluye(brandId);
      return "done";
    },
  },
  {
    id: "lapalmeraviajera:016-titulos-con-postal",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraTitulosConPostal(brandId);
      return "done";
    },
  },
  {
    id: "lapalmeraviajera:015-precio-tachado-kits",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraPrecioTachadoKits(brandId);
      return "done";
    },
  },
  {
    id: "lapalmeraviajera:017-fotos-completas-en-tarjetas",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraFotoCompleta(brandId);
      return "done";
    },
  },
  {
    // Colección 12 (VIR): las fotos que llegaron por GitHub se enlazan a cada
    // postal, kit y pack con su código, se copian a Marcolini y sale a la venta
    // lo que ya las tiene. Paso nuevo: el «armar» de la colección ya había corrido.
    id: "lapalmeraviajera:coleccion-VIR-fotos-github",
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      const spec = NEW_COLLECTIONS.find((c) => c.prefix === "VIR");
      if (!spec) return "skip";
      await publishCollectionSpec(brandId, spec); // completa lo que falte (también las fotos de los kits)
      await applyCollectionPackPhotos(brandId, spec);
      const skip: string[] = [];
      let photosDone = false;
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip });
        skip.push(...result.failed);
        if (result.storageDown) return "later"; // el almacenamiento de fotos no responde: se reintenta en otra corrida
        if (result.remaining === 0) {
          photosDone = skip.length === 0;
          break;
        }
        if (result.saved === 0 && result.failed.length === 0) break;
      }
      const { waitingForPhotos } = await publishLaPalmeraProducts(brandId, null);
      return photosDone && waitingForPhotos === 0 ? "done" : "later";
    },
  },
  {
    id: "lapalmeraviajera:018-whatsapp",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraWhatsapp(brandId);
      return "done";
    },
  },
  {
    // Portada nueva (carrusel, franjas de color, bloques de colección,
    // mayoristas, barra verde y ventana de bienvenida con correo) y las
    // imágenes que llegaron por GitHub, copiadas a Marcolini en WebP.
    id: "lapalmeraviajera:019-portada-nueva",
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraPortada(brandId);
      const skip: string[] = [];
      let done = false;
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip });
        skip.push(...result.failed);
        if (result.storageDown) return "later"; // el almacenamiento de fotos no responde: se reintenta en otra corrida
        if (result.remaining === 0) {
          done = skip.length === 0;
          break;
        }
        if (result.saved === 0 && result.failed.length === 0) break;
      }
      return done ? "done" : "later";
    },
  },
  {
    // PRIMERA10 solo para la primera compra. Paso nuevo: el 019 ya había creado el código sin esa restricción.
    id: "lapalmeraviajera:020-primera10-solo-primera-compra",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraCodigoPrimeraCompra(brandId);
      return "done";
    },
  },
  {
    id: "lapalmeraviajera:021-ajustes-portada",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraAjustesPortada(brandId);
      return "done";
    },
  },
  {
    // «La Palmera / VIAJERA» en texto al lado del logo del encabezado.
    id: "lapalmeraviajera:022-nombre-en-encabezado",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraNombreEnEncabezado(brandId);
      return "done";
    },
  },
  {
    // Por ahora la tienda no muestra WhatsApp (botón flotante ni mensaje).
    id: "lapalmeraviajera:023-ocultar-whatsapp",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraOcultarWhatsapp(brandId);
      return "done";
    },
  },
  {
    // Carrusel de portada con 3 banners horizontales 16:9 (texto y botón dentro de la imagen).
    id: "lapalmeraviajera:024-banners-de-portada",
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraBanners(brandId);
      const skip: string[] = [];
      let done = false;
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip });
        skip.push(...result.failed);
        if (result.storageDown) return "later"; // el almacenamiento de fotos no responde: se reintenta en otra corrida
        if (result.remaining === 0) {
          done = skip.length === 0;
          break;
        }
        if (result.saved === 0 && result.failed.length === 0) break;
      }
      return done ? "done" : "later";
    },
  },
  {
    // Franja de confianza (frase de marca, envío gratis, pagos, guía) debajo del carrusel.
    id: "lapalmeraviajera:025-frase-de-marca",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraValores(brandId);
      return "done";
    },
  },
  {
    // Texto definitivo de la frase de marca. Paso nuevo: el 025 ya había creado el bloque.
    id: "lapalmeraviajera:026-frase-de-marca-texto",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraFraseDeMarca(brandId);
      return "done";
    },
  },
  {
    // «Serie» (antes kit) para el público y «surtido» (antes pack) para mayoristas.
    id: "lapalmeraviajera:027-serie-y-surtido",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraSerieYSurtido(brandId);
      return "done";
    },
  },
  {
    // Sin la línea de texto bajo el título de cada colección.
    id: "lapalmeraviajera:028-sin-texto-en-colecciones",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraSinTextoEnColecciones(brandId);
      return "done";
    },
  },
  {
    // Direcciones con «serie» y «surtido» (con redirección de las viejas) y textos de páginas.
    id: "lapalmeraviajera:029-direcciones-serie-y-surtido",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraSlugsYPaginas(brandId);
      return "done";
    },
  },
  {
    // Imágenes nuevas con «serie» y «surtido» (banner 3, VIR y SMC): se enlazan por posición. El copiado a Marcolini es el paso 031.
    id: "lapalmeraviajera:030-imagenes-vocabulario",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraImagenesVocabulario(brandId);
      return "done";
    },
  },
  {
    // Copia a Marcolini (WebP) las imágenes del paso 030. Se puede repetir hasta terminar.
    id: "lapalmeraviajera:031-copiar-imagenes-vocabulario",
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      const skip: string[] = [];
      let done = false;
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip });
        skip.push(...result.failed);
        if (result.storageDown) return "later"; // el almacenamiento de fotos no responde: se reintenta en otra corrida
        if (result.remaining === 0) {
          done = skip.length === 0;
          break;
        }
        if (result.saved === 0 && result.failed.length === 0) break;
      }
      return done ? "done" : "later";
    },
  },
  {
    // Surtidos por número («Surtido de 36 (6 de cada diseño)»), títulos cortos y descripciones nuevas.
    id: "lapalmeraviajera:032-surtidos-por-numero",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraSurtidosPorNumero(brandId, [SMC_COLLECTION, ...NEW_COLLECTIONS]);
      return "done";
    },
  },
  {
    // Fotos de apoyo de Vírgenes de Colombia (postales 1→6, series 4→11, surtidos 1→10) y su copiado a Marcolini.
    id: "lapalmeraviajera:033-fotos-de-apoyo-virgenes",
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      const spec = NEW_COLLECTIONS.find((c) => c.prefix === "VIR");
      if (!spec) return "skip";
      await applyPalmeraFotosApoyoVirgenes(brandId, spec);
      const skip: string[] = [];
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip, limit: 12, concurrency: 4 });
        skip.push(...result.failed);
        if (result.storageDown) return "later"; // el almacenamiento de fotos no responde: se reintenta en otra corrida
        if (result.remaining === 0) return skip.length === 0 ? "done" : "later";
        if (result.saved === 0 && result.failed.length === 0) return "later";
      }
      return "later";
    },
  },
  {
    // Destinos de las postales (Santa Marta, Cartagena, Bogotá…) según data/destinos.json, y su lugar en el menú.
    id: "lapalmeraviajera:034-destinos-de-postales",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await tagAllDestinations(brandId);
      await ensureDestinationMenu(brandId);
      return "done";
    },
  },
  {
    // 2026-12-20: Vercel Blob se pausó por el límite gratis. Con Cloudflare R2 listo, las fotos rotas vuelven a su origen
    // (GitHub / Drive) y se copian a R2. No corre hasta que estén las variables R2_* en Vercel.
    id: "lapalmeraviajera:035-fotos-a-cloudflare-r2",
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      if (!r2Config()) return "later";
      await recoverBlobPhotos(brandId);
      const skip: string[] = [];
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip, limit: 12, concurrency: 4 });
        skip.push(...result.failed);
        if (result.storageDown) return "later";
        if (result.remaining === 0) return skip.length === 0 && (await countBlobPhotos(brandId)) === 0 ? "done" : "later";
        if (result.saved === 0 && result.failed.length === 0) return "later";
      }
      return "later";
    },
  },
  {
    // Quita la «pared de postales» (estilo Óleo) de las series y surtidos de los otros estilos, donde no correspondía.
    id: "lapalmeraviajera:036-sin-pared-en-otros-estilos",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraSinParedEnOtrosEstilos(brandId, NEW_COLLECTIONS.map((c) => c.prefix));
      return "done";
    },
  },
  {
    // Retira Fiestas y peregrinaciones (FPP) de la tienda: postales, series, surtidos, colección y menú; y limpia el menú de destinos.
    id: "lapalmeraviajera:037-quitar-fiestas-y-peregrinaciones",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraQuitarColeccion(brandId, "FPP", "fiestas-y-peregrinaciones");
      await pruneDestinationMenu(brandId);
      return "done";
    },
  },
  {
    // 2026-12-20: el copiado solo veía las primeras 2000 fotos y dejó cientos enlazadas a GitHub y a Drive (las de Drive
    // salen rotas). Copia a R2 todas las que falten, hasta que no quede ninguna.
    id: "lapalmeraviajera:038-copiar-fotos-pendientes-a-r2",
    independent: true,
    async run({ deadline }) {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      if (!r2Config()) return "later";
      const skip: string[] = [];
      while (Date.now() < deadline) {
        const result = await importLaPalmeraPhotos(brandId, { skip, limit: 12, concurrency: 4 });
        skip.push(...result.failed);
        if (result.storageDown) return "later";
        if (result.remaining === 0) return skip.length === 0 ? "done" : "later";
        if (result.saved === 0 && result.failed.length === 0) return "later";
      }
      return "later";
    },
  },
  {
    // Series por destino de Cartagena y Bogotá (3 estilos cada una): esperan a que sus 18 postales estén a la venta y con la foto en R2.
    id: "lapalmeraviajera:039-series-de-destino",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      let waiting = false;
      for (const dest of DESTINATION_SERIES) if ((await publishDestinationSeries(brandId, dest.slug)) === null) waiting = true;
      return waiting ? "later" : "done";
    },
  },
  {
    // «Todas las postales» solo con postales sueltas: se sacan las series.
    id: "lapalmeraviajera:040-todas-las-postales-solo-sueltas",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraTodasSoloSueltas(brandId);
      return "done";
    },
  },
  {
    // Menú: dentro de «Temas» van primero «Ver todas las postales», luego las series de 6, luego «Destinos» y los demás temas; los grupos de lugar se deshacen y se vuelve a armar el menú de destinos.
    id: "lapalmeraviajera:041-menu-temas-ordenado",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await organizeTemasMenu(brandId);
      await ensureDestinationMenu(brandId);
      await pruneDestinationMenu(brandId);
      return "done";
    },
  },
  {
    // Textos sin «pintadas al óleo» (son impresiones estilo óleo), sin la lista de surtidos ni «sin fajilla». Paso nuevo: el 012 ya había corrido.
    id: "lapalmeraviajera:042-descripciones-sin-pintadas",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraDescripciones(brandId, [SMC_COLLECTION, ...NEW_COLLECTIONS]);
      const series = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-destino-" } }, select: { id: true, description: true } });
      for (const p of series) {
        const text = (p.description ?? "").replaceAll("pintadas al óleo,", "en estilo óleo,").replaceAll("sueltas y sin fajilla ni marco, para guardar", "para guardar");
        if (text !== p.description) await prisma.product.update({ where: { id: p.id }, data: { description: text } });
      }
      return "done";
    },
  },
  {
    // Las descripciones de las series ya no llevan precios ($30.000 en vez de $36.000): el precio se ve en la ficha.
    id: "lapalmeraviajera:043-descripciones-sin-precios",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraDescripciones(brandId, [SMC_COLLECTION, ...NEW_COLLECTIONS]);
      const series = await prisma.product.findMany({ where: { brandId, externalId: { startsWith: "lpv-destino-" } }, select: { id: true, description: true } });
      for (const p of series) {
        const text = (p.description ?? "").replaceAll(" Una postal de cada diseño, por $30.000 en vez de $36.000.", " Una postal de cada diseño.");
        if (text !== p.description) await prisma.product.update({ where: { id: p.id }, data: { description: text } });
      }
      return "done";
    },
  },
  {
    // Barra de abajo en el celular: botón «Ver categorías» entre Inicio y Carrito.
    id: "lapalmeraviajera:044-barra-movil-categorias",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraBarraMovil(brandId);
      return "done";
    },
  },
  {
    // Menú: «Series de 6 postales», sin «ahorras 17%». Paso nuevo: el 041 ya había corrido.
    id: "lapalmeraviajera:045-menu-series-sin-ahorro",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await prisma.brandCollection.updateMany({ where: { brandId, slug: { in: ["series-de-6", "kits-de-6"] } }, data: { name: "Series de 6 postales" } });
      await organizeTemasMenu(brandId);
      return "done";
    },
  },
  {
    // Portadas de «Vírgenes de Colombia», «Todas las postales», «Series de 6 postales» y «Mayoristas».
    id: "lapalmeraviajera:046-portadas-faltantes",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return (await applyPalmeraPortadasFaltantes(brandId)) === 0 ? "done" : "later";
    },
  },
  {
    // Portada: «Cientos de opciones · Docenas de temas y estilos» en vez de «Colecciones que crecen».
    id: "lapalmeraviajera:047-valor-cientos-de-opciones",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraValorOpciones(brandId);
      return "done";
    },
  },
  {
    // Sets del catálogo de Meta por tema, destino y tipo (y uno solo de surtidos, para mayoristas). Espera a que estén META_CATALOG_ID y META_CATALOG_TOKEN.
    id: "lapalmeraviajera:048-sets-de-meta",
    independent: true,
    async run() {
      const catalogId = process.env.META_CATALOG_ID;
      const token = process.env.META_CATALOG_TOKEN;
      if (!catalogId || !token) return "skip";
      // Si Meta responde con un error se deja subir para que quede escrito en «Pasos de datos» (el mensaje de Meta no lleva la clave).
      const { empty } = await syncMetaSets({ catalogId, token });
      // Sets sin productos todavía (Meta no lee aún las etiquetas): se reintenta en la próxima corrida.
      return empty > 0 ? "later" : "done";
    },
  },
  {
    // Públicos de remarketing de Meta (uno por set: vieron o agregaron al carrito y no compraron). No crea campañas ni gasta. Espera las variables de Meta.
    id: "lapalmeraviajera:049-publicos-de-remarketing",
    independent: true,
    async run() {
      const { META_CATALOG_ID: catalogId, META_CATALOG_TOKEN: token, META_AD_ACCOUNT_ID: accountId, META_PIXEL_ID: pixelId } = process.env;
      // Apagado (2026-12-21): Meta responde «(#10) la aplicación no tiene permiso» al crear públicos con esta app (falta acceso avanzado a la API de anuncios). El público se elige al crear la campaña de catálogo. Se enciende con META_CREATE_AUDIENCES=1.
      if (process.env.META_CREATE_AUDIENCES !== "1") return "done";
      if (!catalogId || !token || !accountId || !pixelId) return "skip";
      const { missingSets } = await syncMetaAudiences({ catalogId, token, accountId, pixelId });
      // Sets que aún no existen (el paso 048 los crea): se reintenta en la próxima corrida.
      return missingSets > 0 ? "later" : "done";
    },
  },
  {
    // Prueba de permisos: una campaña vacía y APAGADA («Prueba de permisos»), sin presupuesto ni anuncios. Si Meta la rechaza, el error queda en Pasos de datos.
    id: "lapalmeraviajera:050-prueba-campana-apagada",
    independent: true,
    async run() {
      const { META_CATALOG_TOKEN: token, META_AD_ACCOUNT_ID: accountId } = process.env;
      if (!token || !accountId) return "skip";
      await createPausedTestCampaign({ accountId, token, name: "Prueba de permisos · apagada" });
      return "done";
    },
  },
  {
    // Menú de la reforma: Todas las postales · Temas · Destinos · Series de 6 postales · Mayoristas; «Aves y animales» juntos; sin «Ciudades y regiones»; Destinos con solo 6 ciudades y «Ver todos».
    id: "lapalmeraviajera:051-menu-reforma",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await organizeMenuV2(brandId);
      return "done";
    },
  },
  {
    // Texto para Google y WhatsApp (sin «ilustradas») y «Explorar» en la barra de abajo del celular.
    id: "lapalmeraviajera:052-textos-google-y-barra",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraTextosGoogle(brandId);
      return "done";
    },
  },
  {
    // Portada: «Explora a tu manera» después del carrusel, frase de marca después de los productos, sin precios en el texto de las series.
    id: "lapalmeraviajera:053-portada-explora",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraPortadaV2(brandId);
    },
  },
  {
    // Fila de series de la portada con una serie de cada colección (en vez de las mismas 3 en todos los estilos).
    id: "lapalmeraviajera:054-series-variadas",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraSeriesVariadas(brandId);
      return "done";
    },
  },
  {
    // Junta colecciones (Vírgenes I y II, las tres de aves, flores, árboles y palmas, frutas y café, mar y aguas, pueblos, puertas y ventanas) y arregla el menú: Pueblos y puertas pasa a Destinos.
    id: "lapalmeraviajera:055-unir-colecciones",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await mergeStoreCollections(brandId);
      await organizeMenuV3(brandId);
      return "done";
    },
  },
  {
    // Decisión de la marca (2026-12-21): «Destinos» es un submenú de «Temas» (primero entre sus hijos), no un ítem de arriba.
    id: "lapalmeraviajera:056-destinos-dentro-de-temas",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await moveDestinosIntoTemas(brandId);
      return "done";
    },
  },
  {
    // Colecciones «de todo» (Todo lo religioso, Todas las aves y animales, Toda la naturaleza) y menú en orden alfabético con «Ver todo…» primero; Aves y animales dentro de Naturaleza.
    id: "lapalmeraviajera:057-ver-todo-y-orden-alfabetico",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await groupStoreCollections(brandId);
      await organizeMenuV4(brandId);
      return "done";
    },
  },
  {
    // Las cuatro colecciones de iglesias (Santuarios e iglesias I, Iglesias de Cartagena, Mompox, Tunja y Boyacá, Templos de Bogotá) pasan a una sola: «Santuarios e iglesias».
    id: "lapalmeraviajera:058-unir-iglesias",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await mergeStoreCollections(brandId, MERGE_PLANS_IGLESIAS);
      await organizeMenuIglesias(brandId);
      await organizeMenuV4(brandId);
      return "done";
    },
  },
  {
    // Portada: se oculta la sección «Series de 6 postales» y «Lo que encontré en el camino» va antes de «Explora a tu manera».
    id: "lapalmeraviajera:059-portada-sin-series-y-frase-primero",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraPortadaV3(brandId);
    },
  },
  {
    // Carrusel de portada: sin «ilustradas» ni precios en el texto, botones con nombre y las series de primero.
    id: "lapalmeraviajera:060-carrusel-textos-y-orden",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraHeroTextos(brandId);
    },
  },
  {
    // «Explora a tu manera»: cuarto recuadro, «Todas las postales».
    id: "lapalmeraviajera:061-explora-todas-las-postales",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraExploraTodas(brandId);
    },
  },
  {
    // Portada: «Encuentra tu postal» con una postal por recuadro (Religiosas, Naturaleza, Destinos, Todas las postales).
    id: "lapalmeraviajera:062-encuentra-tu-postal",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraEncuentraTuPostal(brandId);
    },
  },
  {
    // Menú sin «Temas»: Destinos, Naturaleza y Religiosas arriba; nombres cortos y «Ver todo…» primero.
    id: "lapalmeraviajera:063-menu-sin-temas",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await organizeMenuV5(brandId);
      return "done";
    },
  },
  {
    // Arregla el 060: los banners del carrusel (16:9 con el texto pintado) van sin texto ni botón; con texto se cortan en el celular.
    id: "lapalmeraviajera:064-carrusel-solo-imagen",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraHeroSoloImagen(brandId);
    },
  },
  {
    // Portada: se ocultan la fila «Postales» y los bloques grandes de Santa Marta Clásica y Vírgenes de Colombia.
    id: "lapalmeraviajera:065-portada-sin-filas",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraPortadaSinFilas(brandId);
      return "done";
    },
  },
  {
    // «Todo lo religioso», «Todas las aves y animales» y «Toda la naturaleza» solo con postales sueltas; y otra foto para el recuadro «Todas las postales».
    id: "lapalmeraviajera:066-todo-solo-postales-y-foto",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraTodoSoloPostales(brandId);
      return applyPalmeraTodasImagen(brandId);
    },
  },
  {
    // Menú: «Aves y animales» es un submenú dentro de «Naturaleza» (plantas por un lado, animales por otro).
    id: "lapalmeraviajera:067-naturaleza-con-aves-y-animales",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await organizeMenuV6(brandId);
      return "done";
    },
  },
  {
    // Portada: «¿Qué postal buscas hoy?» con textos nuevos y debajo el banner «Colecciones para enamorarse».
    id: "lapalmeraviajera:068-banner-de-colecciones",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraColeccionesBanner(brandId);
    },
  },
  {
    // «¿Qué postal buscas hoy?»: micro-enlace «Ver postales →» en cada recuadro.
    id: "lapalmeraviajera:069-ver-postales",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraVerPostales(brandId);
    },
  },
  {
    // Portada: se oculta el carrusel y «Lo que encontré en el camino» queda de primero.
    id: "lapalmeraviajera:070-portada-sin-carrusel",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraSinCarrusel(brandId);
    },
  },
  {
    // Portada: «¿Qué postal buscas hoy?» de primero; recuadros: Naturaleza, Destinos, Religiosas, Todas las postales.
    id: "lapalmeraviajera:071-que-buscas-primero",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraQueBuscasPrimero(brandId);
    },
  },
  {
    // Banner de colecciones: «Una colección, una pared» con líneas «Para…».
    id: "lapalmeraviajera:072-colecciones-textos-b",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraColeccionesTextosB(brandId);
    },
  },
  {
    // Banner de colecciones: más colecciones en la fila (árboles, mariposas, Navidad, ciudades…).
    id: "lapalmeraviajera:073-colecciones-mas",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraColeccionesMas(brandId);
    },
  },
  {
    // Portada: «¿No encontraste lo que buscabas?» (buscador con ideas) antes de Mayoristas.
    id: "lapalmeraviajera:074-buscador",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraBuscador(brandId);
    },
  },
  {
    // Nombres cortos de las colecciones (Cartagena, Bogotá, Aves, Flores…) para la página de colecciones.
    id: "lapalmeraviajera:075-nombres-cortos",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraNombresCortos(brandId);
      return "done";
    },
  },
  {
    // Franja de Mayoristas como vitrina: postales sobre una repisa y el texto «Postales al por mayor».
    id: "lapalmeraviajera:076-mayoristas-vitrina",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraMayoristasVitrina(brandId);
    },
  },
  {
    // Portada: franjas de color alternadas (crema, arena, crema, rosado suave, arena) para separar cada sección.
    id: "lapalmeraviajera:077-portada-franjas",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraFranjas(brandId);
    },
  },
  {
    // Pie de página: logo con el nombre, frase y tres columnas de enlaces (Explora, Tienda, Ayuda).
    id: "lapalmeraviajera:078-pie-de-pagina",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraPieDePagina(brandId);
    },
  },
  {
    // Retira del catálogo la colección de Navidad (postales, series, surtidos, menú) y todo lo de estilo Grabado antiguo.
    id: "lapalmeraviajera:079-retirar-navidad-y-grabado",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await retireFromCatalog(brandId);
      return "done";
    },
  },
  {
    // Todo enlace «Mayoristas» (menú, portada, barra del celular) lleva a /coleccion/mayoristas.
    id: "lapalmeraviajera:080-mayoristas-enlaces",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraMayoristasEnlaces(brandId);
      return "done";
    },
  },
  {
    // Franja «montaje»: dos cintas de postales que se deslizan solas, encima de «¿Qué postal buscas hoy?».
    id: "lapalmeraviajera:081-montaje-de-postales",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraMontaje(brandId);
    },
  },
  {
    // Surtidos mayoristas solo de 36 (6 de cada diseño): se quitan los tamaños de 72 y 144.
    id: "lapalmeraviajera:082-surtido-unico",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraSurtidoUnico(brandId);
      return "done";
    },
  },
  {
    // Prueba: borra el título «Surtido Starter» de las fotos de 3 surtidos (la foto original se conserva).
    id: "lapalmeraviajera:083-retoque-surtidos-piloto",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      const nota = await applyPalmeraRetoqueSurtidos(brandId, RETOQUE_PILOTO_SLUGS);
      return nota === null ? "later" : "done";
    },
  },
  {
    // «Aves y animales» queda como un solo enlace en el menú (sin submenú).
    id: "lapalmeraviajera:084-aves-sin-submenu",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraAvesSinSubmenu(brandId);
    },
  },
  {
    // Borra el título «Surtido Starter» de las fotos de TODOS los surtidos (las originales se conservan).
    id: "lapalmeraviajera:085-retoque-surtidos-todos",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      const nota = await applyPalmeraRetoqueSurtidos(brandId, "todos");
      return nota === null ? "later" : "done";
    },
  },
  {
    // Sección «Postales sueltas» en la portada, con el diseño de «Una colección, una pared», justo encima de ella.
    id: "lapalmeraviajera:086-postales-sueltas-portada",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraPostalesSueltas(brandId);
    },
  },
  {
    // «Postales sueltas» de la portada sin precios (el paso 086 ya corrió con precio): se vuelve a armar.
    id: "lapalmeraviajera:087-postales-sueltas-sin-precio",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraPostalesSueltas(brandId);
    },
  },
  {
    // «Postales sueltas» de la portada: el estilo en rosado, en su propia línea debajo del nombre.
    id: "lapalmeraviajera:088-postales-sueltas-estilo-rosado",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraPostalesSueltas(brandId);
    },
  },
  {
    // «Postales sueltas» de la portada: ahora con una reserva de postales y 12 al azar en cada visita.
    id: "lapalmeraviajera:089-postales-sueltas-al-azar",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraPostalesSueltas(brandId);
    },
  },
  {
    // Menú de la tienda: «Series de 6 postales» pasa a llamarse «Colecciones enteras».
    id: "lapalmeraviajera:090-menu-colecciones-enteras",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      return applyPalmeraMenuColeccionesEnteras(brandId);
    },
  },
  {
    // Las colecciones enteras de «Santa Marta Clásica» no tenían categoría: se etiquetan con el lugar «Santa Marta».
    id: "lapalmeraviajera:091-surtidos-santa-marta-destino",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraSurtidosSantaMarta(brandId);
      return "done";
    },
  },
  {
    // Segunda pasada del borrado de «Surtido Starter» en las fotos de todas las colecciones enteras, con el analizador
    // corregido (la primera pasada, 085, dejó fuera las fotos de postales claras). Lo ya retocado se salta.
    id: "lapalmeraviajera:092-retoque-surtidos-segunda-pasada",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      const nota = await applyPalmeraRetoqueSurtidos(brandId, "todos");
      return nota === null ? "later" : "done";
    },
  },
  {
    // La foto de la ventana de bienvenida salía rota (seguía en Vercel Blob, pausado): se enlaza a su origen y se copia a R2.
    id: "lapalmeraviajera:093-foto-ventana-bienvenida",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraPopupFoto(brandId);
      const result = await rehostImages(brandId, { limit: 8 });
      return result.storageDown ? "later" : "done";
    },
  },
  {
    // Zona de envío «Destinos especiales» ($30.000, sin envío gratis) para San Andrés, Amazonas, Guainía, Vaupés,
    // Vichada y Putumayo. Monto provisional hasta cotizar en Envia.
    id: "lapalmeraviajera:094-zona-destinos-especiales",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraZonaDestinosEspeciales(brandId);
      return "done";
    },
  },
  {
    // Envío nacional de $15.000 a $18.000 (pedido del 2026-12-29, tras cotizar en Envia).
    id: "lapalmeraviajera:095-envio-nacional-18000",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await applyPalmeraEnvioNacional(brandId);
      return "done";
    },
  },
  {
    // El nombre de la tienda con mayúsculas (pedido del 2026-12-29): sale así en el remitente y el pie de los correos. Solo si hoy está en minúsculas.
    id: "lapalmeraviajera:097-nombre-con-mayusculas",
    independent: true,
    async run() {
      const brandId = await palmeraBrandId();
      if (!brandId) return "skip";
      await prisma.brandProfile.updateMany({ where: { id: brandId, companyName: { in: ["la palmera viajera", "La palmera viajera", "La Palmera viajera"] } }, data: { companyName: "La Palmera Viajera" } });
      return "done";
    },
  },
  {
    // Sets del catálogo de Meta iguales al menú (pedido del 2026-12-29): quita «Pueblos y puertas» como tema y suma Boyacá, Pueblos de Colombia y Puertas y ventanas de Colombia. Espera las variables de Meta.
    id: "lapalmeraviajera:096-sets-de-meta-como-el-menu",
    independent: true,
    async run() {
      const catalogId = process.env.META_CATALOG_ID;
      const token = process.env.META_CATALOG_TOKEN;
      if (!catalogId || !token) return "skip";
      const { empty } = await syncMetaSets({ catalogId, token });
      return empty > 0 ? "later" : "done";
    },
  },
  // Cada colección nueva (lapalmeraviajera-colecciones.ts): se publica, se
  // suben sus fotos desde Drive y sale a la venta.
  ...NEW_COLLECTIONS.filter((spec) => !RETIRED_COLLECTION_PREFIXES.includes(spec.prefix)).flatMap((spec): DataStep[] => [
    {
      id: `lapalmeraviajera:coleccion-${spec.prefix}-armar`,
      independent: true,
      async run() {
        const brandId = await palmeraBrandId();
        if (!brandId) return "skip";
        await publishCollectionSpec(brandId, spec);
        return "done";
      },
    },
    {
      id: `lapalmeraviajera:coleccion-${spec.prefix}-fotos`,
      independent: true,
      async run({ deadline }) {
        const brandId = await palmeraBrandId();
        if (!brandId) return "skip";
        const skip: string[] = [];
        // Como mucho 4 minutos por colección en cada corrida: así las colecciones que siguen también se crean y
        // el copiado avanza en todas, en vez de que una sola se coma todo el tiempo.
        const stopAt = Math.min(deadline, Date.now() + 4 * 60_000);
        while (Date.now() < stopAt) {
          // 12 fotos por vuelta, 4 a la vez: una colección trae cientos y el copiado debe terminar en el mismo despliegue.
          const result = await importLaPalmeraPhotos(brandId, { skip, limit: 12, concurrency: 4 });
          skip.push(...result.failed);
        if (result.storageDown) return "later"; // el almacenamiento de fotos no responde: se reintenta en otra corrida
          if (result.remaining === 0) return skip.length === 0 ? "done" : "later";
          if (result.saved === 0 && result.failed.length === 0) return "later";
        }
        return "later";
      },
    },
    {
      id: `lapalmeraviajera:coleccion-${spec.prefix}-publicar`,
      independent: true,
      async run() {
        const brandId = await palmeraBrandId();
        if (!brandId) return "skip";
        const { waitingForPhotos } = await publishLaPalmeraProducts(brandId, null);
        return waitingForPhotos === 0 ? "done" : "later";
      },
    },
  ]),
];

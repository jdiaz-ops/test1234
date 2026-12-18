import type { CollectionSpec } from "@/server/services/store-presets/lapalmeraviajera-catalog";

/// Las colecciones NUEVAS de La Palmera Viajera, en el orden en que salen.
/// Cada una se publica sola al desplegar (ver data-steps). La Colección 1
/// (Santa Marta Clásica, prefijo SMC) se armó antes de este sistema (ver
/// lapalmeraviajera.ts) y no va acá.
///
/// Para agregar una: copiar el bloque de la guía (docs/la-palmera-viajera-
/// guia-de-catalogo.md), con el prefijo, los 6 diseños y los ids de las
/// fotos de Drive.
export const NEW_COLLECTIONS: CollectionSpec[] = [];

import type { CollectionSpec } from "@/server/services/store-presets/lapalmeraviajera-catalog";

/// Las colecciones NUEVAS de La Palmera Viajera, en el orden en que salen.
/// Cada una se publica sola al desplegar (ver data-steps). La Colección 1
/// (Santa Marta Clásica, prefijo SMC) se armó antes de este sistema (ver
/// lapalmeraviajera.ts) y no va acá.
///
/// Para agregar una: copiar el bloque de la guía (docs/la-palmera-viajera-
/// guia-de-catalogo.md), con el prefijo, los 6 diseños y los ids de las
/// fotos de Drive.
export const NEW_COLLECTIONS: CollectionSpec[] = [
  {
    // Colección 12 (pedido del 2026-12-19): 5 estilos, 30 postales, 5 kits y 15
    // packs. Las fotos llegan después (hasta entonces todo queda en borrador).
    prefix: "VIR",
    name: "Vírgenes de Colombia",
    slug: "virgenes-de-colombia",
    kind: "tema",
    group: "Religiosas",
    description: "Seis advocaciones marianas de Colombia, de Chiquinquirá a Milagro, en cinco estilos.",
    designs: ["Virgen de Chiquinquirá", "Virgen de Las Lajas", "Virgen del Carmen", "Virgen de la Candelaria", "Virgen de Torcoroma", "Virgen del Milagro"],
    styles: ["A", "B", "C", "D", "E"],
    initialStock: 100,
  },
];

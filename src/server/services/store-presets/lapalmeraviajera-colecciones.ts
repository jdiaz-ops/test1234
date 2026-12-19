import type { CollectionSpec } from "@/server/services/store-presets/lapalmeraviajera-catalog";

/// Las colecciones NUEVAS de La Palmera Viajera, en el orden en que salen.
/// Cada una se publica sola al desplegar (ver data-steps). La Colección 1
/// (Santa Marta Clásica, prefijo SMC) se armó antes de este sistema (ver
/// lapalmeraviajera.ts) y no va acá.
///
/// Para agregar una: copiar el bloque de la guía (docs/la-palmera-viajera-
/// guia-de-catalogo.md), con el prefijo, los 6 diseños y los ids de las
/// fotos de Drive.
/// Las fotos de la Colección 12 llegaron por GitHub (rama fotos-vir-canva,
/// carpeta fotos-vir/) y se copian a Marcolini al desplegar (rehostImages). Esa
/// rama se borra cuando ya están copiadas, así que no se usa para mostrar nada.
const VIR_RAW = "https://raw.githubusercontent.com/jdiaz-ops/test1234/fotos-vir-canva/fotos-vir";
const VIR_STYLES = ["A", "B", "C", "D", "E"];
const virPhotos = Object.fromEntries(
  VIR_STYLES.flatMap((s) => [1, 2, 3, 4, 5, 6].map((n) => [`${s}${n}`, [`${VIR_RAW}/postales/VIR-${s}${n}.png`]])),
);
/// Kit: 4 fotos (portada, qué incluye, frente y reverso, escritorio). Pack: 1 foto por tamaño.
const virListingPhotos = Object.fromEntries(
  VIR_STYLES.flatMap((s) => [
    [`${s}-KIT`, [1, 2, 3, 4].map((n) => `${VIR_RAW}/VIR-${s}-KIT-${n}.png`)],
    ...["P36", "P72", "P144"].map((t) => [`${s}-${t}`, [`${VIR_RAW}/VIR-${s}-${t}.png`]]),
  ]),
);

export const NEW_COLLECTIONS: CollectionSpec[] = [
  {
    // Colección 12 (pedido del 2026-12-19): 5 estilos, 30 postales, 5 kits y 15
    // packs. Sale a la venta cuando sus fotos ya están copiadas a Marcolini.
    prefix: "VIR",
    name: "Vírgenes de Colombia",
    slug: "virgenes-de-colombia",
    kind: "tema",
    group: "Religiosas",
    description: "Seis advocaciones marianas de Colombia, de Chiquinquirá a Milagro, en cinco estilos.",
    designs: ["Virgen de Chiquinquirá", "Virgen de Las Lajas", "Virgen del Carmen", "Virgen de la Candelaria", "Virgen de Torcoroma", "Virgen del Milagro"],
    styles: VIR_STYLES,
    photos: virPhotos,
    listingPhotos: virListingPhotos,
    initialStock: 100,
  },
];

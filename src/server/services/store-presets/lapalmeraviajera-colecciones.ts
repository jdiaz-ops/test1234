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

/// Colección 21 (pedido del 2026-12-19): Aves de la Sierra Nevada, prefijo AVE.
/// Sus fotos están en la rama fotos-vir-canva, carpeta fotos-ave/, y se copian a
/// Marcolini al desplegar. Cada postal lleva la postal limpia y sus 6 fotos; cada
/// serie, sus 4 fotos + la pared + las 6 portadas; cada surtido, la imagen de su
/// tamaño + escritorio y frente/reverso de la serie + la pared + las 6 portadas.
const AVE_RAW = "https://raw.githubusercontent.com/jdiaz-ops/test1234/fotos-vir-canva/fotos-ave";
const aveUrl = (path: string) => `${AVE_RAW}/${path.split("/").map(encodeURIComponent).join("/")}`;
const AVE_STYLES = ["A", "B", "C", "D", "E"];
const AVE_STYLE_FOLDER: Record<string, string> = { A: "Óleo", B: "Serigrafía", C: "Minimal", D: "Lámina de naturalista", E: "Papel recortado" };
const AVE_FOTOS = ["Portada", "Frente y reverso", "Medidas", "Escritorio", "Repisa", "Regalo"];
const AVE_TAMANOS = [
  { code: "P36", file: "S36 Surtido Starter 36 postales" },
  { code: "P72", file: "S72 Surtido Tienda 72 postales" },
  { code: "P144", file: "S144 Surtido Mayorista 144 postales" },
];
const avePared = aveUrl("4 Pared de la coleccion/AVE-A pared de postales.jpg");
const avePhotos = Object.fromEntries(
  AVE_STYLES.flatMap((l) =>
    [1, 2, 3, 4, 5, 6].map((n) => [`${l}${n}`, [aveUrl(`postales/AVE-${l}${n}.png`), ...AVE_FOTOS.map((f, i) => aveUrl(`1 Postales sueltas/AVE-${l}${n}/AVE-${l}${n} foto ${i + 1} ${f}.jpg`))]]),
  ),
);
const aveListingPhotos = Object.fromEntries(
  AVE_STYLES.flatMap((l) => {
    const serie = (file: string) => aveUrl(`2 Series de 6/AVE-${l} Serie ${AVE_STYLE_FOLDER[l]}/${file}`);
    const portadas = [1, 2, 3, 4, 5, 6].map((n) => serie(`AVE-${l}${n} portada.jpg`));
    const fotosSerie = [serie(`AVE-${l} Serie foto 1 Portada.jpg`), serie(`AVE-${l} Serie foto 2 Qué incluye.jpg`), serie(`AVE-${l} Serie foto 3 Frente y reverso.jpg`), serie(`AVE-${l} Serie foto 4 Escritorio.jpg`)];
    return [
      [`${l}-KIT`, [...fotosSerie, avePared, ...portadas]],
      ...AVE_TAMANOS.map((t) => [`${l}-${t.code}`, [aveUrl(`3 Surtidos mayoristas/AVE-${l} Surtido ${AVE_STYLE_FOLDER[l]}/AVE-${l}-${t.file}.jpg`), fotosSerie[2], fotosSerie[3], avePared, ...portadas]]),
    ];
  }),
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
  {
    // Colección 21 (pedido del 2026-12-19): 5 estilos, 30 postales, 5 series y 15
    // surtidos. D y E se llaman distinto que en Vírgenes de Colombia (styleNames).
    prefix: "AVE",
    name: "Aves de la Sierra Nevada",
    slug: "aves-de-la-sierra-nevada",
    kind: "tema",
    group: "Aves",
    description: "Seis aves de la Sierra Nevada de Santa Marta, del colibrí ala de sable al cóndor andino, en cinco estilos.",
    designs: ["Colibrí ala de sable", "Tucán caribeño", "Colibrí astral", "Cotorra de Santa Marta", "Guacamaya verde", "Cóndor andino"],
    styles: AVE_STYLES,
    styleNames: { D: "Lámina de naturalista", E: "Papel recortado" },
    styleLooks: {
      A: "pintadas al óleo, con colores profundos y luz de montaña",
      D: "como láminas de naturalista, con trazo fino y cada detalle del plumaje",
      E: "en papel recortado, con capas de color y relieve",
    },
    photos: avePhotos,
    listingPhotos: aveListingPhotos,
    wall: avePared,
    initialStock: 100,
  },
];

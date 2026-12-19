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

/// Fotos que viven en el repo (rama fotos-vir-canva) con la estructura de las
/// colecciones de aves: carpeta `fotos-{prefijo en minúscula}/`, 5 estilos, y se
/// copian a Marcolini al desplegar. Cada postal lleva la postal limpia + sus 6
/// fotos; cada serie, sus 4 fotos + la pared + las 6 portadas; cada tamaño de
/// surtido, su imagen + frente y reverso + escritorio de la serie + la pared +
/// las 6 portadas. La pared es la imagen de la colección.
const REPO_RAW = "https://raw.githubusercontent.com/jdiaz-ops/test1234/fotos-vir-canva";
const BIRD_STYLES = ["A", "B", "C", "D", "E"];
const BIRD_STYLE_FOLDER: Record<string, string> = { A: "Óleo", B: "Serigrafía", C: "Minimal", D: "Lámina de naturalista", E: "Papel recortado" };
const BIRD_FOTOS = ["Portada", "Frente y reverso", "Medidas", "Escritorio", "Repisa", "Regalo"];
const BIRD_TAMANOS = [
  { code: "P36", file: "S36 Surtido Starter 36 postales" },
  { code: "P72", file: "S72 Surtido Tienda 72 postales" },
  { code: "P144", file: "S144 Surtido Mayorista 144 postales" },
];
function repoPhotos(prefix: string) {
  const url = (path: string) => `${REPO_RAW}/fotos-${prefix.toLowerCase()}/${path.split("/").map(encodeURIComponent).join("/")}`;
  const pared = url(`4 Pared de la coleccion/${prefix}-A pared de postales.jpg`);
  const photos = Object.fromEntries(
    BIRD_STYLES.flatMap((l) =>
      [1, 2, 3, 4, 5, 6].map((n) => [`${l}${n}`, [url(`postales/${prefix}-${l}${n}.png`), ...BIRD_FOTOS.map((f, i) => url(`1 Postales sueltas/${prefix}-${l}${n}/${prefix}-${l}${n} foto ${i + 1} ${f}.jpg`))]]),
    ),
  );
  const listingPhotos = Object.fromEntries(
    BIRD_STYLES.flatMap((l) => {
      const serie = (file: string) => url(`2 Series de 6/${prefix}-${l} Serie ${BIRD_STYLE_FOLDER[l]}/${file}`);
      const portadas = [1, 2, 3, 4, 5, 6].map((n) => serie(`${prefix}-${l}${n} portada.jpg`));
      const fotosSerie = [serie(`${prefix}-${l} Serie foto 1 Portada.jpg`), serie(`${prefix}-${l} Serie foto 2 Qué incluye.jpg`), serie(`${prefix}-${l} Serie foto 3 Frente y reverso.jpg`), serie(`${prefix}-${l} Serie foto 4 Escritorio.jpg`)];
      return [
        [`${l}-KIT`, [...fotosSerie, pared, ...portadas]],
        ...BIRD_TAMANOS.map((t) => [`${l}-${t.code}`, [url(`3 Surtidos mayoristas/${prefix}-${l} Surtido ${BIRD_STYLE_FOLDER[l]}/${prefix}-${l}-${t.file}.jpg`), fotosSerie[2], fotosSerie[3], pared, ...portadas]]),
      ];
    }),
  );
  return { photos, listingPhotos, wall: pared };
}
const BIRD_STYLE_NAMES = { D: "Lámina de naturalista", E: "Papel recortado" };
const BIRD_STYLE_LOOKS = {
  D: "como láminas de naturalista, con trazo fino y cada detalle del plumaje",
  E: "en papel recortado, con capas de color y relieve",
};
const ave = repoPhotos("AVE");
const avc = repoPhotos("AVC");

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
    styles: BIRD_STYLES,
    styleNames: BIRD_STYLE_NAMES,
    styleLooks: { A: "pintadas al óleo, con colores profundos y luz de montaña", ...BIRD_STYLE_LOOKS },
    photos: ave.photos,
    listingPhotos: ave.listingPhotos,
    wall: ave.wall,
    initialStock: 100,
  },
  {
    // Colección 22 (pedido del 2026-12-19): Aves emblemáticas de Colombia, prefijo AVC.
    // Mismos 5 estilos que AVE (D y E con nombre propio). Una frase corta por ave, sin datos inventados.
    prefix: "AVC",
    name: "Aves emblemáticas de Colombia",
    slug: "aves-emblematicas-de-colombia",
    kind: "tema",
    group: "Aves",
    description: "Seis aves emblemáticas de Colombia, del loro orejiamarillo al flamenco rosado, en cinco estilos.",
    designs: ["Loro orejiamarillo", "Gallito de roca", "Colibrí pico de espada", "Quetzal cabecidorado", "Águila arpía", "Flamenco rosado"],
    designNotes: [
      "Un loro de los Andes.",
      "Un gallito de roca de los Andes.",
      "Un colibrí del páramo andino.",
      "Un quetzal del bosque de nubes.",
      "Un águila de la Amazonía.",
      "Un flamenco de La Guajira.",
    ],
    styles: BIRD_STYLES,
    styleNames: BIRD_STYLE_NAMES,
    styleLooks: { A: "pintadas al óleo, con colores profundos y mucha luz", ...BIRD_STYLE_LOOKS },
    photos: avc.photos,
    listingPhotos: avc.listingPhotos,
    wall: avc.wall,
    initialStock: 100,
  },
];

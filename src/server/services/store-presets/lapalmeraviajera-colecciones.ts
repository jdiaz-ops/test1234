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
const VIR_STYLE_FOLDER: Record<string, string> = { A: "Óleo", B: "Serigrafía", C: "Minimal", D: "Vitral", E: "Retablo popular" };
const VIR_FOTOS_APOYO = ["Portada", "Frente y reverso", "Medidas", "Escritorio", "Repisa"];
const virUrl = (path: string) => `${VIR_RAW}/${path.split("/").map(encodeURIComponent).join("/")}`;
const virPared = virUrl("4 Pared de la coleccion/VIR-A pared de postales.jpg");
/// Postal: la postal con su etiqueta y 5 fotos de apoyo (1 portada, 2 frente y reverso, 3 medidas, 4 escritorio, 5 repisa).
const virPhotos = Object.fromEntries(
  VIR_STYLES.flatMap((s) =>
    [1, 2, 3, 4, 5, 6].map((n) => [
      `${s}${n}`,
      [`${VIR_RAW}/postales/VIR-${s}${n}.png`, ...VIR_FOTOS_APOYO.map((f, i) => virUrl(`1 Postales sueltas/VIR-${s}${n}/VIR-${s}${n} foto ${i + 1} ${f}.jpg`))],
    ]),
  ),
);
/// Serie: 4 fotos + la pared + las 6 portadas. Surtido: la imagen del tamaño + frente y reverso y escritorio de la serie + la pared + las 6 portadas.
const virListingPhotos = Object.fromEntries(
  VIR_STYLES.flatMap((s) => {
    const portadas = [1, 2, 3, 4, 5, 6].map((n) => virUrl(`2 Series de 6/VIR-${s} Serie ${VIR_STYLE_FOLDER[s]}/VIR-${s}${n} portada.jpg`));
    // Archivos con el vocabulario nuevo (2026-12-20): VIR-A-SERIE-1..4 y VIR-A-S36, S72, S144.
    const serie = [1, 2, 3, 4].map((n) => `${VIR_RAW}/VIR-${s}-SERIE-${n}.png`);
    return [
      // La pared de postales es solo del estilo Óleo (A): en los demás estilos no va (mostraba postales de otro estilo).
      [`${s}-KIT`, [...serie, ...(s === "A" ? [virPared] : []), ...portadas]],
      ...[["P36", "S36"], ["P72", "S72"], ["P144", "S144"]].map(([t, file]) => [`${s}-${t}`, [`${VIR_RAW}/VIR-${s}-${file}.png`, serie[2], serie[3], ...(s === "A" ? [virPared] : []), ...portadas]]),
    ];
  }),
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
function repoPhotos(prefix: string, fotos: string[] = BIRD_FOTOS, folders: Record<string, string> = BIRD_STYLE_FOLDER, postalExt = "png") {
  const url = (path: string) => `${REPO_RAW}/fotos-${prefix.toLowerCase()}/${path.split("/").map(encodeURIComponent).join("/")}`;
  const pared = url(`4 Pared de la coleccion/${prefix}-A pared de postales.jpg`);
  const photos = Object.fromEntries(
    BIRD_STYLES.flatMap((l) =>
      [1, 2, 3, 4, 5, 6].map((n) => [`${l}${n}`, [url(`postales/${prefix}-${l}${n}.${postalExt}`), ...fotos.map((f, i) => url(`1 Postales sueltas/${prefix}-${l}${n}/${prefix}-${l}${n} foto ${i + 1} ${f}.jpg`))]]),
    ),
  );
  const listingPhotos = Object.fromEntries(
    BIRD_STYLES.flatMap((l) => {
      const serie = (file: string) => url(`2 Series de 6/${prefix}-${l} Serie ${folders[l]}/${file}`);
      const portadas = [1, 2, 3, 4, 5, 6].map((n) => serie(`${prefix}-${l}${n} portada.jpg`));
      const fotosSerie = [serie(`${prefix}-${l} Serie foto 1 Portada.jpg`), serie(`${prefix}-${l} Serie foto 2 Qué incluye.jpg`), serie(`${prefix}-${l} Serie foto 3 Frente y reverso.jpg`), serie(`${prefix}-${l} Serie foto 4 Escritorio.jpg`)];
      return [
        // La pared de postales es solo del estilo Óleo (A): en los demás estilos no va (mostraba postales de otro estilo).
        [`${l}-KIT`, [...fotosSerie, ...(l === "A" ? [pared] : []), ...portadas]],
        ...BIRD_TAMANOS.map((t) => [`${l}-${t.code}`, [url(`3 Surtidos mayoristas/${prefix}-${l} Surtido ${folders[l]}/${prefix}-${l}-${t.file}.jpg`), fotosSerie[2], fotosSerie[3], ...(l === "A" ? [pared] : []), ...portadas]]),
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
/// Las colecciones de animales (23 a 25) ya no llevan la foto 6 «Regalo»: 5 fotos por postal.
const ANIMAL_FOTOS = BIRD_FOTOS.slice(0, 5);
const fan = repoPhotos("FAN", ANIMAL_FOTOS);
const fag = repoPhotos("FAG", ANIMAL_FOTOS);
const far = repoPhotos("FAR", ANIMAL_FOTOS);
/// Cómo se describe cada estilo de D y E en las colecciones 26 a 33.
const STYLE_LOOK_BY_NAME: Record<string, string> = {
  Vitral: "en vitral, con colores que brillan como luz a través del cristal",
  "Retablo popular": "en retablo popular, con color pleno y mucha devoción",
  "Papel recortado": BIRD_STYLE_LOOKS.E,
  "Lámina botánica": "como láminas botánicas, con trazo fino y cada detalle de la planta",
  "Lámina de naturalista": BIRD_STYLE_LOOKS.D,
  "Lámina de museo": "como láminas de museo, con trazo fino y colores sobrios",
  "Grabado antiguo": "como grabados antiguos, con trazo fino y líneas cruzadas",
  "Estampita antigua": "como estampitas antiguas, con borde de encaje y color suave",
  "Cartel de fiesta antiguo": "como carteles de fiesta antiguos, con letras grandes y colores vivos",
};
const ANIMAL_STYLE_LOOKS = { A: "pintadas al óleo, con colores profundos y mucha luz", ...BIRD_STYLE_LOOKS };
const animalCollection = (c: { prefix: string; name: string; slug: string; description: string; designs: string[]; designNotes: string[]; photos: ReturnType<typeof repoPhotos> }): CollectionSpec => ({
  prefix: c.prefix,
  name: c.name,
  slug: c.slug,
  kind: "tema",
  group: "Animales",
  description: c.description,
  designs: c.designs,
  designNotes: c.designNotes,
  styles: BIRD_STYLES,
  styleNames: BIRD_STYLE_NAMES,
  styleLooks: ANIMAL_STYLE_LOOKS,
  photos: c.photos.photos,
  listingPhotos: c.photos.listingPhotos,
  wall: c.photos.wall,
  initialStock: 100,
});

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
    wall: virPared,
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
  // Colecciones 23, 24 y 25 (pedido del 2026-12-20): animales de Colombia, grupo Animales, mismos 5 estilos que las aves.
  animalCollection({
    prefix: "FAN", name: "Mamíferos de Colombia", slug: "mamiferos-de-colombia",
    description: "Seis mamíferos de Colombia, del oso de anteojos al tigrillo, en cinco estilos.",
    designs: ["Oso de anteojos", "Jaguar", "Perezoso", "Tití cabeciblanco", "Danta de montaña", "Tigrillo"],
    designNotes: ["Un oso de anteojos de los Andes.", "Un jaguar de la Amazonía.", "Un perezoso del bosque tropical.", "Un tití cabeciblanco del Caribe colombiano.", "Una danta de montaña del páramo.", "Un tigrillo del bosque húmedo."],
    photos: fan,
  }),
  animalCollection({
    prefix: "FAG", name: "Vida de agua dulce y mar de Colombia", slug: "vida-de-agua-dulce-y-mar-de-colombia",
    description: "Seis animales de los ríos y los mares de Colombia, del delfín rosado al tiburón ballena, en cinco estilos.",
    designs: ["Delfín rosado", "Manatí", "Nutria gigante", "Tortuga carey", "Ballena jorobada", "Tiburón ballena"],
    designNotes: ["Un delfín rosado de la Amazonía.", "Un manatí del río Magdalena.", "Una nutria gigante de la Orinoquía.", "Una tortuga carey del Caribe.", "Una ballena jorobada del Pacífico.", "Un tiburón ballena del mar Caribe."],
    photos: fag,
  }),
  animalCollection({
    prefix: "FAR", name: "Reptiles y anfibios de Colombia", slug: "reptiles-y-anfibios-de-colombia",
    description: "Seis reptiles y anfibios de Colombia, de la rana dorada venenosa a la rana de cristal, en cinco estilos.",
    designs: ["Rana dorada venenosa", "Anaconda verde", "Iguana verde", "Caimán aguja", "Tortuga charapa", "Rana de cristal"],
    designNotes: ["Una rana dorada venenosa del Pacífico.", "Una anaconda verde de la Orinoquía.", "Una iguana verde del Caribe.", "Un caimán aguja del río Magdalena.", "Una tortuga charapa de la Amazonía.", "Una rana de cristal del bosque de nubes."],
    photos: far,
  }),
  ...[
    {
      prefix: "VIS", name: "Vírgenes de Colombia II", slug: "virgenes-de-colombia-ii", d: "Vitral", e: "Retablo popular",
      description: "Seis advocaciones marianas de Colombia, de Guadalupe a la Valvanera, en cinco estilos.",
      designs: ["Nuestra Señora de Guadalupe", "Virgen de las Nieves", "Nuestra Señora del Topo", "Virgen de las Mercedes", "Virgen de la Paz", "Virgen de la Valvanera"],
      designNotes: ["Una devoción de Santander.", "Una devoción de Girón.", "Una devoción de Tunja.", "Una devoción de Cartagena.", "Una devoción del Atlántico.", "Una devoción de Chía."],
    },
    {
      prefix: "SAT", name: "Santuarios e iglesias I", slug: "santuarios-e-iglesias-i", d: "Papel recortado", e: "Lámina de museo",
      description: "Seis santuarios y catedrales de Colombia, de la Catedral de Sal a la de Santa Marta, en cinco estilos.",
      designs: ["Catedral de Sal", "Santuario de Monserrate", "Catedral de la Asunción", "Basílica de Chiquinquirá", "Catedral Primada", "Catedral de Santa Marta"],
      designNotes: ["Está en Zipaquirá.", "Está en Bogotá.", "Está en Popayán.", "Está en Boyacá.", "Está en Bogotá.", "Está en Santa Marta."],
    },
    {
      prefix: "SAC", name: "Iglesias de Cartagena", slug: "iglesias-de-cartagena", d: "Grabado antiguo", e: "Papel recortado",
      description: "Seis iglesias y conventos de Cartagena, de la Catedral al Convento de la Popa, en cinco estilos.",
      designs: ["Catedral de Cartagena", "Iglesia de San Pedro Claver", "Iglesia de Santo Domingo", "Iglesia de la Santísima Trinidad", "Iglesia de San Roque", "Convento de la Popa"],
      designNotes: ["Está en Cartagena.", "Está en Cartagena.", "Está en Cartagena.", "Está en Getsemaní, Cartagena.", "Está en Cartagena.", "Está en Cartagena."],
    },
    {
      prefix: "SAM", name: "Mompox, Tunja y Boyacá", slug: "mompox-tunja-y-boyaca", d: "Grabado antiguo", e: "Estampita antigua",
      description: "Seis templos de Mompox, Tunja y Boyacá, de Santa Bárbara a la Basílica de Monguí, en cinco estilos.",
      designs: ["Iglesia de Santa Bárbara", "Iglesia de San Francisco", "Basílica de San Agustín", "Santa Clara la Real", "Santo Domingo", "Basílica de Monguí"],
      designNotes: ["Está en Mompox.", "Está en Mompox.", "Está en Mompox.", "Está en Tunja.", "Está en Tunja.", "Está en Monguí, Boyacá."],
    },
    {
      prefix: "SAO", name: "Templos de Bogotá", slug: "templos-de-bogota", d: "Grabado antiguo", e: "Cartel de fiesta antiguo",
      description: "Seis templos de Bogotá, de San Francisco a la Capilla del Sagrario, en cinco estilos.",
      designs: ["Iglesia de San Francisco", "Iglesia de San Ignacio", "Basílica del Voto Nacional", "Iglesia de la Veracruz", "Iglesia de las Nieves", "Capilla del Sagrario"],
      designNotes: ["Está en Bogotá.", "Está en Bogotá.", "Está en Bogotá.", "Está en Bogotá.", "Está en Bogotá.", "Está en Bogotá."],
    },
    {
      prefix: "FNV", name: "Navidad", slug: "navidad", d: "Papel recortado", e: "Cartel de fiesta antiguo",
      description: "Seis momentos de la Navidad colombiana, del Día de las Velitas a la Misa de Gallo, en cinco estilos.",
      designs: ["Día de las Velitas", "Novena de Aguinaldos", "Pesebre colombiano", "Buñuelos y natilla", "Alumbrados navideños", "Misa de Gallo"],
      designNotes: [],
    },
    {
      prefix: "FOB", name: "Objetos de devoción", slug: "objetos-de-devocion", d: "Lámina de museo", e: "Estampita antigua",
      description: "Seis objetos de la devoción popular, del rosario al altar doméstico, en cinco estilos.",
      designs: ["Rosario y escapulario", "Ex-votos y milagritos", "Veladoras", "Medalla milagrosa", "Estampas y novenas", "Altar doméstico"],
      designNotes: [],
    },
  ].map((c): CollectionSpec => {
    // Colecciones 26 a 33 (religiosas, 2026-12-20): mismos A Óleo, B Serigrafía y C Minimal; D y E cambian por colección.
    const folders = { ...BIRD_STYLE_FOLDER, D: c.d, E: c.e };
    const photos = repoPhotos(c.prefix, ANIMAL_FOTOS, folders);
    return {
      prefix: c.prefix,
      name: c.name,
      slug: c.slug,
      kind: "tema",
      group: "Religiosas",
      description: c.description,
      designs: c.designs,
      designNotes: c.designNotes,
      styles: BIRD_STYLES,
      styleNames: { D: c.d, E: c.e },
      styleLooks: { A: "pintadas al óleo, con colores profundos y mucha luz", D: STYLE_LOOK_BY_NAME[c.d], E: STYLE_LOOK_BY_NAME[c.e] },
      photos: photos.photos,
      listingPhotos: photos.listingPhotos,
      wall: photos.wall,
      initialStock: 100,
    };
  }),
  // Colecciones 37 a 46 (2026-12-20), familia Naturaleza: solo se publican nombres científicos y lugares ya verificados.
  ...[
    {
      prefix: "AVK", name: "Aves del Caribe", slug: "aves-del-caribe", d: "Lámina de naturalista", e: "Papel recortado",
      description: "Seis aves del Caribe colombiano, del pelícano pardo a la garza blanca, en cinco estilos.",
      designs: ["Pelícano pardo", "Espátula rosada", "Cardenal guajiro", "Fragata magnífica", "Martín pescador", "Garza blanca"],
      designNotes: ["Se ve en Santa Marta.", "", "Vive en La Guajira.", "", "Del manglar.", "De la Ciénaga Grande."],
    },
    {
      prefix: "FLO", name: "Orquídeas de Colombia", slug: "orquideas-de-colombia", d: "Lámina botánica", e: "Papel recortado",
      description: "Seis orquídeas de Colombia, de la flor de mayo a la Drácula platycrater, en cinco estilos.",
      designs: ["Flor de mayo", "Cattleya quadricolor", "Cattleya warscewiczii", "Cattleya dowiana", "Dama de noche", "Drácula platycrater"],
      designNotes: ["Cattleya trianae.", "Del Valle del Cauca.", "Del Magdalena.", "De los Andes.", "De San Andrés.", "Del Pacífico."],
    },
    {
      prefix: "FLT", name: "Flores tropicales", slug: "flores-tropicales", d: "Lámina botánica", e: "Papel recortado",
      description: "Seis flores tropicales, de la heliconia al jengibre antorcha, en cinco estilos.",
      designs: ["Heliconia", "Ave del paraíso", "Anturio", "Bromelia", "Cayena", "Jengibre antorcha"],
      designNotes: [],
    },
    {
      prefix: "FLE", name: "Flores de exportación y silleta", slug: "flores-de-exportacion-y-silleta", d: "Lámina botánica", e: "Papel recortado",
      description: "Seis flores de exportación y la silleta de flores, de la rosa a la hortensia, en cinco estilos.",
      designs: ["Rosa", "Clavel", "Astromelia", "Crisantemo", "Hortensia", "Silleta de flores"],
      designNotes: ["", "", "", "", "", "De Medellín."],
    },
    {
      prefix: "CFL", name: "Colibrí y su flor", slug: "colibri-y-su-flor", d: "Lámina de naturalista", e: "Papel recortado",
      description: "Seis colibríes, cada uno con su flor, en cinco estilos.",
      designs: ["Barbudito paramuno y frailejón", "Colibrí chillón y fucsia", "Cola de raqueta y bromelia", "Ermitaño y heliconia", "Zafiro de Goudot y afelandra", "Mango pechinegro y cayena"],
      designNotes: [],
    },
    {
      prefix: "PAL", name: "Palmas de Colombia", slug: "palmas-de-colombia", d: "Grabado antiguo", e: "Papel recortado",
      description: "Seis palmas de Colombia, de la palma de cera del Quindío a la palma de vino, en cinco estilos.",
      designs: ["Palma de cera del Quindío", "Cocotero", "Palma moriche", "Chontaduro", "Naidí", "Palma de vino"],
      designNotes: ["Del Valle de Cocora.", "Del Caribe.", "De los Llanos Orientales.", "Del Pacífico.", "Del Pacífico.", "Del Caribe."],
    },
    {
      prefix: "ARB", name: "Árboles emblemáticos", slug: "arboles-emblematicos", d: "Lámina botánica", e: "Retablo popular",
      description: "Seis árboles emblemáticos de Colombia, de la ceiba al roble andino, en cinco estilos.",
      designs: ["Ceiba", "Samán", "Guayacán amarillo", "Mangle rojo", "Ceiba bonga", "Roble andino"],
      designNotes: ["Del Caribe.", "Del Valle del Cauca.", "", "Del Caribe.", "Del Caribe.", "De Boyacá."],
    },
    {
      prefix: "MAP", name: "Mariposas de Colombia", slug: "mariposas-de-colombia", d: "Lámina de naturalista", e: "Papel recortado",
      description: "Seis mariposas de Colombia, de la morpho azul a la cola de golondrina, en cinco estilos.",
      designs: ["Morpho azul", "Mariposa 88", "Mariposa cristal", "Mariposa búho", "Mariposa heliconia", "Cola de golondrina"],
      designNotes: [],
    },
    {
      prefix: "FRU", name: "Frutas tropicales", slug: "frutas-tropicales", d: "Lámina botánica", e: "Papel recortado",
      description: "Seis frutas tropicales, del mango al mamoncillo, en cinco estilos.",
      designs: ["Mango", "Guanábana", "Pitahaya amarilla", "Lulo", "Maracuyá", "Mamoncillo"],
      designNotes: [],
    },
    {
      prefix: "CAC", name: "Café y cacao", slug: "cafe-y-cacao", d: "Grabado antiguo", e: "Lámina botánica",
      description: "Seis momentos del café y el cacao, de la rama de cafeto al chocolate con molinillo, en cinco estilos.",
      designs: ["Rama de cafeto", "Secado del café", "Tostión del café", "Taza de tinto", "Mazorca de cacao", "Chocolate con molinillo"],
      designNotes: ["Del Eje Cafetero.", "Del Eje Cafetero.", "", "", "", ""],
    },
  ].map((c): CollectionSpec => {
    const folders = { ...BIRD_STYLE_FOLDER, D: c.d, E: c.e };
    const photos = repoPhotos(c.prefix, ANIMAL_FOTOS, folders);
    return {
      prefix: c.prefix, name: c.name, slug: c.slug, kind: "tema", group: "Naturaleza", description: c.description,
      designs: c.designs, designNotes: c.designNotes, styles: BIRD_STYLES, styleNames: { D: c.d, E: c.e },
      styleLooks: { A: "pintadas al óleo, con colores profundos y mucha luz", D: STYLE_LOOK_BY_NAME[c.d], E: STYLE_LOOK_BY_NAME[c.e] },
      photos: photos.photos, listingPhotos: photos.listingPhotos, wall: photos.wall, initialStock: 100,
    };
  }),
  // Colecciones 47 a 57 (2026-12-20): ciudades y regiones, aguas y pueblos y puertas. Sus postales vienen en JPG.
  ...[
    {
      prefix: "CLA", name: "Colombia Clásica I", slug: "colombia-clasica-i", group: "Ciudades y regiones", d: "Grabado antiguo", e: "Papel recortado",
      description: "Seis paisajes de Colombia, del Cabo San Juan en el Tayrona a la playa de Nuquí, en cinco estilos.",
      designs: ["Cabo San Juan (Tayrona)", "Cañón del Chicamocha", "Caño Cristales", "Piedra del Peñol", "Desierto de la Tatacoa", "Playa de Nuquí"],
    },
    {
      prefix: "CTG", name: "Cartagena I", slug: "cartagena-i", group: "Ciudades y regiones", d: "Grabado antiguo", e: "Papel recortado",
      description: "Seis lugares de Cartagena, de la Torre del Reloj a Playa Blanca en Barú, en cinco estilos.",
      designs: ["Torre del Reloj", "Castillo San Felipe de Barajas", "Murallas al atardecer", "Getsemaní", "Islas del Rosario", "Playa Blanca (Barú)"],
    },
    {
      prefix: "BOG", name: "Bogotá I", slug: "bogota-i", group: "Ciudades y regiones", d: "Grabado antiguo", e: "Papel recortado",
      description: "Seis lugares de Bogotá, de La Candelaria a la Torre Colpatria, en cinco estilos.",
      designs: ["La Candelaria", "Capitolio Nacional", "Teatro Colón", "Quinta de Bolívar", "Museo del Oro", "Torre Colpatria"],
    },
    {
      prefix: "MED", name: "Medellín I", slug: "medellin-i", group: "Ciudades y regiones", d: "Grabado antiguo", e: "Papel recortado",
      description: "Seis lugares de Medellín, del Pueblito Paisa al Parque Arví, en cinco estilos.",
      designs: ["Pueblito Paisa", "Metrocable", "Orquideorama", "Palacio Rafael Uribe Uribe", "Edificio Coltejer", "Parque Arví"],
    },
    {
      prefix: "EJE", name: "Eje Cafetero I", slug: "eje-cafetero-i", group: "Ciudades y regiones", d: "Grabado antiguo", e: "Papel recortado",
      description: "Seis lugares del Eje Cafetero, del Valle de Cocora a la Reserva Río Blanco, en cinco estilos.",
      designs: ["Valle de Cocora", "Hacienda cafetera", "Termales de Santa Rosa de Cabal", "Laguna del Otún", "Willys en Salento", "Reserva Río Blanco"],
    },
    {
      prefix: "MAR", name: "Arrecifes y vida marina", slug: "arrecifes-y-vida-marina", group: "Naturaleza", d: "Lámina de naturalista", e: "Papel recortado",
      description: "Seis habitantes de los arrecifes, del pez loro al coral cuerno de alce, en cinco estilos.",
      designs: ["Pez loro", "Caballito de mar", "Pez ángel reina", "Raya águila", "Pulpo", "Coral cuerno de alce"],
    },
    {
      prefix: "AGU", name: "Aguas dulces", slug: "aguas-dulces", group: "Naturaleza", d: "Grabado antiguo", e: "Papel recortado",
      description: "Seis aguas dulces de Colombia, de Juan Curi al Salto del Tequendama, en cinco estilos.",
      designs: ["Juan Curi", "La Chorrera", "Río Claro", "Pozo Azul (Minca)", "Cascadas de Marinka", "Salto del Tequendama"],
    },
    {
      prefix: "PBA", name: "Pueblos I: Boyacá y Santander", slug: "pueblos-i-boyaca-y-santander", group: "Pueblos y puertas", d: "Retablo popular", e: "Papel recortado",
      description: "Seis pueblos de Boyacá y Santander, de Barichara a Pamplona, en cinco estilos.",
      designs: ["Barichara", "Guane", "Villa de Leyva", "Ráquira", "Zapatoca", "Pamplona"],
    },
    {
      prefix: "PBB", name: "Pueblos II: Antioquia y Eje Cafetero", slug: "pueblos-ii-antioquia-y-eje-cafetero", group: "Pueblos y puertas", d: "Retablo popular", e: "Papel recortado",
      description: "Seis pueblos de Antioquia y del Eje Cafetero, de Jardín a Filandia, en cinco estilos.",
      designs: ["Jardín", "Jericó", "Guatapé", "Santa Fe de Antioquia", "Salento", "Filandia"],
    },
    {
      prefix: "PTA", name: "Puertas y ventanas I: Caribe", slug: "puertas-y-ventanas-i-caribe", group: "Pueblos y puertas", d: "Retablo popular", e: "Papel recortado",
      description: "Seis puertas, balcones y ventanas del Caribe, del balcón de Cartagena a la casa raizal de Providencia, en cinco estilos.",
      designs: ["Balcón de Cartagena", "Puerta de Getsemaní", "Ventana de Mompox", "Puerta de Santa Marta", "Barrio Abajo", "Casa raizal de Providencia"],
    },
    {
      prefix: "PTB", name: "Puertas y ventanas II: Andes", slug: "puertas-y-ventanas-ii-andes", group: "Pueblos y puertas", d: "Retablo popular", e: "Papel recortado",
      description: "Seis puertas, portones y balcones de los Andes, del portón de Barichara al de La Candelaria, en cinco estilos.",
      designs: ["Portón de Barichara", "Ventana de Villa de Leyva", "Balcón de Popayán", "Puerta de Salento", "Balcón de Jardín", "Portón de La Candelaria"],
    },
  ].map((c): CollectionSpec => {
    const folders = { ...BIRD_STYLE_FOLDER, D: c.d, E: c.e };
    const photos = repoPhotos(c.prefix, ANIMAL_FOTOS, folders, "jpg");
    return {
      prefix: c.prefix, name: c.name, slug: c.slug, kind: "tema", group: c.group, description: c.description,
      designs: c.designs, designNotes: [], styles: BIRD_STYLES, styleNames: { D: c.d, E: c.e },
      styleLooks: { A: "pintadas al óleo, con colores profundos y mucha luz", D: STYLE_LOOK_BY_NAME[c.d], E: STYLE_LOOK_BY_NAME[c.e] },
      photos: photos.photos, listingPhotos: photos.listingPhotos, wall: photos.wall, initialStock: 100,
    };
  }),
];

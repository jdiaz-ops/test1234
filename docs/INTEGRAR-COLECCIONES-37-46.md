# Integrar colecciones 37 a 46 (La Palmera Viajera): naturaleza

Nota: Next.js de este repo tiene cambios. Antes de escribir código, lee la guía relevante en `node_modules/next/dist/docs/` (ver AGENTS.md).

Todo el material ya está en este repo, rama `fotos-vir-canva`, una carpeta por colección. Cada carpeta trae su `LEEME.md` con los 6 diseños y los 5 estilos; léelo primero.

## Numeración y prefijos

| N | Colección | Prefijo | Carpeta | Estilo D | Estilo E |
|---|---|---|---|---|---|
| 37 | Aves del Caribe | AVK | fotos-avk | Lámina de naturalista | Papel recortado |
| 38 | Orquídeas de Colombia | FLO | fotos-flo | Lámina botánica | Papel recortado |
| 39 | Flores tropicales | FLT | fotos-flt | Lámina botánica | Papel recortado |
| 40 | Flores de exportación y silleta | FLE | fotos-fle | Lámina botánica | Papel recortado |
| 41 | Colibrí y su flor | CFL | fotos-cfl | Lámina de naturalista | Papel recortado |
| 42 | Palmas de Colombia | PAL | fotos-pal | Grabado antiguo | Papel recortado |
| 43 | Árboles emblemáticos | ARB | fotos-arb | Lámina botánica | Retablo popular |
| 44 | Mariposas de Colombia | MAP | fotos-map | Lámina de naturalista | Papel recortado |
| 45 | Frutas tropicales | FRU | fotos-fru | Lámina botánica | Papel recortado |
| 46 | Café y cacao | CAC | fotos-cac | Grabado antiguo | Lámina botánica |

Estilos A Óleo, B Serigrafía y C Minimal son iguales en todas. Cada colección = 6 diseños × 5 estilos = 30 postales (códigos PREFIJO-A1 … E6), 300 en total.
Acuarela de viaje, Gouache de cuento y Linograbado NO existen en ninguna colección: no los agregues ni los menciones.

## Los 6 diseños de cada colección (A1 a A6, igual en los 5 estilos)

- AVK: 1 Pelícano pardo (Santa Marta), 2 Espátula rosada, 3 Cardenal guajiro (La Guajira), 4 Fragata magnífica, 5 Martín pescador (manglar), 6 Garza blanca (Ciénaga Grande)
- FLO: 1 Flor de mayo (Cattleya trianae), 2 Cattleya quadricolor (Valle del Cauca), 3 Cattleya warscewiczii (Magdalena), 4 Cattleya dowiana (Andes), 5 Dama de noche (San Andrés), 6 Drácula platycrater (Pacífico)
- FLT: Heliconia, Ave del paraíso, Anturio, Bromelia, Cayena, Jengibre antorcha
- FLE: Rosa, Clavel, Astromelia, Crisantemo, Hortensia, Silleta de flores (Medellín)
- CFL: Barbudito paramuno y frailejón, Colibrí chillón y fucsia, Cola de raqueta y bromelia, Ermitaño y heliconia, Zafiro de Goudot y afelandra, Mango pechinegro y cayena
- PAL: Palma de cera del Quindío (Valle de Cocora), Cocotero (Caribe), Palma moriche (Llanos Orientales), Chontaduro (Pacífico), Naidí (Pacífico), Palma de vino (Caribe)
- ARB: Ceiba (Caribe), Samán (Valle del Cauca), Guayacán amarillo (Andes), Mangle rojo (Caribe), Ceiba bonga (Caribe), Roble andino (Boyacá)
- MAP: Morpho azul, Mariposa 88, Mariposa cristal, Mariposa búho, Mariposa heliconia, Cola de golondrina
- FRU: Mango, Guanábana, Pitahaya amarilla, Lulo, Maracuyá, Mamoncillo
- CAC: Rama de cafeto (Eje Cafetero), Secado del café (Eje Cafetero), Tostión del café, Taza de tinto, Mazorca de cacao, Chocolate con molinillo

Los nombres científicos y lugares solo se publican donde ya están verificados (FLO y AVK-1/3 sí). Para el resto usa el nombre común tal como aparece arriba y no inventes especies.

## Contenido de cada carpeta

- `postales/`: 30 PNG 1024×1536 (2:3), arte a sangre completa, sin marco, con etiqueta y palmera rosada integrada.
- `1 Postales sueltas/<CÓDIGO>/`: 5 fotos por postal (1 Portada, 2 Frente y reverso, 3 Medidas, 4 Escritorio, 5 Repisa). No hay foto "Regalo".
- `2 Series de 6/`: fotos de cada serie.
- `3 Surtidos mayoristas/`: Starter 36, Tienda 72, Mayorista 144.
- `4 Pared de la coleccion/`: pared de postales sin marcos.
- `pdf-impresion/`: un PDF por estilo para imprimir (uso interno, no se publica).

## Vocabulario

Nunca "kit" ni "pack" en texto público ni en imágenes. Público: "serie" (6 postales) y "postal/postales". Mayoristas: "surtido" (Starter, Tienda, Mayorista). Evita "curadas", "exclusiva", "premium", "influencers". Nunca "mini póster".

## Precios

Postal suelta $6.000 · serie de 6 $30.000 · envío gratis desde $120.000 · pasarela Wompi.
Surtidos sin IVA: Starter 6×6=36 a $2.500, Tienda 6×12=72 a $2.300, Mayorista 6×24=144 a $2.100 por postal.

## Destinos y agrupación

Estas colecciones son de naturaleza, no de ciudad. En `data/postales.json` pon destino por región cuando el diseño lo trae entre paréntesis (Caribe, La Guajira, Santa Marta, San Andrés, Pacífico, Llanos Orientales, Eje Cafetero, Valle del Cauca, Boyacá, Medellín) y "Colombia" cuando no lo trae. Solo se crea página `/destinos/<región>` si ya existe el patrón y hay 2 o más postales. Las series por destino de Cartagena y Bogotá siguen ocultas hasta que Juan las confirme.

## Trabajo

1. Leer los LEEME.md y `data/postales.json`; agregar las 300 postales con colección, estilo, destino, precio y fotos.
2. Crear las páginas de colección 37 a 46 con el mismo patrón de las colecciones anteriores.
3. Actualizar navegación, sitemap y filtros (nueva familia "Naturaleza": aves, flores, palmas, árboles, mariposas, frutas, café).
4. Si aún no están integradas 23 FAN, 24 FAG, 25 FAR y 26 a 33 (ver `docs/INTEGRAR-COLECCIONES-26-33.md`), hacerlo en el mismo trabajo. Renombrar textos o archivos antiguos de VIR con "kit" o "pack" a serie/surtido.
5. Build, revisar imágenes rotas y palabras prohibidas, y reportar qué quedó hecho y qué falta.

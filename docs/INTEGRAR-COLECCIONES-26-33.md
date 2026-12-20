# Integrar colecciones 26 a 33 (La Palmera Viajera)

Nota: Next.js de este repo tiene cambios. Antes de escribir código, lee la guía relevante en `node_modules/next/dist/docs/` (ver AGENTS.md).

Todo el material ya está en este repo, rama `fotos-vir-canva`, una carpeta por colección. Cada carpeta trae su `LEEME.md` con los 6 diseños y los 5 estilos; léelo primero.

## Numeración y prefijos

| N | Colección | Carpeta | Estilo D | Estilo E |
|---|---|---|---|---|
| 26 | Vírgenes de Colombia II (VIS) | fotos-vis | Vitral | Retablo popular |
| 27 | Santuarios e iglesias I (SAT) | fotos-sat | Papel recortado | Lámina de museo |
| 28 | Iglesias de Cartagena (SAC) | fotos-sac | Grabado antiguo | Papel recortado |
| 29 | Mompox, Tunja y Boyacá (SAM) | fotos-sam | Grabado antiguo | Estampita antigua |
| 30 | Templos de Bogotá (SAO) | fotos-sao | Grabado antiguo | Cartel de fiesta antiguo |
| 31 | Navidad (FNV) | fotos-fnv | Papel recortado | Cartel de fiesta antiguo |
| 32 | Objetos de devoción (FOB) | fotos-fob | Lámina de museo | Estampita antigua |
| 33 | Fiestas y peregrinaciones (FPP) | fotos-fpp | Cartel de fiesta antiguo | Retablo popular |

Estilos A Óleo, B Serigrafía y C Minimal son iguales en todas. Cada colección = 6 diseños × 5 estilos = 30 postales (códigos PREFIJO-A1 … E6).
Acuarela de viaje, Gouache de cuento y Linograbado NO existen en ninguna colección: no los agregues ni los menciones.

## Contenido de cada carpeta

- `postales/`: 30 PNG 1024×1536 (2:3), arte a sangre completa, sin marco, con etiqueta y palmera rosada integrada.
- `1 Postales sueltas/<CÓDIGO>/`: 5 fotos por postal (1 Portada, 2 Frente y reverso, 3 Medidas, 4 Escritorio, 5 Repisa). No hay foto "Regalo".
- `2 Series de 6/`: fotos de cada serie.
- `3 Surtidos mayoristas/`: Starter 36, Tienda 72, Mayorista 144.
- `4 Pared de la coleccion/`: pared de postales sin marcos.
- `pdf-impresion/`: PDF de impresión (uso interno, no se publica).

## Vocabulario

Nunca "kit" ni "pack" en texto público ni en imágenes. Público: "serie" (6 postales) y "postal/postales". Mayoristas: "surtido" (Starter, Tienda, Mayorista). Evita "curadas", "exclusiva", "premium", "influencers". Nunca "mini póster".

## Precios

Postal suelta $6.000 · serie de 6 $30.000 · envío gratis desde $120.000 · pasarela Wompi.
Surtidos sin IVA: Starter 6×6=36 a $2.500, Tienda 6×12=72 a $2.300, Mayorista 6×24=144 a $2.100 por postal.

## Doble lógica: colección + destino

En `data/postales.json` cada postal lleva colección y destino. Páginas `/destinos/<ciudad>` solo para ciudades con 2 o más postales (Bogotá, Cartagena, Tunja, Mompox, Boyacá, como mínimo). Las series por destino de Cartagena y Bogotá están solo propuestas: déjalas ocultas hasta que Juan las confirme. Navidad y Objetos de devoción llevan destino "Colombia" y no generan página.

## Trabajo

1. Leer los LEEME.md y `data/postales.json`; agregar las 240 postales con colección, estilo, destino, precio y fotos.
2. Crear las páginas de colección 26 a 33 con el mismo patrón de 21 a 25 y 12 (VIR).
3. Actualizar navegación, sitemap y páginas de destino.
4. Renombrar archivos o textos antiguos de VIR con "kit" o "pack" a serie/surtido.
5. Si aún no están integradas 23 FAN, 24 FAG y 25 FAR, hacerlo en el mismo trabajo.
6. Build, revisar imágenes rotas y palabras prohibidas, y reportar qué quedó hecho y qué falta.

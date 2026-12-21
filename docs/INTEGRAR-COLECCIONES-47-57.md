# Integrar colecciones 47 a 57 (La Palmera Viajera)

Nota: Next.js de este repo tiene cambios. Antes de escribir código, lee la guía relevante en `node_modules/next/dist/docs/` (ver AGENTS.md).

Todo el material está en este repo, rama `fotos-vir-canva`, una carpeta por colección. Cada carpeta trae su `LEEME.md` con los 6 diseños y los 5 estilos; léelo primero.

## Numeración y prefijos

| N | Colección | Prefijo | Carpeta | Estilo D | Estilo E |
|---|---|---|---|---|---|
| 47 | Colombia Clásica I | CLA | fotos-cla | Grabado antiguo | Papel recortado |
| 48 | Cartagena I | CTG | fotos-ctg | Grabado antiguo | Papel recortado |
| 49 | Bogotá I | BOG | fotos-bog | Grabado antiguo | Papel recortado |
| 50 | Medellín I | MED | fotos-med | Grabado antiguo | Papel recortado |
| 51 | Eje Cafetero I | EJE | fotos-eje | Grabado antiguo | Papel recortado |
| 52 | Arrecifes y vida marina | MAR | fotos-mar | Lámina de naturalista | Papel recortado |
| 53 | Aguas dulces | AGU | fotos-agu | Grabado antiguo | Papel recortado |
| 54 | Pueblos I Boyacá y Santander | PBA | fotos-pba | Retablo popular | Papel recortado |
| 55 | Pueblos II Antioquia y Eje | PBB | fotos-pbb | Retablo popular | Papel recortado |
| 56 | Puertas y ventanas I Caribe | PTA | fotos-pta | Retablo popular | Papel recortado |
| 57 | Puertas y ventanas II Andes | PTB | fotos-ptb | Retablo popular | Papel recortado |

Estilos A Óleo, B Serigrafía y C Minimal son iguales en todas. Cada colección = 6 diseños × 5 estilos = 30 postales (códigos PREFIJO-A1 … E6), 330 en total.
Acuarela de viaje, Gouache de cuento y Linograbado NO existen en ninguna colección: no los agregues ni los menciones.

## Qué NO se integra

Las colecciones 34, 35, 36 y 68 están canceladas (números libres). Las de música (58 a 60) y platos típicos (61, 62) NO están aprobadas todavía: no las integres ni las muestres, aunque veas imágenes suyas en algún lado.

## Los 6 diseños de cada colección (1 a 6, igual en los 5 estilos)

- CLA: 1 Cabo San Juan (Tayrona), 2 Cañón del Chicamocha, 3 Caño Cristales, 4 Piedra del Peñol, 5 Desierto de la Tatacoa, 6 Playa de Nuquí
- CTG: 1 Torre del Reloj, 2 Castillo San Felipe de Barajas, 3 Murallas al atardecer, 4 Getsemaní, 5 Islas del Rosario, 6 Playa Blanca (Barú)
- BOG: 1 La Candelaria, 2 Capitolio Nacional, 3 Teatro Colón, 4 Quinta de Bolívar, 5 Museo del Oro, 6 Torre Colpatria
- MED: 1 Pueblito Paisa, 2 Metrocable, 3 Orquideorama, 4 Palacio Rafael Uribe Uribe, 5 Edificio Coltejer, 6 Parque Arví
- EJE: 1 Valle de Cocora, 2 Hacienda cafetera, 3 Termales de Santa Rosa de Cabal, 4 Laguna del Otún, 5 Willys en Salento, 6 Reserva Río Blanco
- MAR: 1 Pez loro, 2 Caballito de mar, 3 Pez ángel reina, 4 Raya águila, 5 Pulpo, 6 Coral cuerno de alce
- AGU: 1 Juan Curi, 2 La Chorrera, 3 Río Claro, 4 Pozo Azul (Minca), 5 Cascadas de Marinka, 6 Salto del Tequendama
- PBA: 1 Barichara, 2 Guane, 3 Villa de Leyva, 4 Ráquira, 5 Zapatoca, 6 Pamplona
- PBB: 1 Jardín, 2 Jericó, 3 Guatapé, 4 Santa Fe de Antioquia, 5 Salento, 6 Filandia
- PTA: 1 Balcón de Cartagena, 2 Puerta de Getsemaní, 3 Ventana de Mompox, 4 Puerta de Santa Marta, 5 Barrio Abajo, 6 Casa raizal de Providencia
- PTB: 1 Portón de Barichara, 2 Ventana de Villa de Leyva, 3 Balcón de Popayán, 4 Puerta de Salento, 5 Balcón de Jardín, 6 Portón de La Candelaria

Lugares y especies solo se publican como aparecen arriba; no inventes nombres científicos ni datos.

## Contenido de cada carpeta (paquete liviano)

- `postales/`: 30 JPG de alta calidad (2:3), arte a sangre completa, sin marco, con etiqueta y palmera rosada integrada. (Antes eran PNG; ahora JPG para cuidar el tamaño del repo.)
- `1 Postales sueltas/<CÓDIGO>/`: 5 fotos por postal (1 Portada, 2 Frente y reverso, 3 Medidas, 4 Escritorio, 5 Repisa). No hay foto "Regalo".
- `2 Series de 6/`: fotos de cada serie (4 fotos + portada de cada postal).
- `3 Surtidos mayoristas/`: Starter 36, Tienda 72, Mayorista 144.
- `4 Pared de la coleccion/`: pared de postales sin marcos (solo estilo A Óleo).
- No hay `pdf-impresion/`: los PDF de impresión viven en Drive y no se publican.

## Imágenes: copiar a R2

El repo ya está en ~4 GB y no puede seguir creciendo así. Copia las imágenes de estas 11 carpetas a Cloudflare R2 con el mismo patrón de las colecciones anteriores y, cuando estén en R2 y verificadas, quita las carpetas `fotos-*` de estas colecciones del árbol de trabajo (que el historial quede como está; no reescribas historia sin avisar a Juan).

## Vocabulario

Nunca "kit" ni "pack" en texto público ni en imágenes. Público: "serie" (6 postales) y "postal/postales". Mayoristas: "surtido" (Starter, Tienda, Mayorista). Evita "curadas", "exclusiva", "premium", "influencers". Nunca "mini póster". Sin precios ni WhatsApp dentro de las imágenes.

## Precios

Postal suelta $6.000 · serie de 6 $30.000 · envío gratis desde $120.000 · pasarela Wompi.
Surtidos sin IVA: Starter 6×6=36 a $2.500, Tienda 6×12=72 a $2.300, Mayorista 6×24=144 a $2.100 por postal.

## Destinos y familias

- Ciudades y regiones: 47 Colombia Clásica I (paisajes por regiones), 48 Cartagena I, 49 Bogotá I, 50 Medellín I, 51 Eje Cafetero I. Destino = el del diseño; las series por destino de Cartagena y Bogotá siguen ocultas hasta que Juan las confirme.
- Naturaleza: 52 Arrecifes y vida marina, 53 Aguas dulces (destino por lugar del diseño, "Colombia" si no aplica).
- Pueblos y puertas: 54 a 57.
- Los prefijos nuevos (CLA, CTG, BOG, MED, EJE, MAR, AGU, PBA, PBB, PTA, PTB) hay que agregarlos a una familia en `src/lib/palmera-afinidad.ts` (CLA/CTG/BOG/MED/EJE como destinos; MAR/AGU junto a naturaleza; PBA/PBB/PTA/PTB como pueblos y puertas). Si el archivo ya los tiene, no los dupliques.

## Trabajo

1. Leer los LEEME.md y `data/postales.json`; agregar las 330 postales con colección, estilo, destino, precio y fotos.
2. Crear las páginas de colección 47 a 57 con el mismo patrón de las anteriores.
3. Actualizar navegación, sitemap, filtros y `palmera-afinidad.ts`.
4. Subir las imágenes a R2 y apuntar las URLs allí.
5. Build, revisar imágenes rotas y palabras prohibidas, y reportar qué quedó hecho y qué falta.

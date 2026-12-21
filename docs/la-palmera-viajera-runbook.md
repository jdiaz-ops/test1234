# La Palmera Viajera · Runbook para Claude Code

Cómo se opera la tienda `lapalmeraviajera` (marca dentro de Marcolini). Léelo
completo antes de tocar algo de esta tienda: lo que aquí se acordó con Juan no
está en ningún otro lado. La guía para quien crea las imágenes está en
`docs/la-palmera-viajera-guia-de-catalogo.md` (códigos, prefijos, fotos).

## Reglas de trabajo con Juan

- Juan no es técnico. Responder en español colombiano, simple, con «tú».
- **Nada manual:** no pedirle que toque botones del Admin. Todo cambio de
  contenido de la tienda se hace como código que se aplica solo al desplegar
  (pasos de datos, ver abajo). El Admin queda como respaldo.
- **No se toca la base de datos de producción a mano.** El único camino es el
  build: `scripts/run-data-steps.ts` corre después de las migraciones y
  `/api/cron/pagos-diarios` reintenta lo pendiente cada día.
- Nunca decir «mini póster»: es **postal**. Decir «creadoras», no «influencers».
- Nunca poner llaves, tokens ni correos en el chat ni en commits.
- Las carpetas de Drive con fotos tienen que estar compartidas «con el enlace»
  o Marcolini no las puede bajar. Compartirlas es decisión de Juan.
- Cada push a `claude/me-escuchas-ucxsdc` se despliega solo en Vercel. Antes de
  empujar: `npx tsc --noEmit`, `npx eslint .`, `npx vitest run` (con
  `TEST_DATABASE_URL`). Después, esperar CI y deploy en verde.

## Cómo está armado el catálogo

```
Destino o tema → Colección (6 diseños) → 3 estilos → 18 postales
```

- Estilos: **A Óleo, B Serigrafía, C Minimal de línea**. Son filtro, no colección.
- Código: `{PREFIJO}-{ESTILO}{DISEÑO}` → `SMC-A1`. Prefijo = 2–4 letras, único
  por colección. Tabla de prefijos en la guía.
- Productos por colección (externalId `lpv-{PREFIJO}-…`; la Colección 1 es
  anterior y usa `lpv-A1…lpv-C6`, `lpv-kit-6`, `lpv-pack-mayorista`):
  - 18 postales a **$6.000**.
  - 1 **kit de 6** con variantes por estilo, **$30.000 siempre**, lleva 1 de
    cada postal del estilo.
  - 1 **pack mayorista** con variantes Pack × Estilo (Starter 6 de cada
    postal = $90.000, Tienda 12 = $165.600, Mayorista 24 = $302.400).
    Se compran packs enteros, de una o varias colecciones.
- **Inventario:** vive en cada postal. Kit y packs **no tienen inventario
  propio**: `ProductBundleItem` define de qué se arman, `syncBundleStock`
  recalcula lo que alcanza (mínimo de postal ÷ unidades). Se descuenta al pagar,
  se repone al reembolsar, un pedido sin pagar aparta (60 min). Ver
  `src/server/services/bundle-service.ts`. Una postal que arma un pack no se borra.
- **Los packs son solo B2B:** viven en la colección `mayoristas` y no salen en
  colecciones, buscador, «similares» ni sugerencias del carrito
  (`NOT_WHOLESALE` en `store-order-service.ts`).
- **Orden dentro de cada colección** (se logra creando en este orden): kit
  arriba, luego óleo 1–6, serigrafía 1–6, minimal 1–6.
- **Menú:** Destinos → {lugar} → {colección}; Temas → {familia} → {colección}
  (o directo si no hay familia); Todas las postales; Kits de 6; Mayoristas. El
  menú esconde solo lo que no tiene productos a la venta.
- Envío $15.000, gratis desde $120.000. Pago Wompi. Ficha: fotos 4:5, zoom,
  «Colección de 6» junto a las otras opciones, sin «N disponibles».

## Proceso para una colección nueva (lo que haces tú)

Juan trae un bloque «COLECCIÓN NUEVA» (formato en la guía): prefijo, nombre,
tipo (destino/tema), grupo, descripción, 6 diseños, inventario inicial y la
carpeta de Drive con las fotos.

1. **Validar:** prefijo de 2–4 letras que no exista (revisa
   `lapalmeraviajera-colecciones.ts`, la tabla de la guía y `Colección 1 = SMC`);
   los 6 diseños sin repetir; si es un tema, su familia; carpeta compartida.
2. **Sacar los ids de las fotos de Drive** con la herramienta de Drive
   (`search_files` con `'{carpeta}' in ancestors and mimeType contains 'image/'`,
   `excludeContentSnippets: true`, páginas de 60). Nombres esperados:
   `La Palmera Viajera - {CÓDIGO} foto {N} {Tipo}.jpg`, N de 1 a 6
   (1 Portada, 2 Frente y reverso, 3 Medidas, 4 Escritorio, 5 Repisa,
   6 Regalo) y `… {PREFIJO} pared de postales.jpg`. Si falta alguna de las 108+1
   fotos, **avisar a Juan antes de publicar**. Cuidado: una postal puede tener
   dos archivos con el mismo número (ej. «foto 6 Pared de postales» y «foto 6
   Regalo»); la 6 es Regalo, la pared es de la colección.
3. **Agregar el `CollectionSpec`** al arreglo `NEW_COLLECTIONS` en
   `src/server/services/store-presets/lapalmeraviajera-colecciones.ts`
   (`photos`: `{ "A1": [6 ids], … "C6": [...] }`, `wall`, `initialStock`).
4. **Prueba:** copiar el patrón de `tests/integration/palmera-catalogo.test.ts`
   con la colección real (18 postales, kit en $30.000, pack, inventarios
   derivados, menú). Todo lo demás ya está probado.
5. **Commit y push.** Al desplegar, los pasos
   `lapalmeraviajera:coleccion-{PREFIJO}-armar | -fotos | -publicar` corren
   solos: crean la colección, 18 postales, kit, pack, vínculos de inventario y
   menú; bajan las fotos de Drive a Marcolini; y ponen a la venta lo que ya
   tiene fotos. Lo que quede a medias (Drive lento, carpeta sin compartir) se
   reintenta cada día en el cron.
6. **Avisar a Juan** qué salió, qué falta y qué tiene que hacer (nada, salvo
   compartir carpetas o confirmar decisiones).

Nunca editar un paso que ya corrió: cambios posteriores = paso nuevo con id
nuevo en `src/server/data-steps/index.ts`. Un paso debe ser idempotente y no
pisar lo que la marca editó en su panel.

## Otros cambios que se piden seguido

- **Cambiar precio, texto o foto de algo ya publicado:** paso de datos nuevo
  (no migración, no botón).
- **Cambiar inventario de una postal:** lo hace Juan en Productos (o archivo de
  inventario); los kits y packs se recalculan solos. Para cargar inventario
  inicial de una colección: `initialStock` en el `CollectionSpec`.
- **Kit o pack nuevo para otra combinación:** definir las filas de
  `ProductBundleItem` (producto o variante armada → postales × cantidad) y
  llamar `syncBundleStock`. No inventar inventario propio para un pack.
- **Un tema nuevo:** `kind: "tema"`, `group` = familia (Aves, Flores,
  Religiosas…) o vacío. Aparece en Temas cuando tenga productos a la venta.
- **Soportes (imanes, marcapáginas, stickers…):** aún no existen en la tienda;
  pendiente decidir cuál sale primero (código sugerido `{PREFIJO}-{A1}-IMN`).

## Pendientes y decisiones abiertas (al 2026-12-18)

- Hoja «Plan de colecciones» vs texto de Juan: los diseños 1 y 3 de Santa Marta
  Clásica no coinciden (hoja: «Bahía de Santa Marta al atardecer», «Parque de
  los Novios»; texto y carpetas de Drive: «El Morro», «Centro Histórico»). Se
  usó el texto/Drive.
- No se cobra IVA por ahora.
- Wompi: cuenta en revisión; llaves de pruebas en el panel de la marca, de
  producción cuando aprueben.
- Dominio lapalmeraviajera.com por conectar.
- Prefijos de temas/destinos nuevos de la guía: propuestos, falta que Juan los
  confirme.
- Mayoristas hoy sin formulario de cotización: se compra directo con Wompi.

## Decisiones del 2026-12-18
- Inventario: 100 unidades por cada postal individual (se imprime bajo demanda). `initialStock` por defecto es 100. Kit y packs no tienen inventario propio.
- No se cobra IVA por ahora; no poner «sin IVA» en textos.
- Prefijos de temas y destinos confirmados. Mayoristas = compra directa (sin formulario de cotización).
- Primer «soporte» futuro: marcapáginas (SKU sugerido `{PREFIJO}-{A1}-MRC`); falta definir precio y si es mayorista.
- Ficha móvil: galería a todo el ancho (3:4) y la opción «Colección completa de 6» va primera en la barra de estilos.

## Kits y packs por estilo (2026-12-18)
- Un producto por listado: `lpv-{PREFIJO}-{ESTILO}-{KIT|P36|P72|P144}` (SKU `SMC-A-KIT`…), sin variantes, con inventario calculado desde las 6 postales del estilo (`ProductBundleItem` con `bundleVariantId` nulo; cantidades 1/6/12/24). Los crea `publishStyleListings` (catalog.ts); para la Colección 1 los pasa `applyPalmeraListings` (listings.ts) con fotos en `LISTING_PHOTOS` (fotos.ts).
- Serigrafía (B) y minimal (C) de la Colección 1: agregar la letra a `STYLES_WITH_LISTINGS` en listings.ts y sus ids en `LISTING_PHOTOS`, en un paso nuevo (009…). Colecciones nuevas: `listingPhotos` en el CollectionSpec («A-KIT», «A-P36»…).
- El kit y pack viejos (un producto con estilos como variantes: `lpv-kit-6`, `lpv-pack-mayorista`, `lpv-{P}-kit/-pack`) quedan en borrador y `publishLaPalmeraProducts` los ignora.
- `DataStep.independent`: el paso corre aunque uno anterior haya quedado «later» y no frena a los siguientes. 002, 003 y 008 lo son (una foto que Drive no deja bajar ya no frena todo).
- Orden en «Santa Marta Clásica» y en «Todas las postales»: primero los kits (por colección y estilo), luego las postales por estilo y número (`orderCollection`). El kit va en la colección, en «Kits de 6» y en «Todas las postales»; los packs solo en «Mayoristas».
- Cada kit/pack lleva 11 fotos: 4 del listado + pared de postales del estilo + las 6 portadas (`LISTING_PHOTOS`).
- Packs (cambio del 2026-12-18): un producto por estilo `lpv-{P}-{L}-PACK` con 3 variantes (P36/P72/P144, `ProductBundleItem` con `bundleVariantId`), «desde $90.000»; `publishStylePack` borra los productos por pack del sistema anterior si no tienen pedidos (si tienen, los oculta y les pone «-v1» al SKU). Galería de 13 fotos y portada por variante. Lo aplica el paso 010 (el 009 ya había corrido con la versión anterior: nunca se cambia la lógica de un paso que ya corrió, se agrega uno nuevo).
- Fichas (2026-12-18): opciones de pack con unidades por referencia (paso 011), descripciones nuevas de kits y packs con bloque «Qué incluye» (paso 012), color por opción «Pack» (`src/lib/variant-colors.ts`), tarjeta con altura fija en la fila, y «Envío gratis por compras superiores a $X» bajo el botón (sale de la tarifa de envío a $0 con monto mínimo, `getFreeShippingThreshold`).
- Fotos por opción (2026-12-18): `ProductVariant.images` (migración `fotos_por_variante`). Si la variante escogida trae fotos, la galería muestra esas (store `selected-variant-store.ts`); si no, las del producto. Cada pack: galería del producto = la del Starter, y cada opción (SMC-A-P36/P72/P144) con sus 11 fotos exactas (`setPackPhotos`, paso 013, que reutiliza las fotos ya copiadas). `rehostImages` también copia las de `images` de las variantes. El pack abre con el Starter escogido; las opciones «Pack» muestran precio por postal y % menos que el Starter (`src/lib/pack-pricing.ts`). Galería de escritorio estilo Amazon: miniaturas en columna (hasta 7, «+N»), cambian al pasar el mouse, sin barra.
- Más ajustes (2026-12-18): sin cuadro «Qué incluye» en los packs (014), kits con $36.000 tachado (`KIT_COMPARE_PRICE`, 015), «Postal» en los títulos de postales y packs para SEO sin cambiar el link (016); opción de pack escogida más marcada y aviso de envío gratis como franja con ícono.
- Catálogo de Meta (2026-12-18): feed RSS en `{tienda}/catalogo-meta.xml` (`src/lib/meta-catalog.ts`, `meta-catalog-service.ts`): postales y kits, una fila por opción con `item_group_id`, precio de lista y `sale_price` cuando hay tachado, sin los de Mayoristas (`?mayoristas=1` los incluye). Se muestra en Marca → Tienda → Píxeles. El píxel y el catálogo los crea la marca en Meta (Commerce Manager); el feed se pega como fuente programada.
- Píxel ↔ catálogo (2026-12-18): Meta pidió que el id de cada evento (`content_ids`) sea igual al `id` del feed. Ambos usan el id del producto, o el de la opción si tiene opciones (AddToCart, checkout y compra mandan `variantId ?? productId`; la ficha de un producto con opciones manda `product_group` con el id del producto = `item_group_id`). El SKU va en el feed como `mpn`.
- Colección 12 «Vírgenes de Colombia» (VIR, 2026-12-19): primera con 5 estilos (`styles: ["A","B","C","D","E"]`; D Vitral, E Retablo popular; por defecto una colección lleva A–C). Tema → Religiosas. 30 postales + 5 kits + 5 productos de packs (3 opciones). Se publica en borrador y las fotos se agregan después con `photos` (por postal, p. ej. `A1`), `listingPhotos` (`A-KIT`, `A-P36`…) y un paso nuevo; un listado sin fotos se completa solo (`publishStyleListings` agrega las que falten, `setPackPhotos` reparte las de los packs). Las imágenes de Canva (ids M…) son recursos, no diseños: `export-design` solo exporta diseños (D…) y `get-assets` da miniaturas de 200 px; el sandbox no baja de export-download.canva.com. Las fotos tienen que llegar por una carpeta de Drive compartida por link.
- Fotos de la Colección 12 (2026-12-19): llegaron por GitHub (rama `fotos-vir-canva`, carpeta `fotos-vir/`: postales 2:3 de 1024×1536, kits y packs 4:5 de 1080×1350). No se copiaron al repo (es público): el paso `coleccion-VIR-fotos-github` las enlaza por su dirección raw de GitHub (`driveImageUrl` acepta direcciones completas), `rehostImages` las copia a Vercel Blob y se publica lo que ya las tiene. Kit: 4 fotos; cada opción de pack: 1 foto; postal: 1. Hasta que `rehostImages` termine, la rama tiene que seguir existiendo; después se borra. Tema `productListing.imageFit = "contain"` (paso 017) para que las tarjetas muestren la postal completa, sin cortar la etiqueta.
- WhatsApp (2026-12-19, +57 313 405 8607): `theme.whatsapp` (enabled, number, message) pinta el botón verde flotante (`WhatsAppFloat`, no sale en el checkout) y el paso 018 agrega a la barra de anuncio «Escríbenos por WhatsApp» con link wa.me. Portada inspirada en Astral Ancestral (mockup en Claude, artefacto «Portada La Palmera Viajera»): pendiente de fotos (carrusel 1080×1350, bloques 1080×1080, bienvenida 1200×640). Ojo: la plataforma no hace captura de correos (nota en brand-theme.ts): la ventana de bienvenida con 10% a cambio del correo no existe; el pop-up actual es solo imagen + enlace y solo en computador.
- Portada nueva (2026-12-19, paso 019, `applyPalmeraPortada`): secciones CUSTOM_BLOCK con los diseños nuevos `hero` (carrusel de portada, `HeroSlides`: foto 4:5 con título/texto/botón en HTML abajo) y `tiles` (bloques cuadrados con «Colección / Nombre»), FEATURED_COLLECTION con `background`/`textColor`/`subtitle`/`hideKits` (franja de color; las tarjetas toman los colores por variables `--brand-*`), y un bloque `text` para Mayoristas (solo botón a /coleccion/mayoristas). Las imágenes se bajan de la rama `fotos-vir-canva` (carpeta `imagenes-home/`, URLs raw de GitHub) y `rehostImages` las copia a WebP en Blob; ahora también copia las del tema (ventana de bienvenida). No volver a correr `applyPalmeraPortada` sobre una portada hecha (es idempotente: si ya existe «Carrusel de portada» no hace nada).
- Ventana de bienvenida con correo: `theme.popup.emailCapture` (+ title, subtitle, buttonText, discountCode). `POST /api/tienda/{slug}/bienvenida` guarda el correo en `StoreCustomer` (`emailSubscribed`, `subscribedAt`, `subscribeSource`) y devuelve el código (PRIMERA10, 10%, creado en Descuentos; el módulo no limita a «primera compra»).
- Suscritos (Mi tienda → Clientes → Suscritos): `store-subscriber-service.ts`; lista por origen (ventana-de-bienvenida, checkout, importado, manual) y CSV (`/api/marca/tienda/clientes/suscritos`, email,nombre,origen,fecha) para envíos de correo y audiencias de Meta (retargeting). El envío de correos (broadcast) desde la plataforma todavía no existe.
- Código de primera compra (2026-12-19): `StoreDiscount.firstPurchaseOnly` (casilla en Descuentos). `checkFirstPurchase` (discount-service.ts) exige el correo y rechaza si tiene pedidos PAID/REFUNDED o compras importadas; un pedido PENDING no cuenta. Se valida al crear el pedido y, si el checkout ya tiene el correo, en la vista previa del código. PRIMERA10 lo lleva activo (paso 020). Pendiente: correos (broadcast) como en Bail Fest con Resend.
- Ajustes de portada tras verla en el celular (2026-12-19, paso 021): el panel de texto del carrusel mide el 30% de la foto (título 24 px, texto 2 líneas, botón chico) para no tapar las etiquetas de las postales; la franja se llama «Postales»; `productListing.imageFit = "auto"` (`fitForAspect`): foto mucho más alta que el marco (postal 2:3) completa, las demás recortadas parejo (las fotos de Santa Marta, con aire alrededor, se ven más grandes).
- Nombre en el encabezado (paso 022): theme.header.showNameBesideLogo pinta «La Palmera / VIAJERA» (splitBrandName) al lado del logo; apagado por defecto.
- WhatsApp oculto por ahora (paso 023): `theme.whatsapp.enabled = false` y se quita el mensaje de la barra de arriba; el número +57 313 405 8607 queda guardado. Para volver a mostrarlo: un paso nuevo que llame a `applyPalmeraWhatsapp` (no editar el 018). El checkout dice «Celular».
- Banners horizontales en la portada: en el carrusel (`hero`), una diapositiva SIN título, texto ni botón se pinta como banner 16:9 (`isBannerSlide`), con el texto y el botón dentro de la imagen y toda la imagen como link a su «link». Si todas son banners el carrusel se ensancha a 1440 px. Para cambiar la portada: reemplazar los items del bloque «Carrusel de portada» con imágenes 16:9 y título/texto/botón vacíos (paso nuevo, no editar el 019).
- Banners de portada (paso 024): el carrusel usa `banner-1-virgenes.jpg`, `banner-2-santa-marta.jpg`, `banner-3-kits.jpg` (16:9, texto y botón dentro de la imagen; título solo como alt), cada uno enlazado a su colección; pasan solos cada 5,5 s, con flechas en computador y puntos. Las portada-*.jpg verticales ya no se usan ni se suben.\n- Frase de marca (paso 025): bloque `values` justo debajo del carrusel: frase de quiénes somos + 4 puntos de confianza (envío gratis desde $120.000, pago seguro, número de guía, hecho por creadoras), con íconos de línea y fondo crema oscuro, sin tarjetas. Se edita en Diseño → Secciones como cualquier bloque. Cuando haya reseñas, agregar un bloque «Testimonios». Si cambia el mínimo de envío gratis, editar el texto del punto.
- Frase de marca (paso 026): voz en primera persona de la Palmera Viajera. Título «Lo que encontré en el camino», texto «Viajo, miro, encuentro…», puntos en su voz y la palmera del logo, sin círculo y con su coquito, encima (`imageUrl: "palmera"` en el bloque `values`; imagen incrustada en `src/lib/palmera-logo.ts`). Reglas de voz: ella busca, encuentra y trae; NUNCA dice que dibuja o ilustra ni cómo se hacen las imágenes (se usa IA y no se menciona), ni habla de la palmera escondida en cada postal (secreto para quien la descubra); no «creadoras». Las demás páginas y descripciones deben seguir la misma voz.
- Vocabulario (paso 027): para el público «serie» (antes kit) y para mayoristas «surtido» (antes pack); nunca «kit» ni «pack» en textos que lee la gente. `serieYSurtido` (`src/lib/palmera-vocabulario.ts`) cambia nombres, descripciones, colecciones, menú, portada y el nombre de la opción («Surtido»). Los enlaces (`/coleccion/kits-de-6`, slugs de producto) y los SKUs (`-KIT`, `-PACK`) NO cambian, para no romper lo ya compartido. Colecciones nuevas ya nacen con las palabras nuevas. El banner `banner-3-kits.jpg` trae «Kits de 6 postales» dentro de la imagen: hay que regenerarlo con «Series de 6 postales».
- Colecciones sin texto bajo el título (paso 028): se borró la descripción de todas las colecciones y las nuevas nacen sin ella (`collectionBySlug` ya no la guarda). El campo `description` de `CollectionSpec` solo queda de referencia interna.
- Segunda parte del vocabulario (pasos 029–031): los slugs con «kit» o «pack» pasaron a «serie» y «surtido» (`/coleccion/series-de-6`, `serie-de-6-postales-…`, `surtido-mayorista-de-postales-…`) con redirección permanente de las viejas (`StorefrontRedirect`; la página del producto y la colección la consultan). También los textos de las páginas de la tienda. Imágenes nuevas (carpeta `imagenes-vocabulario/` de la rama `fotos-vir-canva`): banner 3 (`banner-3-series.jpg`), 20 fotos de VIR y 9 de SMC, reemplazadas por posición (el paso 030 las enlaza y el 031 las copia a Marcolini en WebP). Los niveles de los surtidos siguen llamándose Starter, Tienda y Mayorista (iguales a las fotos). `hideKits` ahora entiende `Tipo = "Serie"`. Los SKU y externalId (`-KIT`, `-PACK`) no cambian. La rama `fotos-vir-canva` se borra cuando los pasos 030 y 031 estén en «done» en producción.
- Surtidos por número (paso 032): los niveles se llaman «Surtido de 36 (6 de cada diseño)», «Surtido de 72 (12 de cada diseño)» y «Surtido de 144 (24 de cada diseño)»; la opción se llama «Tamaño»; el título del producto es solo «{Colección} · {Estilo}» y la tarjeta pone la etiqueta «SURTIDO MAYORISTA» arriba (atributo Tipo = Mayoristas); las descripciones y «Tamaño» salen del generador. La colección Mayoristas muestra arriba la tira de niveles (`SurtidoNiveles`) con el precio por postal. Pendiente: tarjetas más grandes con una imagen por estilo, y regenerar las fotos que dicen «Starter/Tienda/Mayorista» con «Surtido de 36/72/144».
- Colección 21, Aves de la Sierra Nevada (prefijo AVE, 2026-12-19): 5 estilos (A Óleo, B Serigrafía, C Minimal de línea, D Lámina de naturalista, E Papel recortado), 30 postales, 5 series de 6 y 5 productos de surtidos con 3 opciones. `CollectionSpec.styleNames` (y `styleLooks`) sobrescriben el nombre y la descripción de una letra por colección (VIR sigue con Vitral y Retablo popular). Fotos en `fotos-ave/` de la rama `fotos-vir-canva` (enlazadas por URL y copiadas a Marcolini en WebP): cada postal lleva la postal limpia + sus 6 fotos; cada serie, 4 fotos + pared + 6 portadas; cada tamaño de surtido, su imagen + frente y reverso + escritorio de la serie + pared + 6 portadas. La pared es la imagen de la colección. Menú: Temas → Aves → Aves de la Sierra Nevada. Las series entran en `series-de-6` (`seriesCollection`). El copiado de fotos corre 10 por vuelta y 5 a la vez (`rehostImages(..., { concurrency })`). La descripción de una frase de la colección no se muestra (decisión del paso 028). La rama `fotos-vir-canva` y sus carpetas NO se borran hasta que los pasos `coleccion-AVE-*` estén en «done» en producción. Los PDF de impresión (`fotos-ave/pdf-impresion/`) son solo para producción.
- Colección 22, Aves emblemáticas de Colombia (prefijo AVC, 2026-12-19): igual que AVE (5 estilos, D «Lámina de naturalista» y E «Papel recortado» por `styleNames`), fotos en `fotos-avc/` de la rama `fotos-vir-canva` (`repoPhotos("AVC")` arma las URLs; AVE usa el mismo constructor). Aves: Loro orejiamarillo, Gallito de roca, Colibrí pico de espada, Quetzal cabecidorado, Águila arpía y Flamenco rosado; cada ficha lleva una frase corta (`designNotes`) sin datos inventados. La rama `fotos-vir-canva` no se borra hasta que los pasos `coleccion-AVE-*` y `coleccion-AVC-*` estén en «done».
- Marketing automático (2026-12-20): Mi tienda → Marketing (`/marca/tienda/marketing`). Todo nace APAGADO; se prende cuando Resend y el dominio de envío estén listos (`RESEND_API_KEY` y `EMAIL_FROM` en Vercel). Qué mira cada suscrito se guarda con una cookie firmada (`mp_id`, que se pone al suscribirse en la ventana de bienvenida o al marcar la casilla del pago; `InterestTracker` + `POST /api/tienda/{slug}/interes`) en `StoreInterest`. Flujos (`marketing-service.ts`, los corre el cron diario y `/api/cron/marketing`): bienvenida (con el código), carrito abandonado (pedido pendiente de 2 h a 3 días), miró y no compró (colección vista 2+ veces, 3 h a 7 días), después de comprar (7 a 30 días, mismo estilo en otra colección), recompra (30 a 45 días), pedir reseña (10 a 20 días; solo si `REVIEWS_ENABLED`), mayoristas (surtidos vistos 2+ veces). Reglas: solo suscritos, un correo cada 5 días por persona (bienvenida y carrito, cada día), nunca el mismo envío dos veces (`MarketingSend`), enlace y encabezado de baja firmados (`/api/tienda/{slug}/baja`). Con La Palmera Viajera los correos hablan en primera persona. El panel muestra enviados, fallidos, compras en los 7 días siguientes y lo más visto. Pendiente: reseñas con foto, anuncios dinámicos de Meta (ya se alimentan del catálogo), correos masivos (broadcast) y referidos.
- Colecciones 23, 24 y 25 (2026-12-20), grupo Animales (Temas → Animales): FAN Mamíferos de Colombia, FAG Vida de agua dulce y mar de Colombia, FAR Reptiles y anfibios de Colombia. 5 estilos (D «Lámina de naturalista», E «Papel recortado»), 30 postales, 5 series y 5 surtidos cada una. Fotos en `fotos-fan/`, `fotos-fag/`, `fotos-far/` de la rama `fotos-vir-canva`: 5 fotos de apoyo por postal (ya no existe la 6 «Regalo»). Una frase corta por animal con su región, sin datos inventados. La imagen de cada colección es su pared de postales. El presupuesto del copiado de fotos en el despliegue subió de 8 a 15 minutos (`scripts/run-data-steps.ts`); lo que no alcance sigue en el cron diario.
- Fotos de apoyo de Vírgenes de Colombia (paso 033): cada postal pasa de 1 a 6 fotos, cada serie de 4 a 11 (pared + 6 portadas) y cada tamaño de surtido de 1 a 10. Los archivos `VIR-*-KIT-*.png` y `VIR-*-P36|P72|P144.png` de `fotos-vir/` conservan el nombre viejo (solo son nombres de archivo, no se ven en la tienda).
- Destinos (2026-12-20): cada postal tiene dos lógicas, su colección y su destino (lugar). La postal vive una sola vez, en su colección; el destino es una etiqueta (`ProductDestination`) y los atributos «Destino» (ciudad) y «Departamento» para filtrar. Archivos únicos de datos: `data/destinos.json` (destinos y asignación por diseño, válida para los 5 estilos: «SAM-4» etiqueta SAM-A4 a SAM-E4; «sinDestino» lista lo que no lleva) y `data/postales.json` (una entrada por postal, generado con `npx tsx scripts/generar-postales.ts`; una prueba falla si no está al día). Páginas `/destinos` y `/destinos/{slug}` solo para destinos con 2 postales (diseños) o más (`minimoPostalesParaPagina`); Popayán, Buga, Atlántico, Tolima y Zipaquirá quedan solo en el filtro. Cada página muestra las postales sueltas de cualquier colección y estilo con enlace a su colección; la serie de 6 y el surtido siguen siendo por colección. Menú: Destinos → una entrada por destino con página y postales (`ensureDestinationMenu`) + «Ver todos los destinos». El buscador (`/buscar`) filtra como las colecciones (Colección, Destino, Estilo, precio…) y encuentra por destino y por colección. Al publicar una colección (`publishCollectionSpec`) se etiqueta sola según el archivo. Colecciones eliminadas (Semana Santa, Santos y beatos, Cristos y devociones): sin datos. Quedan en el archivo las asignaciones de las colecciones 26 a 33 (VIS, SAT, SAC, SAM, SAO, FNV, FOB, FPP), que se aplican cuando se publiquen. Pendiente de confirmar con Juan antes de publicar: series de destino de Cartagena y Bogotá (6 elegidas).
- Pasos de datos con registro (2026-12-20): cada paso a medias deja su último resultado en `StoreDataStepRun` (y «_presupuesto» cuando se acaba el tiempo antes de llegar a un paso); se ve en Admin → Pasos de datos. Cada descarga de foto reintenta 3 veces con pausa. El copiado de las colecciones va de a 12 fotos, 4 a la vez.
- Colecciones 26 a 33 (2026-12-20), grupo Religiosas (Temas → Religiosas): VIS Vírgenes de Colombia II, SAT Santuarios e iglesias I, SAC Iglesias de Cartagena, SAM Mompox, Tunja y Boyacá, SAO Templos de Bogotá, FNV Navidad, FOB Objetos de devoción, FPP Fiestas y peregrinaciones. A Óleo, B Serigrafía y C Minimal son iguales en todas; D y E cambian por colección (`styleNames`: Vitral, Retablo popular, Papel recortado, Lámina de museo, Grabado antiguo, Estampita antigua, Cartel de fiesta antiguo). Sin Acuarela, Gouache ni Linograbado en ninguna. Fotos en `fotos-vis/`, `fotos-sat/`… de la rama `fotos-vir-canva` (instrucciones en `docs/INTEGRAR-COLECCIONES-26-33.md` de esa rama); 5 fotos de apoyo por postal. Navidad y Objetos de devoción llevan destino «Colombia» (filtro, sin página); `data/postales.json` ya trae las 438 postales (1 SMC, 12 VIR, 21 a 33). Los archivos de Vírgenes de Colombia se renombraron en la rama de fotos: `VIR-X-SERIE-n.png`, `VIR-X-S36|S72|S144.png`. El sitemap incluye `/destinos` y las páginas de destino.
- Fotos rotas en la vitrina (2026-12-20): al subir ~3.000 fotos nuevas, el optimizador de imágenes de Vercel (`/_next/image`) puede devolver error (cupo mensual de imágenes optimizadas) y las tarjetas muestran el cuadro roto. `OptimizedImage` (`src/components/storefront/optimized-image.tsx`) reintenta con la misma foto directo desde Vercel Blob, que ya está en WebP de hasta 2000 px. Si pasa seguido, conviene subir de plan o reducir fotos por producto.
- Colecciones 37 a 46, familia Naturaleza (2026-12-20): AVK Aves del Caribe, FLO Orquídeas de Colombia, FLT Flores tropicales, FLE Flores de exportación y silleta, CFL Colibrí y su flor, PAL Palmas de Colombia, ARB Árboles emblemáticos, MAP Mariposas de Colombia, FRU Frutas tropicales, CAC Café y cacao (Temas → Naturaleza). D y E por colección según `docs/INTEGRAR-COLECCIONES-37-46.md` de la rama de fotos (Lámina botánica, Lámina de naturalista, Grabado antiguo, Papel recortado, Retablo popular). Solo se publican nombres científicos y lugares ya verificados (FLO y AVK-1/3). Destinos: región cuando el diseño la trae (Caribe, Pacífico, Eje Cafetero, Valle del Cauca…, tipo «region» en `data/destinos.json`) y «Colombia» si no; páginas solo con 2 postales o más (Caribe, Pacífico, Eje Cafetero, Valle del Cauca y las que ya había). `data/postales.json` trae las 738 postales.
- IMPORTANTE (2026-12-20): Vercel Blob (plan gratis) se quedó sin «operaciones avanzadas» (2.000 al mes) por subir miles de fotos de colecciones; el almacenamiento se pausa y las fotos nuevas se ven rotas. Las colecciones 37 a 46 se crean en borrador y se activan solas cuando sus fotos se puedan copiar (otro almacenamiento, p. ej. Cloudflare R2, o el mes siguiente).

## Ficha de producto: estilos, similares y explorar (2026-12-20)

- **Otros estilos:** cada postal y cada serie muestra sus otros estilos (Óleo, Serigrafía…) como cuadritos, sacados del código del producto (`lpv-…`), no del nombre (`product-sibling-service.ts`).
- **Productos similares:** del mismo motivo (misma colección y las de su familia: flores, aves, fauna, plantas, religiosas), del mismo estilo si se puede y sin repetir diseño; varían de una ficha a otra. Las familias están en `src/lib/palmera-afinidad.ts`: al agregar una colección nueva, se suma su prefijo a su familia.
- **Explorar otras temáticas:** debajo de los similares, colecciones de otras familias (`storefront-discovery-service.ts`, `explore-themes.tsx`).

## Fotos y visor (2026-12-20)

- **Pared de postales:** es la foto del estilo Óleo (A). Solo va en las series y surtidos del estilo A; en B a E no (mostraba postales de otro estilo). El paso `036-sin-pared-en-otros-estilos` la quitó de lo ya publicado. Al agregar una colección, la pared solo se enlaza al estilo A (ver `repoPhotos` en `lapalmeraviajera-colecciones.ts`).
- **Visor de fotos (`zoom-viewer.tsx`):** pantalla completa con pellizco, doble toque, arrastre, deslizar entre fotos, miniaturas y cierre deslizando hacia abajo. Lo usan la ficha de producto y las tarjetas.
- **Tarjetas (`card-media.tsx`):** foto deslizable y botón de lupa para ver en grande sin entrar a la ficha. Las fotos extra se piden a `/api/tienda/{slug}/fotos?id=` la primera vez que se toca la tarjeta.
- **Ficha:** cuadritos de estilo con precio y «Agotado», «Lo esencial», barra Detalles/Explorar/Opiniones, y «Completa tu serie» / «Combínala con otra serie» (sin descuento).

## Colección retirada: Fiestas y peregrinaciones (FPP) (2026-12-20)

Se quitó de la tienda con todas sus formas (postales sueltas, series de 6 y surtidos), su colección y su lugar en el menú. Quedó fuera del catálogo en código (`NEW_COLLECTIONS`), de `data/destinos.json` y de `data/postales.json` (708 postales) y de las familias de afinidad. El paso `037-quitar-fiestas-y-peregrinaciones` (`applyPalmeraQuitarColeccion`) la borra de producción al desplegar: borra lo que no tuvo pedidos y oculta lo que sí (borrador, sin venta, SKU «-retirado»), y `pruneDestinationMenu` quita del menú los destinos que se quedaron sin página. Las menciones a FPP de las secciones anteriores de este documento son históricas. Las fotos de `fotos-fpp/` en la rama de fotos ya no se usan.

## Final de colección y visor (2026-12-20)

- **Al final de cada colección:** «También te puede gustar» (series de otras colecciones del mismo motivo, `rankRelated`) y «Explora otras temáticas» (colecciones de otras familias). Mayoristas no lleva (`getCollectionRecommendations`).
- **Tarjetas:** sin la burbuja «% OFF» sobre la foto; el precio tachado queda.
- **Visor de zoom:** copia los colores de la tienda (el visor vive en el `<body>`, fuera de ellos) y el botón de agregar usa el color de botones de la marca, más grande y con sombra.

## Pedido mayorista: surtidos y «Arma tu surtido» (2026-12-20)

- **Precio por postal según el total del carrito mayorista** (surtidos + sueltas, sin IVA): 36–71 → $2.500; 72–143 → $2.300; 144 o más → $2.100. Mínimo 36 postales. Un surtido de 36 y 36 sueltas valen igual ($90.000). Todo en `src/lib/wholesale-pricing.ts` (lo usan el carrito y el servidor).
- **«Arma tu surtido»:** en la página de cada surtido, los 6 diseños de la colección en cada estilo (pestañas), por paquetes de 6 postales del mismo diseño. Son las postales de siempre (mismo código): el carrito guarda la cantidad en postales (`wholesale: true`, `units: 1`). Un surtido guarda `units` = 36/72/144 (se reconoce por «Surtido de N» en su opción).
- **Servidor** (`createStoreOrder`, `channel: "WHOLESALE"`): recalcula el precio de cada línea por el total de postales, exige paquetes de 6 en sueltas y el mínimo, rechaza series y rechaza surtidos fuera del carrito mayorista. El pedido queda con `StoreOrder.wholesale = true`. El inventario sale de las postales (los surtidos se abren por `ProductBundleItem`).
- **Carritos:** el del público y el mayorista no se mezclan (el segundo producto de otro tipo se rechaza con un mensaje). El carrito mayorista muestra la barra «Te faltan X postales para pagar $N cada una» y no deja pagar bajo 36.
- **Ventas por diseño:** `postalSalesReport` abre surtidos y series en las postales que llevan; página `/admin/postales-vendidas` (por diseño, colección y estilo, público y mayorista). Solo pedidos pagados en producción.
- **Decidido con Juan:** sin la frase «sin IVA» en ningún texto (el total no suma IVA aparte); el envío mayorista usa las mismas zonas y tarifas que el público (envío gratis desde $120.000 incluido); los códigos de descuento NO aplican a pedidos mayoristas (el checkout esconde la casilla y el servidor lo rechaza).

## Copiado de fotos a R2: fotos que se quedaban atrás (2026-12-20)

El copiado (`rehostImages`) solo miraba las primeras 2000 fotos de productos; con miles de fotos propias, las que faltaban (GitHub y Drive: las de Drive salen rotas en el navegador) quedaban fuera y los pasos se daban por terminados. Ahora la consulta excluye las que ya son nuestras (`ownHosts()`) y el paso `038-copiar-fotos-pendientes-a-r2` copia todas las que falten. Para revisar el estado: workflow «Diagnóstico de portada» sobre `catalogo-meta.xml` (líneas `IMG|…` con el estado de cada foto de las series de Santa Marta y de las que no están en R2).

## Tarjetas de colección: marco alargado (2026-12-20)

Las postales se ven en un marco 2:3 que las llena sin franjas (`shape: "postal"`, ver `cardShapeOf` en `product-card.tsx` y `CardPhoto` con `frame`/`fit`). Las series y los surtidos conservan la tarjeta de siempre (la forma que fije la tienda en Diseño): se probó una tarjeta ancha de una por fila y se devolvió.

## Colecciones 47 a 57 (2026-12-20)

47 CLA Colombia Clásica I, 48 CTG Cartagena I, 49 BOG Bogotá I, 50 MED Medellín I, 51 EJE Eje Cafetero I (grupo «Ciudades y regiones» en Temas); 52 MAR Arrecifes y vida marina, 53 AGU Aguas dulces (Naturaleza); 54 PBA Pueblos I: Boyacá y Santander, 55 PBB Pueblos II: Antioquia y Eje Cafetero, 56 PTA Puertas y ventanas I: Caribe, 57 PTB Puertas y ventanas II: Andes (grupo «Pueblos y puertas»). 330 postales: A Óleo, B Serigrafía y C Minimal iguales; D y E: Grabado antiguo / Papel recortado (CLA, CTG, BOG, MED, EJE, AGU), Lámina de naturalista / Papel recortado (MAR), Retablo popular / Papel recortado (PBA a PTB). Sin Acuarela, Gouache ni Linograbado. NO están: 34, 35, 36 y 68 (canceladas) ni música (58 a 60) y platos (61, 62), que no están aprobados.

- **Fotos:** carpetas `fotos-cla/` … `fotos-ptb/` de la rama `fotos-vir-canva`; las postales vienen en **JPG** (`repoPhotos(…, "jpg")`) y no hay PDF de impresión. Las 2.706 direcciones se verificaron (todas 200). El despliegue las copia a R2 con los mismos pasos de siempre (`coleccion-XXX-fotos` y `038`); son ~2.700 fotos: pueden hacer falta varios despliegues. Cuando estén en R2 y verificadas con el diagnóstico, se pueden quitar las carpetas `fotos-*` de estas colecciones del árbol de trabajo (sin reescribir historia).
- **Familias** (`palmera-afinidad.ts`): `destinos` suma CLA, CTG, BOG, MED y EJE; nuevas `agua` (MAR, AGU) y `pueblos` (PBA, PBB, PTA, PTB).
- **Destinos** (`data/destinos.json`): cada diseño lleva su lugar (Cartagena, Bogotá, Medellín, Eje Cafetero, Santander, Boyacá, Antioquia, Guatapé…); MAR lleva «Colombia». Nuevos: Guatapé, Antioquia, Huila, Norte de Santander y Barranquilla. `data/postales.json` ya trae las 1.038 postales. Las series por destino de Cartagena y Bogotá ya se publican (ver más abajo).

## Series por destino: Cartagena y Bogotá (2026-12-21)

Aprobadas por Juan. Una serie de 6 postales por destino y por estilo, solo en A Óleo, B Serigrafía y C Minimal de línea (los estilos D y E cambian de una colección a otra y no se pueden mezclar): 3 series de Cartagena y 3 de Bogotá, $30.000 (antes $36.000). Cartagena: Torre del Reloj, Castillo San Felipe de Barajas (CTG), Catedral de Cartagena y Convento de la Popa (SAC), Balcón de Cartagena (PTA) e Islas del Rosario (CTG). Bogotá: La Candelaria, Teatro Colón, Museo del Oro y Torre Colpatria (BOG), Basílica del Voto Nacional (SAO) y Portón de La Candelaria (PTB). Código `lpv-destino-{destino}-{estilo}-KIT`; llevan las 6 postales como componentes (el inventario sale de ellas), el destino como etiqueta y salen primero en la página del destino y en «Series de 6». Las fotos son las de sus 6 postales (no hay fotos propias de la serie todavía). El paso `039-series-de-destino` las crea cuando las 18 postales de cada destino están a la venta y con la foto ya en R2. Ver `lapalmeraviajera-destino-series.ts`.

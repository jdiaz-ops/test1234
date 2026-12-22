import { z } from "zod";

/// Configuración visual completa de "Mi tienda" — el shape que vive en
/// BrandTheme.draftConfig/publishedConfig (ver el schema). Validado acá,
/// no en Prisma, para poder ajustar campos sin migrar — mismo criterio
/// que src/lib/storefront-sections.ts. Ver conversación del 2026-09-14,
/// recorrido completo del editor de diseño de Tiendanube.

/// z.object({...}).default({}) NO vuelve a correr los defaults de cada
/// campo cuando la llave falta en el input — usa el objeto vacío tal
/// cual. Este helper arma el default de verdad parseando `{}` a través
/// del propio schema, así que cada nivel queda completo aunque el padre
/// nunca haya mandado esa llave.
// zod v4 no infiere bien el tipo de retorno de .default() cuando el shape
// viene de un genérico abierto (Shape extends z.ZodRawShape) — el objeto
// de salida es idéntico con o sin el wrapper ZodDefault (el default solo
// cambia qué acepta el INPUT como undefined, no el shape del output), así
// que se castea de vuelta a ZodObject<Shape> para no arrastrar el error
// de tipos a cada uso de withDefaults.
function withDefaults<Shape extends z.ZodRawShape>(shape: Shape) {
  const schema = z.object(shape);
  const withDefault = (schema as z.ZodTypeAny).default(() => schema.parse({}));
  return withDefault as unknown as typeof schema;
}

// ----------------------------------------------------------------------------
// Colores — por defecto blanco y negro (fondo blanco, textos y botones
// negros, gris claro para la barra de anuncio): muchas marcas son blanco y
// negro y así arrancan sin tocar nada; la que quiera color lo personaliza.
// Antes el default era el rosado/nude del portal de Marcolini. Las tiendas
// que ya guardaron sus colores no cambian. Ver conversación del 2026-09-30.
// ----------------------------------------------------------------------------

const hexColor = () =>
  z
    .string()
    .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Color inválido (ej. #d1477b)");

export const DEFAULT_COLORS = {
  principal: "#111111",
  secundario: "#f2f2f2",
  acento: "#111111",
  usarAcento: false,
  fondo: "#ffffff",
  texto: "#111111",
  botones: "#111111",
};

const colorsSchema = withDefaults({
  /// Botones, precios, links, firma de marca.
  principal: hexColor().default(DEFAULT_COLORS.principal),
  /// Fondo de la barra de anuncio.
  secundario: hexColor().default(DEFAULT_COLORS.secundario),
  /// Promociones, mensajes de descuento, envío gratis — solo si
  /// usarAcento = true; si no, se usa `principal` en su lugar.
  acento: hexColor().default(DEFAULT_COLORS.acento),
  usarAcento: z.boolean().default(DEFAULT_COLORS.usarAcento),
  fondo: hexColor().default(DEFAULT_COLORS.fondo),
  texto: hexColor().default(DEFAULT_COLORS.texto),
  /// Todos los botones de compra (agregar al carrito, ir al pago, pagar).
  /// Antes salían con `principal` (rosado) en unos lados y con `texto` en
  /// otros — la marca los vio de dos colores distintos y pidió un solo
  /// control. Las tiendas guardadas antes de este campo reciben el
  /// default (negro). Ver conversación del 2026-09-30.
  botones: hexColor().default(DEFAULT_COLORS.botones),
});

// ----------------------------------------------------------------------------
// Tipografía — catálogo curado de Google Fonts (no texto libre, para no
// depender de una familia que no exista o sea ilegible). "Instrument Sans"
// y "Karla" son las de Marcolini, ya cargadas en el layout raíz — elegirlas
// no dispara una segunda descarga.
// ----------------------------------------------------------------------------

export const GOOGLE_FONT_OPTIONS = [
  { value: "Instrument Sans", stack: "'Instrument Sans', -apple-system, sans-serif", weights: "500;600;700", builtin: true },
  { value: "Karla", stack: "'Karla', -apple-system, sans-serif", weights: "400;500;600", builtin: true },
  { value: "Montserrat", stack: "'Montserrat', -apple-system, sans-serif", weights: "400;500;600;700", builtin: false },
  { value: "Poppins", stack: "'Poppins', -apple-system, sans-serif", weights: "400;500;600;700", builtin: false },
  { value: "Nunito Sans", stack: "'Nunito Sans', -apple-system, sans-serif", weights: "400;500;600;700", builtin: false },
  { value: "Inter", stack: "'Inter', -apple-system, sans-serif", weights: "400;500;600;700", builtin: false },
  { value: "Raleway", stack: "'Raleway', -apple-system, sans-serif", weights: "400;500;600;700", builtin: false },
  { value: "Work Sans", stack: "'Work Sans', -apple-system, sans-serif", weights: "400;500;600;700", builtin: false },
  { value: "Playfair Display", stack: "'Playfair Display', Georgia, serif", weights: "500;600;700", builtin: false },
  { value: "Lora", stack: "'Lora', Georgia, serif", weights: "400;500;600;700", builtin: false },
  { value: "DM Serif Display", stack: "'DM Serif Display', Georgia, serif", weights: "400", builtin: false },
] as const;

const FONT_VALUES = GOOGLE_FONT_OPTIONS.map((f) => f.value) as [string, ...string[]];

/// Una familia de Google Fonts fuera del catálogo: la de la tienda
/// original al duplicarla, para que la letra quede igual ("fuentes
/// iguales", 2026-10-19). Que exista en Google se revisa al leerla (ver
/// googleFontExists en shopify-store-reader.ts); acá solo se exige un
/// nombre seguro para el CSS y la URL.
export const FONT_FAMILY_RE = /^[A-Za-z0-9][A-Za-z0-9 ]{0,58}[A-Za-z0-9]$/;

export function isCatalogFont(value: string) {
  return GOOGLE_FONT_OPTIONS.some((f) => f.value === value);
}

/// Una letra que la tienda puede usar: del catálogo o de Google Fonts.
export function isFontValue(value: string) {
  return isCatalogFont(value) || FONT_FAMILY_RE.test(value);
}

const SERIF_FONT_HINT = /serif|garamond|baskerville|caslon|bodoni|didot|georgia|times|cormorant|playfair|merriweather|lora|prata|abril|crimson/i;

export function fontStack(value: string): string {
  const option = GOOGLE_FONT_OPTIONS.find((f) => f.value === value);
  if (option) return option.stack;
  if (FONT_FAMILY_RE.test(value)) {
    const serif = SERIF_FONT_HINT.test(value) && !/sans/i.test(value);
    return `'${value}', ${serif ? "Georgia, serif" : "-apple-system, sans-serif"}`;
  }
  return "'Instrument Sans', -apple-system, sans-serif";
}

/// Construye la URL de Google Fonts para las familias que no vienen ya
/// cargadas por next/font en el layout raíz — evita una descarga inútil
/// cuando la marca dejó la tipografía por defecto.
export function buildGoogleFontsUrl(families: string[]): string | null {
  const unique = Array.from(new Set(families));
  const toLoad = unique
    .map((v) => GOOGLE_FONT_OPTIONS.find((f) => f.value === v))
    .filter((f): f is (typeof GOOGLE_FONT_OPTIONS)[number] => !!f && !f.builtin);
  const custom = unique.filter((v) => !isCatalogFont(v) && FONT_FAMILY_RE.test(v));
  if (toLoad.length === 0 && custom.length === 0) return null;
  if (custom.length === 0) {
    const params = toLoad
      .map((f) => `family=${encodeURIComponent(f.value)}:wght@${f.weights}`)
      .join("&");
    return `https://fonts.googleapis.com/css2?${params}&display=swap`;
  }
  // Con una letra de afuera del catálogo no se saben sus pesos: la API
  // clásica de Google devuelve los que la familia tenga de los pedidos (la
  // nueva rechaza la URL entera si falta uno).
  const families1 = [
    ...toLoad.map((f) => `${f.value.replace(/ /g, "+")}:${f.weights.replace(/;/g, ",")}`),
    ...custom.map((v) => `${v.replace(/ /g, "+")}:400,500,600,700`),
  ];
  return `https://fonts.googleapis.com/css?family=${families1.join("|")}&display=swap`;
}

const fontValueSchema = (fallback: string) => z.string().refine(isFontValue, "Letra inválida").default(fallback);

const typographySchema = withDefaults({
  headingFont: fontValueSchema("Instrument Sans"),
  bodyFont: fontValueSchema("Karla"),
});

// ----------------------------------------------------------------------------
// Tipo de diseño
// ----------------------------------------------------------------------------

const designTypeSchema = withDefaults({
  /// true = el look actual (bordes redondeados en tarjetas/banners/
  /// botones). false aplica un radio más chico — no cuadra 100% cada
  /// componente, es un ajuste global razonable, no un rediseño por
  /// componente.
  roundedBorders: z.boolean().default(true),
  /// Guardado para más adelante — la vitrina no usa hoy un sistema de
  /// íconos con variante "grueso/fino" (son mayormente emoji), así que
  /// este toggle todavía no cambia nada visible.
  boldIcons: z.boolean().default(false),
  /// Espacio arriba y abajo de cada sección de la página de inicio (ver
  /// SECTION_SPACING_PX). Antes cada sección traía 32 a 40 px por lado y
  /// entre un título y lo que seguía quedaba un hueco enorme (pedido del
  /// 2026-10-19: "el gap … es enorme … en todos").
  sectionSpacing: z.enum(["compact", "normal", "wide"]).default("normal"),
});

/// Píxeles por lado [celular, computador] de cada sección de la portada.
export const SECTION_SPACING_PX = { compact: [10, 16], normal: [16, 26], wide: [30, 44] } as const;

// ----------------------------------------------------------------------------
// Encabezado
// ----------------------------------------------------------------------------

const headerSchema = withDefaults({
  bgColorRef: z.enum(["principal", "fondo", "texto"]).default("fondo"),
  /// Color de la franja del logo en el checkout. null = el mismo del
  /// encabezado de la tienda. Antes era un gris fijo que no se podía
  /// cambiar. Ver conversación del 2026-10-02.
  checkoutBgColor: hexColor().nullable().default(null),
  sticky: z.boolean().default(true),
  /// El nombre de la marca en texto al lado del logo («La Palmera / VIAJERA»).
  /// Apagado por defecto: con logo va solo el logo.
  showNameBesideLogo: z.boolean().default(false),
  /// "custom" = el ancho exacto de logoWidth, como "Ancho del logo" en
  /// Shopify. Pedido del 2026-10-19 ("el logo casi no se ve"): un logo
  /// ancho y delgado se veía diminuto con las tres alturas fijas.
  logoSize: z.enum(["small", "medium", "large", "custom"]).default("medium"),
  /// Ancho del logo en computador, en píxeles, cuando logoSize es
  /// "custom". Duplicar tienda copia el de la tienda original (ver
  /// extractLogoWidth en shopify-theme.ts). En celular se achica si no cabe.
  logoWidth: z.coerce.number().int().min(40).max(400).default(160),
  /// Si el menú de navegación (ver StorefrontMenuPanel) se muestra en el
  /// encabezado — en computadora siempre como links normales; en celular,
  /// según mobile.menuStyle (ver store-header.tsx). El control del pie de
  /// página es aparte, ver footer.menuPrimary.show — habilitado por
  /// defecto. Ver conversación del 2026-09-14.
  showMenu: z.boolean().default(true),
  /// Buscador en el encabezado, en celular y computadora a la vez: en
  /// celular es la barra de búsqueda junto al logo, en computadora la
  /// lupa junto al carrito. Reemplaza a mobile.show, que solo aplicaba a
  /// celular ("la opción de poder ver o no el buscador"). Ver conversación
  /// del 2026-09-30.
  showSearch: z.boolean().default(true),
  mobile: withDefaults({
    logoPosition: z.enum(["center", "left"]).default("center"),
    show: z.enum(["search", "categories", "icons"]).default("search"),
    /// "hamburger" = ícono a la izquierda del logo que abre un panel
    /// lateral; "below" = fila deslizable con los ítems debajo del
    /// encabezado. Antes se mostraban las dos formas a la vez; pedido
    /// explícito de elegir una (2026-09-15). Por defecto el lateral: con
    /// un menú de varias colecciones la fila no es práctica (2026-10-18).
    menuStyle: z.enum(["hamburger", "below"]).default("hamburger"),
  }),
  desktop: withDefaults({
    logoPosition: z.enum(["left", "center"]).default("left"),
    iconSize: z.enum(["large", "small"]).default("large"),
  }),
});

const announcementMessageSchema = z.object({
  text: z.string().max(200),
  link: z.string().max(300).optional().or(z.literal("")),
});

const announcementBarSchema = withDefaults({
  enabled: z.boolean().default(false),
  /// Hasta 4 — pedido explícito de la marca ("3 o 4 textos que se
  /// deslizan"), ver conversación del 2026-09-15.
  messages: z.array(announcementMessageSchema).max(4).default([]),
  /// Colores, letra y tamaño propios de la barra, elegidos directo con
  /// selector/código y lista de fuentes — independientes de la paleta
  /// general ("mejor dame la opción ahí mismo... independiente del módulo
  /// de colores generales"). null = sigue la paleta como siempre:
  /// secundario de fondo, texto de letra, y la letra del cuerpo. Ver
  /// conversación del 2026-09-30.
  bgColor: hexColor().nullable().default(null),
  textColor: hexColor().nullable().default(null),
  font: z.enum(FONT_VALUES).nullable().default(null),
  textSize: z.enum(["small", "medium", "large"]).default("small"),
});

// ----------------------------------------------------------------------------
// Footer — no existía en la vitrina, se construye de cero (ver
// storefront-footer.tsx).
// ----------------------------------------------------------------------------

const footerSchema = withDefaults({
  /// «classic»: las columnas de siempre. «brand»: el logo con el nombre, una frase y tres columnas
  /// de enlaces (Explora, Tienda, Ayuda), con Instagram abajo (pedido del 2026-12-22, La Palmera Viajera).
  layout: z.enum(["classic", "brand"]).default("classic"),
  tagline: z.string().max(120).default(""),
  useCustomColors: z.boolean().default(false),
  bgColorRef: z.enum(["principal", "secundario", "acento", "fondo", "texto"]).default("texto"),
  textColorRef: z.enum(["principal", "secundario", "acento", "fondo", "texto"]).default("fondo"),
  aboutUs: withDefaults({
    show: z.boolean().default(false),
    title: z.string().max(100).default(""),
    description: z.string().max(500).default(""),
  }),
  menuPrimary: withDefaults({
    show: z.boolean().default(true),
    title: z.string().max(60).default("Categorías"),
  }),
  menuSecondary: withDefaults({
    show: z.boolean().default(false),
    title: z.string().max(60).default(""),
  }),
  contact: withDefaults({
    show: z.boolean().default(true),
    title: z.string().max(60).default("Contáctanos"),
  }),
  social: withDefaults({ title: z.string().max(60).default("Síguenos") }),
  /// Ya no se usan: "Mostrar las opciones de envío / los métodos de pago"
  /// y los sellos personalizados se quitaron de Diseño y del pie de la
  /// vitrina (pedido del 2026-10-19). Quedan para no romper los temas
  /// guardados.
  showShippingOptions: z.boolean().default(false),
  showPaymentMethods: z.boolean().default(false),
  seals: z.array(z.object({ imageUrl: z.string().min(1) })).max(6).default([]),
});

// ----------------------------------------------------------------------------
// Listado de productos
// ----------------------------------------------------------------------------

/// Solo "productos por fila": las opciones de compra rápida, variantes de
/// color, segunda foto y carrusel (nunca implementadas en la tarjeta) y la
/// sección aparte "Página de colección" se quitaron a pedido de la marca
/// — la tarjeta de producto es una sola en toda la tienda (ver
/// ProductCard). Ver conversación del 2026-09-30.
const productListingSchema = withDefaults({
  productsPerRow: z.enum(["1-3", "2-4"]).default("2-4"),
  /// Apagado (por defecto): los productos sin unidades no aparecen en la
  /// vitrina (catálogo, colecciones, novedades, buscador…); su página sigue
  /// abierta por link directo. Prendido: se ven con la etiqueta "Agotado".
  /// Ver product-stock.ts y conversación del 2026-10-18.
  showSoldOut: z.boolean().default(false),
  /// Forma de la foto en las tarjetas de producto — todas las tarjetas
  /// iguales, recortando parejo lo que sobre. "auto" (por defecto): la
  /// forma que más usan las fotos de la tienda, medida por la plataforma
  /// (ver photo-shape-service.ts); o cuadradas, o verticales 4:5. Antes
  /// eran siempre cuadradas y a las fotos verticales se les cortaba el
  /// texto de arriba y de abajo; "cada foto con su forma" (el "natural" que
  /// existió unas horas) dejaba las tarjetas disparejas y se quitó: quien lo
  /// tenga guardado pasa a "auto". Conversación del 2026-10-19.
  imageRatio: z.preprocess((v) => (v === "natural" ? "auto" : v), z.enum(["auto", "square", "portrait"]).default("auto")),
  /// Cómo llena la foto su marco en las tarjetas: "cover" (por defecto)
  /// recorta lo que sobre; "contain" muestra la foto completa, sin cortar ni
  /// estirar (con el fondo de la tienda en lo que sobre). Para fotos con
  /// texto abajo, como las postales de La Palmera Viajera (2:3 en marcos 4:5).
  /// "auto": completa solo si la foto es mucho más alta que el marco (como
  /// las postales 2:3), y recortada parejo en las demás.
  imageFit: z.enum(["cover", "contain", "auto"]).default("cover"),
  /// La burbuja de descuento sobre la foto: "20% OFF" (como Beauty
  /// Solution en Shopify), "-20%" o ninguna. Ver DiscountPill.
  discountBadge: z.enum(["percent-off", "minus", "hidden"]).default("percent-off"),
});

// ----------------------------------------------------------------------------
// Detalle de producto
// ----------------------------------------------------------------------------

export const TRUST_ICON_OPTIONS = [
  { value: "NONE", label: "Sin ícono", emoji: null },
  { value: "SHIPPING", label: "Envíos", emoji: "🚚" },
  { value: "PAYMENT", label: "Tarjetas de crédito", emoji: "💳" },
  { value: "SECURITY", label: "Seguridad", emoji: "🔒" },
  { value: "RETURNS", label: "Cambios y devoluciones", emoji: "🔄" },
] as const;
const TRUST_ICON_VALUES = TRUST_ICON_OPTIONS.map((i) => i.value) as [string, ...string[]];

const purchaseInfoItemSchema = z.object({
  show: z.boolean().default(false),
  icon: z.enum(TRUST_ICON_VALUES).default("NONE"),
  title: z.string().max(80).default(""),
  description: z.string().max(200).default(""),
});

const productDetailSchema = withDefaults({
  /// Barra flotante con el producto + "Agregar al carrito" que aparece
  /// cuando el comprador scrollea y pierde de vista el botón principal —
  /// habilitado por defecto (conviene), la marca lo puede apagar. Ver
  /// conversación del 2026-09-14.
  floatingAddToCart: z.boolean().default(true),
  showSavedAmount: z.boolean().default(true),
  variantsAsButtons: z.boolean().default(true),
  showStock: z.boolean().default(true),
  /// Ya no se usan: la foto de la variante de color como botón, la guía de
  /// tallas y el aviso de "últimas unidades" se quitaron de Diseño y de la
  /// vitrina (pedido del 2026-10-19). Quedan para no romper los temas
  /// guardados.
  colorVariantAsPhoto: z.boolean().default(false),
  sizeGuidePageSlug: z.string().nullable().default(null),
  lowStock: withDefaults({
    enabled: z.boolean().default(false),
    threshold: z.coerce.number().int().min(1).max(1000).default(5),
    lastUnitMessage: z.string().max(120).default("¡No te lo pierdas, es el último!"),
  }),
  relatedTitles: withDefaults({
    alternative: z.string().max(80).default("Productos similares"),
    complementary: z.string().max(80).default("Para comprar con este producto"),
  }),
  purchaseInfo: z
    .array(purchaseInfoItemSchema)
    .length(3)
    .default(() => [
      purchaseInfoItemSchema.parse({}),
      purchaseInfoItemSchema.parse({}),
      purchaseInfoItemSchema.parse({}),
    ]),
});

// ----------------------------------------------------------------------------
// Carrito
// ----------------------------------------------------------------------------

/// "Ver más productos", monto mínimo de compra, carrito rápido y la
/// calculadora de envío en el carrito se quitaron a pedido de la marca
/// (simplificar). Ver conversación del 2026-09-30.
const cartSchema = withDefaults({
  suggestComplementary: z.boolean().default(false),
  /// Ya no se usa: desde el 2026-10-19 el código de descuento va solo en
  /// la página de pago (pedido de la marca). Queda para no romper los
  /// temas guardados.
  allowCoupon: z.boolean().default(true),
});

// ----------------------------------------------------------------------------
// Navegador móvil — barra flotante fija abajo, solo en celular, al estilo
// app nativa (Home/Categorías/Carrito). Siempre son exactamente 3 ítems
// fijos (no se agregan/quitan/reordenan) — la marca edita texto, link y
// (opcional) el ícono de cada uno subiendo su propia imagen; si no sube
// nada, se usa el ícono predefinido de esa posición (ver
// MOBILE_NAV_DEFAULT_LABELS/mobile-nav-icons.tsx). Habilitado por
// defecto. Ver conversación del 2026-09-14.
// ----------------------------------------------------------------------------

const mobileNavItemSchema = z.object({
  enabled: z.boolean().default(true),
  label: z.string().max(20).default(""),
  url: z.string().max(300).default(""),
  /// null = usa el ícono predefinido de esta posición.
  iconUrl: z.string().nullable().default(null),
});

export const MOBILE_NAV_DEFAULTS: { label: string; url: string }[] = [
  { label: "Inicio", url: "/" },
  { label: "Categorías", url: "/coleccion" },
  { label: "Carrito", url: "/carrito" },
];

const mobileNavSchema = withDefaults({
  enabled: z.boolean().default(true),
  items: z
    .array(mobileNavItemSchema)
    .length(3)
    .default(() => MOBILE_NAV_DEFAULTS.map((d) => mobileNavItemSchema.parse(d))),
});

// ----------------------------------------------------------------------------
// Pop-up promocional — vive a nivel de tema, no es una sección de la home
// (se muestra encima de toda la tienda). Sin newsletter — ver
// conversación del 2026-09-14: esta plataforma no habla de marketing por
// correo.
// ----------------------------------------------------------------------------

const popupSchema = withDefaults({
  enabled: z.boolean().default(false),
  imageUrl: z.string().nullable().default(null),
  phrase: z.string().max(160).default(""),
  link: z.string().max(300).nullable().default(null),
  /// Ventana de bienvenida con correo (pedido del 2026-12-19): pide el
  /// correo a cambio de un código de descuento y lo guarda como cliente
  /// suscrito (Clientes → Suscritos). En celular y en computador.
  emailCapture: z.boolean().default(false),
  title: z.string().max(120).default(""),
  subtitle: z.string().max(200).default(""),
  buttonText: z.string().max(40).default(""),
  /// El código que se muestra al dejar el correo (se crea en Descuentos).
  discountCode: z.string().max(40).default(""),
});

/// Botón flotante de WhatsApp en la tienda (pedido del 2026-12-19). `number`
/// va con indicativo y solo dígitos (573134058607); `message` es el texto con
/// el que abre la conversación.
const whatsappSchema = withDefaults({
  enabled: z.boolean().default(false),
  number: z.string().regex(/^\d{8,15}$/).nullable().default(null),
  message: z.string().max(200).default(""),
});

// ----------------------------------------------------------------------------
// Config completa
// ----------------------------------------------------------------------------

export const themeConfigSchema = z.object({
  colors: colorsSchema,
  typography: typographySchema,
  designType: designTypeSchema,
  header: headerSchema,
  announcementBar: announcementBarSchema,
  footer: footerSchema,
  productListing: productListingSchema,
  productDetail: productDetailSchema,
  cart: cartSchema,
  mobileNav: mobileNavSchema,
  popup: popupSchema,
  whatsapp: whatsappSchema,
  /// CSS libre "para diseñadores web" — se sanea (sin @import, sin
  /// expression(), tope de tamaño) antes de inyectarse en la vitrina. Ver
  /// sanitizeCustomCss.
  customCss: z.string().max(20000).default(""),
});

export type ThemeConfig = z.infer<typeof themeConfigSchema>;

/// La forma real de las tarjetas una vez resuelta la "auto" de la tienda.
export type PhotoShape = "square" | "portrait";

export const DEFAULT_THEME_CONFIG: ThemeConfig = themeConfigSchema.parse({});

export function parseThemeConfig(data: unknown): ThemeConfig {
  return themeConfigSchema.parse(data ?? {});
}

/// Merge profundo para PATCH parcial del borrador — objetos planos se
/// combinan recursivamente, arrays y todo lo demás se reemplaza entero
/// (ej. mandar `announcementBar.messages` reemplaza la lista completa, no
/// la concatena).
export function deepMergeThemeConfig(
  base: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    const baseValue = result[key];
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      baseValue &&
      typeof baseValue === "object" &&
      !Array.isArray(baseValue)
    ) {
      result[key] = deepMergeThemeConfig(
        baseValue as Record<string, unknown>,
        value as Record<string, unknown>,
      );
    } else {
      result[key] = value;
    }
  }
  return result;
}

/// Quita lo peligroso de un CSS libre antes de guardarlo/inyectarlo: nada
/// de @import (podría cargar recursos externos sin que la marca lo note),
/// nada de expression() (viejo vector de XSS en IE, inofensivo hoy pero
/// gratis de bloquear), y nada de </style> (para no poder cerrar la
/// etiqueta e inyectar HTML/script). No es un parser CSS real, es una
/// blocklist simple — suficiente porque esto nunca se ejecuta como JS, es
/// texto que el navegador interpreta como reglas de estilo nada más.
export function sanitizeCustomCss(raw: string): string {
  return raw
    .replace(/@import[^;]*;?/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/<\/style/gi, "")
    .slice(0, 20000);
}

/// Resuelve un color "por rol" (principal/secundario/acento/fondo/texto)
/// al valor hex real — usado por header/footer para saber a qué color
/// concreto apunta su referencia.
export function resolveColorRef(
  colors: ThemeConfig["colors"],
  ref: "principal" | "secundario" | "acento" | "fondo" | "texto",
): string {
  if (ref === "acento" && !colors.usarAcento) return colors.principal;
  return colors[ref];
}

/// Traduce el tema a variables CSS para el wrapper de la vitrina — de ahí
/// para abajo, TODOS los componentes que ya usan bg-brand-accent,
/// text-brand-ink, etc. (ver globals.css) quedan con los colores de la
/// marca sin tocar un solo componente. Los tonos "soft"/"line" que no se
/// configuran directo se derivan con color-mix() en el navegador — no
/// hace falta una librería de color en el servidor para aclarar/oscurecer
/// un hex.
/// Blanco o negro, el que más contraste haga con `hex` — para el texto
/// de los botones, que la marca no elige aparte (un botón negro con letras
/// negras sería invisible). Luminancia relativa aproximada (sRGB).
export function contrastTextFor(hex: string): "#ffffff" | "#111111" {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return "#ffffff";
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.6 ? "#111111" : "#ffffff";
}

export function themeToCssVars(theme: ThemeConfig): Record<string, string> {
  const { colors, typography } = theme;
  const highlight = resolveColorRef(colors, "acento");
  return {
    "--brand-bg": colors.fondo,
    "--brand-surface": "#ffffff",
    "--brand-ink": colors.texto,
    "--brand-ink-soft": `color-mix(in srgb, ${colors.texto} 55%, white)`,
    "--brand-accent": colors.principal,
    "--brand-accent-soft": `color-mix(in srgb, ${colors.principal} 16%, white)`,
    "--brand-line": `color-mix(in srgb, ${colors.texto} 12%, white)`,
    "--brand-secondary": colors.secundario,
    "--brand-highlight": highlight,
    "--brand-button": colors.botones,
    "--brand-button-text": contrastTextFor(colors.botones),
    "--font-display": fontStack(typography.headingFont),
    "--font-body": fontStack(typography.bodyFont),
    "--section-pad-y": `${SECTION_SPACING_PX[theme.designType.sectionSpacing][0]}px`,
    "--section-pad-y-lg": `${SECTION_SPACING_PX[theme.designType.sectionSpacing][1]}px`,
  };
}

/// El radio de borde global — se aplica vía [data-rounded] en globals.css
/// (ver la regla ahí), esto solo decide qué atributo poner.
export function roundedDataAttr(theme: ThemeConfig): "true" | "false" {
  return theme.designType.roundedBorders ? "true" : "false";
}

/// Fondo de la franja del logo en el checkout: el color propio si la marca
/// eligió uno, si no el mismo del encabezado de la tienda.
export function checkoutHeaderColor(theme: ThemeConfig): string {
  if (theme.header.checkoutBgColor) return theme.header.checkoutBgColor;
  return theme.header.bgColorRef === "fondo"
    ? theme.colors.fondo
    : resolveColorRef(theme.colors, theme.header.bgColorRef);
}

import { z } from "zod";
import { SECTION_TYPES } from "@/lib/storefront-sections";

export const updateBrandProfileSchema = z.object({
  companyName: z.string().min(2, "Ingresa el nombre de la marca"),
  legalName: z.string().optional().or(z.literal("")),
  taxId: z.string().optional().or(z.literal("")),
  description: z.string().max(150).optional().or(z.literal("")),
  city: z.string().optional().or(z.literal("")),
  websiteUrl: z
    .string()
    .url("Ingresa una URL válida (https://...)")
    .optional()
    .or(z.literal("")),
  phone: z.string().optional().or(z.literal("")),
  fiscalAddress: z.string().optional().or(z.literal("")),
  taxRegime: z.string().optional().or(z.literal("")),
  legalRepName: z.string().optional().or(z.literal("")),
  legalRepId: z.string().optional().or(z.literal("")),
  instagramHandle: z.string().optional().or(z.literal("")),
  tiktokHandle: z.string().optional().or(z.literal("")),
});

export const setProductFeaturedSchema = z.object({
  productId: z.string().min(1),
  featured: z.boolean(),
});

export const updateStoreSchema = z.object({
  storeType: z.enum(["SHOPIFY", "WOOCOMMERCE", "OTHER"]),
  storeUrl: z.string().url("Ingresa una URL válida (https://...)"),
  shopifyAccessToken: z.string().optional().or(z.literal("")),
  wooConsumerKey: z.string().optional().or(z.literal("")),
  wooConsumerSecret: z.string().optional().or(z.literal("")),
});

// ----------------------------------------------------------------------------
// "Mi tienda" — catálogo, pagos y envíos propios de Marcolini (ver
// conversación del 2026-09-06). Independiente de tener o no una tienda
// Shopify/WooCommerce conectada.
// ----------------------------------------------------------------------------

/// slug: minúsculas, números y guiones — nada de espacios ni acentos, para
/// que sirva directo en una URL (marcolini.lat/{slug} o
/// marcolini.lat/{storefrontSlug}/{slug}).
const slugField = z
  .string()
  .min(2, "Mínimo 2 caracteres")
  .max(60, "Máximo 60 caracteres")
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Solo minúsculas, números y guiones — sin espacios ni acentos",
  );

/// Una variante (talla/color/etc.) — precio null = usa el precio base del
/// producto. Ver ProductVariant en el schema y product-variants-editor.tsx.
const variantInputSchema = z.object({
  option1Value: z.string().min(1).nullable(),
  option2Value: z.string().min(1).nullable(),
  option3Value: z.string().min(1).nullable(),
  price: z.number().positive().nullable(),
  sku: z.string().max(120).optional().or(z.literal("")),
  barcode: z.string().max(120).optional().or(z.literal("")),
  /// null = sin control de inventario (ver ProductVariant.stock).
  stock: z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? null : value),
    z.coerce.number().int().min(0, "No puede ser negativo").nullable(),
  ),
  weight: z.number().min(0, "No puede ser negativo").nullable(),
  weightUnit: z.enum(["KG", "G"]).default("KG"),
  /// Foto propia de la variante. Si no viene (el formulario de editar no
  /// la maneja todavía), se conserva la que tenía.
  imageUrl: z.string().max(1000).regex(/^https?:\/\//, "URL de imagen inválida").optional().nullable(),
});

const productBaseSchema = z.object({
  name: z.string().min(2, "Ingresa el nombre del producto"),
  /// HTML del editor de texto enriquecido (ver rich-text-editor.tsx) — se
  /// sanea antes de guardar (ver sanitizeProductDescription), acá solo se
  /// pone un tope generoso porque el markup pesa más que el texto visible.
  description: z
    .string()
    .max(20000, "La descripción es demasiado larga")
    .optional()
    .or(z.literal("")),
  /// Cuando hasVariants = true este valor no se usa (cada variante trae el
  /// suyo) — por eso la cota es solo "no negativo" acá; que sea > 0 de
  /// verdad se exige en requireStockOrVariants, condicionado a
  /// !hasVariants.
  price: z.coerce.number().min(0, "No puede ser negativo"),
  compareAtPrice: z.coerce.number().positive().optional().nullable(),
  /// Galería — la primera es la portada (ver ProductImage.position). Antes
  /// era un solo imageUrl; ver conversación del 2026-09-14.
  images: z.array(z.string().min(1)).default([]),
  slug: slugField,
  sku: z.string().max(120).optional().or(z.literal("")),
  barcode: z.string().max(120).optional().or(z.literal("")),
  /// Kilogramos — opcional, solo hace falta si la marca configuró una
  /// regla de envío por peso (ver ShippingZoneRate).
  weight: z.coerce.number().min(0, "No puede ser negativo").optional().nullable(),
  weightUnit: z.enum(["KG", "G"]).default("KG"),
  /// En un producto SERVICE, esto son "cupos disponibles" — mismo campo,
  /// otro nombre en la interfaz. Obligatorio desde el 2026-09-14 salvo con
  /// variantes (ahí null, el stock real vive por variante) — antes era
  /// opcional del todo, confundía a las marcas.
  stock: z.coerce
    .number()
    .int()
    .min(0, "No puede ser negativo")
    .optional()
    .nullable(),
  /// Reemplaza la vieja casilla "Disponible para la venta" — igual a
  /// Shopify (Activo/Borrador/No listado). `available` se sigue
  /// derivando de esto al guardar (ver brand-store-product-service.ts),
  /// así que no hace falta mandarlo aparte.
  status: z.enum(["ACTIVE", "DRAFT", "UNLISTED"]).default("ACTIVE"),
  type: z.enum(["PHYSICAL", "SERVICE", "DIGITAL"]).default("PHYSICAL"),
  serviceModality: z.enum(["VIRTUAL", "PRESENCIAL"]).optional().nullable(),
  serviceDurationMinutes: z.coerce
    .number()
    .int()
    .min(1, "Mínimo 1 minuto")
    .max(600, "Máximo 600 minutos")
    .optional()
    .nullable(),
  serviceLocation: z.string().max(300).optional().or(z.literal("")),
  digitalFileUrl: z.string().max(500).optional().or(z.literal("")),
  collectionIds: z.array(z.string().min(1)).default([]),
  hasVariants: z.boolean().default(false),
  optionNames: z.array(z.string().min(1).max(40)).max(3).default([]),
  variants: z.array(variantInputSchema).default([]),
  /// Página del producto (ver Product.includesTitle): "Qué incluye" (una
  /// línea por cosa), la cuenta regresiva en hora de Colombia
  /// ("2026-12-24T23:59"; "" la quita) y la descripción con letra grande.
  /// Sin el campo, al editar queda como estaba.
  includesTitle: z.string().max(60, "El título de «Qué incluye» es muy largo (máximo 60 letras).").optional(),
  includesItems: z
    .array(z.string().max(120, "Cada línea de «Qué incluye» puede tener hasta 120 letras."))
    .max(15, "«Qué incluye» puede tener hasta 15 líneas.")
    .optional(),
  countdownEndsAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Revisa la fecha y la hora de la cuenta regresiva.")
    .optional()
    .or(z.literal("")),
  countdownText: z.string().max(80, "El texto de la cuenta regresiva es muy largo (máximo 80 letras).").optional(),
  largeDescription: z.boolean().optional(),
});

/// Un producto SERVICE necesita decir si es virtual o presencial, y dónde
/// (dirección, o el link/instrucciones de la videollamada) — se valida acá
/// en vez de con campos requeridos en el schema base porque solo aplica
/// cuando type = SERVICE.
function requireServiceFields(
  data: z.infer<typeof productBaseSchema>,
  ctx: z.RefinementCtx,
) {
  if (data.type !== "SERVICE") return;
  if (!data.serviceModality) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["serviceModality"],
      message: "Elige si es virtual o presencial",
    });
  }
  if (!data.serviceLocation || !data.serviceLocation.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["serviceLocation"],
      message: "Ingresa la dirección o el link de la videollamada",
    });
  }
}

/// Un producto DIGITAL necesita el link del archivo que recibe el
/// comprador — mismo criterio que requireServiceFields arriba.
function requireDigitalFields(
  data: z.infer<typeof productBaseSchema>,
  ctx: z.RefinementCtx,
) {
  if (data.type !== "DIGITAL") return;
  if (!data.digitalFileUrl || !data.digitalFileUrl.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["digitalFileUrl"],
      message: "Ingresa el link del archivo",
    });
  }
}

/// Sin variantes: precio > 0 y stock puesto (ya no es opcional — ver
/// conversación del 2026-09-14: "Stock no puede ser opcional"). Con
/// variantes: precio/stock del producto no se usan, pero hace falta al
/// menos una variante generada.
function requireStockOrVariants(
  data: z.infer<typeof productBaseSchema>,
  ctx: z.RefinementCtx,
) {
  if (data.hasVariants) {
    if (data.variants.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["variants"],
        message: "Agrega al menos una opción con valores para generar variantes.",
      });
    }
    return;
  }
  if (data.price <= 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["price"],
      message: "El precio debe ser mayor a cero",
    });
  }
  if (data.stock == null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["stock"],
      message: "Ingresa el stock",
    });
  }
}

export const createProductSchema = productBaseSchema
  .superRefine(requireServiceFields)
  .superRefine(requireDigitalFields)
  .superRefine(requireStockOrVariants);

export const updateProductSchema = productBaseSchema
  .extend({ productId: z.string().min(1) })
  .superRefine(requireServiceFields)
  .superRefine(requireDigitalFields)
  .superRefine(requireStockOrVariants);

export const deleteManualProductSchema = z.object({
  productId: z.string().min(1),
});

/// La marca publica, oculta o borra una reseña (Mi tienda → Reseñas).
export const moderateReviewSchema = z.object({
  reviewId: z.string().min(1),
  action: z.enum(["approve", "hide", "delete"]),
});

/// Acción sobre varios productos a la vez (casillas de la tabla).
export const bulkProductActionSchema = z.object({
  productIds: z.array(z.string().min(1)).min(1, "Elige al menos un producto").max(500),
  action: z.enum(["activate", "hide", "addCollection", "removeCollection", "splitVariants"]),
  collectionId: z.string().min(1).optional(),
});

/// Cambio rápido desde la tabla de Productos (sin abrir el formulario):
/// inventario y/o estado. Ver store-products-panel.tsx y conversación del
/// 2026-09-30 ("permíteme ajustar inventario desde ahí, activar/esconder").
export const quickUpdateProductSchema = z.object({
  productId: z.string().min(1),
  stock: z.coerce.number().int().min(0, "No puede ser negativo").optional(),
  status: z.enum(["ACTIVE", "DRAFT", "UNLISTED"]).optional(),
  price: z.coerce.number().positive("El precio debe ser mayor a cero").optional(),
  /// null = quitar el "precio antes" (deja de estar en oferta).
  compareAtPrice: z.coerce.number().positive().nullable().optional(),
});

/// Un lote de productos ya leídos del CSV de Shopify en el navegador (ver
/// shopify-csv.ts) — mismas reglas por campo que createProductSchema, pero
/// sin exigir stock ni precio > 0: la exportación de Shopify no trae
/// cantidades y un producto sin precio entra como borrador. Ver
/// shopify-csv-import-service.ts.
export const importShopifyProductsSchema = z.object({
  products: z
    .array(
      z.object({
        handle: z.string().min(1).max(255),
        name: z.string().min(2, "Ingresa el nombre del producto").max(255),
        description: z.string().max(20000).optional().or(z.literal("")),
        price: z.coerce.number().min(0),
        compareAtPrice: z.coerce.number().positive().optional().nullable(),
        images: z
          .array(z.string().max(1000).regex(/^https?:\/\//, "URL de imagen inválida"))
          .max(50)
          .default([]),
        sku: z.string().max(120).optional().or(z.literal("")),
        barcode: z.string().max(120).optional().or(z.literal("")),
        weight: z.coerce.number().min(0).optional().nullable(),
        weightUnit: z.enum(["KG", "G"]).default("KG"),
        stock: z.coerce.number().int().min(0).optional().nullable(),
        status: z.enum(["ACTIVE", "DRAFT", "UNLISTED"]).default("ACTIVE"),
        collectionName: z.string().min(2).max(80).optional().nullable(),
        hasVariants: z.boolean().default(false),
        optionNames: z.array(z.string().min(1).max(40)).max(3).default([]),
        variants: z.array(variantInputSchema).max(100).default([]),
      }),
    )
    .min(1, "No hay productos para importar")
    .max(25, "Máximo 25 productos por lote"),
});

/// Todos los campos opcionales — la marca puede guardar solo las llaves de
/// prueba primero, y agregar las de producción después sin perder nada.
/// Llaves de cualquier pasarela (ver saveGatewayCredentials): por entorno
/// (TEST/PRODUCTION) o un solo juego (SHARED, ePayco). Un campo ausente se
/// conserva, "" lo borra.
const credentialSetSchema = z.record(z.string().max(60), z.string().max(500)).optional();
export const gatewayCredentialsSchema = z.object({
  provider: z.enum(["WOMPI", "MERCADO_PAGO", "PAYU", "EPAYCO", "BOLD"]),
  paymentMode: z.enum(["TEST", "PRODUCTION"]),
  credentials: z
    .object({ TEST: credentialSetSchema, PRODUCTION: credentialSetSchema, SHARED: credentialSetSchema })
    .default({}),
});

export const wompiCredentialsSchema = z.object({
  paymentMode: z.enum(["TEST", "PRODUCTION"]),
  wompiPublicKeyTest: z.string().optional().or(z.literal("")),
  wompiPrivateKeyTest: z.string().optional().or(z.literal("")),
  wompiEventsKeyTest: z.string().optional().or(z.literal("")),
  wompiIntegrityKeyTest: z.string().optional().or(z.literal("")),
  wompiPublicKeyProd: z.string().optional().or(z.literal("")),
  wompiPrivateKeyProd: z.string().optional().or(z.literal("")),
  wompiEventsKeyProd: z.string().optional().or(z.literal("")),
  wompiIntegrityKeyProd: z.string().optional().or(z.literal("")),
});

/// La tarifa/umbral únicos (BrandProfile.shippingFlatRate/
/// freeShippingThreshold) ya no se editan desde acá — quedaron solo por
/// compatibilidad con pedidos viejos (ver el comentario en el schema).
/// Toda marca con productos físicos configura el envío por zonas (ver
/// shippingZoneSchema) en su lugar.
export const shippingConfigSchema = z.object({
  shippingNotes: z
    .string()
    .max(500, "Máximo 500 caracteres")
    .optional()
    .or(z.literal("")),
});

/// Centro de distribución (ver saveDistributionCenter) — de dónde
/// despacha la marca y cuántos días hábiles tarda en alistar el pedido.
/// Todos opcionales: una marca que no lo llena simplemente no le suma
/// tiempo de alistamiento al que ve el comprador. Ver conversación del
/// 2026-09-14, referencia de Tiendanube.
export const distributionCenterSchema = z.object({
  originAddress: z.string().max(200).optional().or(z.literal("")),
  originCity: z.string().max(100).optional().or(z.literal("")),
  originRegion: z.string().max(100).optional().or(z.literal("")),
  fulfillmentLeadDays: z.coerce
    .number()
    .int("Debe ser un número entero de días")
    .min(0, "No puede ser negativo")
    .max(60, "Máximo 60 días")
    .default(0),
});

/// Mercado + IVA de "Mi tienda" (ver saveTaxConfig) — market queda fijo en
/// "CO" por ahora (Colombia), pero se guarda como string abierto por si
/// algún día se agregan otros países.
export const taxConfigSchema = z.object({
  market: z.string().min(2).max(2).default("CO"),
  taxRatePercent: z.coerce
    .number()
    .min(0, "No puede ser negativo")
    .max(100, "No puede ser mayor a 100")
    .default(10),
});

export const storeConfigSchema = z.object({
  storefrontSlug: slugField,
});

/// Zonas de envío por región (ver shipping-zone-service.ts) — regions se
/// valida de verdad (contra COLOMBIA_REGIONS) en el servicio, acá solo se
/// exige que no venga vacío.
/// Una tarifa dentro de una zona — NONE siempre aplica; MIN_ORDER_AMOUNT/
/// MIN_WEIGHT necesitan su umbral (ver pickShippingRate en
/// shipping-zone-service.ts, que elige la más barata entre las que
/// aplican al pedido).
const shippingRateSchema = z.object({
  name: z.string().min(2, "Ingresa un nombre para la tarifa").max(80),
  price: z.coerce.number().min(0, "No puede ser negativo"),
  /// Tarifa sin precio real (venía como contraentrega) — ver ShippingZoneRate.pendingPrice.
  pendingPrice: z.boolean().optional(),
  condition: z.enum(["NONE", "MIN_ORDER_AMOUNT", "MIN_WEIGHT"]),
  conditionValue: z.coerce
    .number()
    .positive("Ingresa un umbral mayor a cero")
    .optional()
    .nullable(),
  /// Tope opcional del rango (ej. "pesa entre 2 y 5 kg") — ver
  /// assertValidRates en shipping-zone-service.ts.
  conditionMaxValue: z.coerce
    .number()
    .positive("El tope del rango debe ser mayor a cero")
    .optional()
    .nullable(),
  /// Solo presentación cuando condition = MIN_WEIGHT — conditionValue/
  /// conditionMaxValue siempre se guardan en kg (igual que
  /// Product.weightUnit). Ver conversación del 2026-09-14.
  conditionValueUnit: z.enum(["KG", "G"]).optional(),
});

export const shippingZoneSchema = z.object({
  name: z.string().min(2, "Ingresa un nombre para la zona").max(80),
  regions: z.array(z.string().min(1)).min(1, "Elige al menos una región"),
  rates: z.array(shippingRateSchema).min(1, "Agrega al menos una tarifa"),
});

export const deleteShippingZoneSchema = z.object({
  zoneId: z.string().min(1),
});

export const setCustomDomainSchema = z.object({
  domain: z.string().min(3, "Ingresa un dominio").max(255),
});

/// La marca confirma (o ajusta) la fecha/hora real de una reserva de
/// servicio ya pagada, desde Pedidos — ver confirmServiceBooking en
/// store-order-service.ts.
export const confirmServiceBookingSchema = z.object({
  orderId: z.string().min(1),
  itemId: z.string().min(1),
  confirmedAt: z.string().min(1, "Elige fecha y hora"),
  meetingInfo: z.string().max(300).optional().or(z.literal("")),
});

const percent = z
  .number()
  .min(0, "Debe ser 0 o más")
  .max(100, "No puede superar 100");

export const offerSchema = z.object({
  name: z.string().min(2, "Ingresa un nombre para la oferta"),
  description: z.string().optional().or(z.literal("")),
  categoryId: z.string().nullable().optional(),
  defaultCommissionPercent: percent,
  defaultDiscountPercent: percent,
  joinMode: z.enum(["OPEN", "APPROVAL"]),
});

export const updateOfferSchema = offerSchema.extend({
  status: z.enum(["ACTIVE", "PAUSED"]),
});

export const enrollmentOverrideSchema = z.object({
  enrollmentId: z.string().min(1),
  commissionPercentOverride: z.number().min(0).max(100).nullable(),
  discountPercentOverride: z.number().min(0).max(100).nullable(),
});

export const enrollmentDecisionSchema = z.object({
  enrollmentId: z.string().min(1),
  decision: z.enum(["APPROVE", "REJECT"]),
});

const money = z.number().positive("Debe ser mayor a 0");

const challengeConfigSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("GOAL_BONUS"),
    goalAmount: money,
    bonusAmount: money,
  }),
  // FLASH_SALE y MIX traen los dos campos como opcionales — la validación de
  // "al menos uno de los dos" va en los .refine() de abajo, porque
  // discriminatedUnion necesita que cada rama sea un z.object() plano.
  z.object({
    type: z.literal("FLASH_SALE"),
    newCommissionPercent: percent.optional(),
    newDiscountPercent: percent.optional(),
  }),
  z.object({
    type: z.literal("MIX"),
    goalAmount: money,
    bonusAmount: money,
    newCommissionPercent: percent.optional(),
    newDiscountPercent: percent.optional(),
  }),
  z.object({
    type: z.literal("LEADERBOARD"),
    winnersCount: z.number().int().min(1).max(20),
    prizes: z.array(money).min(1).max(20),
  }),
  z.object({
    type: z.literal("WELCOME_BONUS"),
    slotsCount: z.number().int().min(1),
    bonusPerSlot: money,
  }),
  z.object({
    type: z.literal("CONTENT_CHALLENGE"),
    instructions: z.string().min(5, "Describe qué debe hacer el creador"),
    bonusAmount: money,
  }),
]);

export const challengeSchema = z
  .object({
    offerId: z.string().min(1),
    name: z.string().min(2, "Ingresa un nombre para la campaña"),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    config: challengeConfigSchema,
  })
  .refine((data) => data.endDate > data.startDate, {
    message: "La fecha de fin debe ser después del inicio",
    path: ["endDate"],
  })
  .refine(
    (data) =>
      data.config.type !== "LEADERBOARD" ||
      data.config.prizes.length === data.config.winnersCount,
    { message: "Debes poner un premio por cada ganador", path: ["config"] },
  )
  .refine(
    (data) =>
      (data.config.type !== "FLASH_SALE" && data.config.type !== "MIX") ||
      data.config.newCommissionPercent != null ||
      data.config.newDiscountPercent != null,
    { message: "Sube la comisión, el descuento, o ambos", path: ["config"] },
  );

export const reviewSubmissionSchema = z.object({
  rewardId: z.string().min(1),
  decision: z.enum(["APPROVE", "REJECT"]),
});

export const sendMessageSchema = z.object({
  enrollmentId: z.string().min(1),
  body: z.string().min(1, "Escribe algo").max(2000, "Máximo 2000 caracteres"),
});

export const sendProductSchema = z.object({
  enrollmentId: z.string().min(1),
  description: z.string().min(2, "Describe qué le estás enviando"),
  shippingAddress: z.string().min(5, "Ingresa la dirección de envío"),
  carrier: z.string().optional().or(z.literal("")),
  trackingNumber: z.string().optional().or(z.literal("")),
});

export const markShipmentSentSchema = z.object({
  shipmentId: z.string().min(1),
  carrier: z.string().optional().or(z.literal("")),
  trackingNumber: z.string().optional().or(z.literal("")),
});

/// occurredAt viene como string ISO desde un <input type="date"> del
/// formulario — no puede ser futura ni más vieja que 90 días (evita cargar
/// "ventas" que en realidad son un error de digitación de años).
export const recordManualSaleSchema = z.object({
  discountCode: z.string().min(1, "Elige el código de la venta"),
  grossAmount: z.coerce.number().positive("El monto debe ser mayor a cero"),
  occurredAt: z
    .string()
    .refine((v) => !isNaN(Date.parse(v)), "Fecha inválida")
    .refine(
      (v) => new Date(v).getTime() <= Date.now() + 24 * 60 * 60 * 1000,
      "La fecha no puede ser futura",
    )
    .refine(
      (v) => new Date(v).getTime() >= Date.now() - 90 * 24 * 60 * 60 * 1000,
      "La fecha es demasiado vieja — revisa que sea correcta",
    ),
  note: z
    .string()
    .max(200, "Máximo 200 caracteres")
    .optional()
    .or(z.literal("")),
  /// Opcional — si la marca lo sabe (ej. lo tiene en el pedido de
  /// WhatsApp/Instagram), ayuda al detector de fraude "comprador =
  /// creador" (ver checkBuyerIsCreator en attribution-service.ts).
  customerEmail: z
    .string()
    .email("Correo inválido")
    .optional()
    .or(z.literal("")),
});

/// Muestras (ver sample-service.ts) — el toggle rápido en Mi tienda →
/// Muestras se aplica a cualquier producto del catálogo (manual o
/// sincronizado), no solo a los creados a mano.
export const sampleSettingsSchema = z.object({
  productId: z.string().min(1),
  sampleEnabled: z.boolean(),
  sampleStock: z.coerce.number().int().min(0, "No puede ser negativo"),
  /// Instrucciones para quien pida la muestra — el creador las ve ANTES de
  /// pedirla, en su tarjeta de producto.
  sampleContentType: z.string().max(80).optional().or(z.literal("")),
  sampleInstructions: z.string().max(500).optional().or(z.literal("")),
  /// Vacío o null = sin plazo. El .optional() va DENTRO del preprocess:
  /// afuera no alcanzaba a ver el undefined y llegaba NaN ("expected
  /// number, received NaN") — guardar sin plazo fallaba siempre.
  sampleDeadlineDays: z.preprocess(
    (val) => (val === "" || val == null ? undefined : val),
    z.coerce.number().int().min(1, "Mínimo 1 día").max(90, "Máximo 90 días").optional(),
  ),
});

export const respondSampleRequestSchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED"]),
  rejectedReason: z.string().max(300).optional().or(z.literal("")),
});

// ----------------------------------------------------------------------------
// Buscador de creadores — la marca "recluta" en vez de solo esperar (ver
// conversación del 2026-09-06).
// ----------------------------------------------------------------------------

const overridePercent = z.coerce
  .number()
  .min(0, "Debe ser 0 o más")
  .max(100, "No puede superar 100")
  .optional()
  .nullable();

export const inviteCreatorSchema = z.object({
  offerId: z.string().min(1),
  creatorId: z.string().min(1),
  commissionPercentOverride: overridePercent,
  discountPercentOverride: overridePercent,
  message: z.string().max(300).optional().or(z.literal("")),
});

export const offerSampleToCreatorSchema = z.object({
  creatorId: z.string().min(1),
  productId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(5),
  message: z.string().max(300).optional().or(z.literal("")),
});

// ----------------------------------------------------------------------------
// Licenciamiento de contenido — la marca alquila un post ya publicado de un
// creador vinculado para reusarlo como pauta paga (ver
// content-license-service.ts).
// ----------------------------------------------------------------------------

export const rentContentLicenseSchema = z.object({
  contentId: z.string().min(1),
  durationDays: z.coerce.number().int().refine((n) => [30, 60, 90].includes(n), {
    message: "Elige 30, 60 o 90 días",
  }),
});

// ----------------------------------------------------------------------------
// Contenido pagado encargado — la marca le pide a un creador vinculado que
// haga algo nuevo por un fee fijo (ver paid-content-service.ts).
// ----------------------------------------------------------------------------

export const requestPaidContentSchema = z.object({
  creatorId: z.string().min(1),
  briefing: z.string().min(10, "Cuéntale al creador qué necesitas (mínimo 10 caracteres)").max(1000),
  feeAmount: z.coerce.number().positive("Debe ser mayor a 0"),
  deadlineDays: z.coerce.number().int().min(1).max(90).optional().nullable(),
});

export const cancelPaidContentSchema = z.object({
  requestId: z.string().min(1),
});

// ----------------------------------------------------------------------------
// Secciones de la página de inicio de "Mi tienda" (estilo Tiendanube) — ver
// storefront-sections.ts para el shape de `config` por tipo, y
// storefront-section-service.ts. Ver conversación del 2026-09-14.
// ----------------------------------------------------------------------------

export const createStorefrontSectionSchema = z.object({
  type: z.enum(SECTION_TYPES),
  config: z.unknown().optional(),
});

export const updateStorefrontSectionSchema = z.object({
  config: z.unknown().optional(),
  enabled: z.boolean().optional(),
});

export const reorderStorefrontSectionsSchema = z.object({
  order: z.array(z.string().min(1)).min(1),
});

// ----------------------------------------------------------------------------
// Colecciones de producto (gestión completa — antes solo se creaban al
// vuelo desde Crear producto). Ver brand-collection-service.ts.
// ----------------------------------------------------------------------------

export const createBrandCollectionSchema = z.object({
  name: z.string().min(2, "Ingresa el nombre de la colección").max(80),
  description: z.string().max(2000).optional().or(z.literal("")),
  imageUrl: z.string().optional().or(z.literal("")),
  bannerUrl: z.string().max(1000).optional().or(z.literal("")),
  bannerMobileUrl: z.string().max(1000).optional().or(z.literal("")),
  /// En el orden en que deben aparecer (orden manual).
  productIds: z.array(z.string().min(1)).default([]),
  sortOrder: z
    .enum(["MANUAL", "ALPHA_ASC", "ALPHA_DESC", "PRICE_ASC", "PRICE_DESC", "NEWEST"])
    .default("MANUAL"),
  /// Cuenta regresiva de la página de la colección: hasta qué fecha y hora
  /// de Colombia ("2026-12-08T23:59"); "" la quita. Ver countdown.ts.
  countdownEndsAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Revisa la fecha y la hora de la cuenta regresiva.")
    .optional()
    .or(z.literal("")),
  countdownText: z.string().max(80, "El texto de la cuenta regresiva es muy largo (máximo 80 letras).").optional().or(z.literal("")),
});

export const updateBrandCollectionSchema = createBrandCollectionSchema.extend({
  collectionId: z.string().min(1),
});

export const reorderBrandCollectionsSchema = z.object({
  order: z.array(z.string().min(1)).min(1),
});

// ----------------------------------------------------------------------------
// Clientes de "Mi tienda" (CRM) — ver store-customer-service.ts. Las
// estadísticas (pedidos, gastado) se calculan de StoreOrder, esto solo
// guarda lo que la marca edita a mano.
// ----------------------------------------------------------------------------

export const updateStoreCustomerSchema = z.object({
  email: z.string().email("Correo inválido"),
  name: z.string().max(200).optional().or(z.literal("")),
  phone: z.string().max(40).optional().or(z.literal("")),
  emailSubscribed: z.boolean().optional(),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  notes: z.string().max(2000).optional().or(z.literal("")),
  storeCreditCents: z.coerce.number().int().min(0).optional(),
});

// ----------------------------------------------------------------------------
// Estado de preparación/entrega de un pedido de "Mi tienda" — aparte del
// pago. Ver store-order-service.ts.
// ----------------------------------------------------------------------------

export const updateOrderFulfillmentSchema = z.object({
  orderId: z.string().min(1),
  fulfillmentStatus: z.enum(["UNFULFILLED", "PREPARED", "SHIPPED", "DELIVERED"]),
  carrier: z.string().max(80).optional().or(z.literal("")),
  trackingNumber: z.string().max(120).optional().or(z.literal("")),
});

/// Devolución de un pedido pagado (ver refundStoreOrder).
export const refundOrderSchema = z.object({
  orderId: z.string().min(1),
  reason: z.string().max(500, "Máximo 500 caracteres").optional().or(z.literal("")),
  restock: z.boolean().default(true),
});

export const updateOrderNotesSchema = z.object({
  orderId: z.string().min(1),
  internalNotes: z.string().max(2000).optional().or(z.literal("")),
});

// ----------------------------------------------------------------------------
// Páginas propias + menú de navegación de la vitrina — ver
// store-page-service.ts.
// ----------------------------------------------------------------------------

export const storePageSchema = z.object({
  title: z.string().min(2, "Ingresa un título para la página").max(100),
  body: z.string().max(50000).optional().or(z.literal("")),
});

export const storefrontMenuItemSchema = z.object({
  label: z.string().min(1, "Ingresa un nombre").max(60),
  /// "#" = sin link (solo abre el submenú).
  url: z.string().min(1, "Ingresa el link").max(300),
  parentId: z.string().min(1).max(64).nullable().optional(),
});

export const reorderStorePagesSchema = z.object({
  order: z.array(z.string().min(1)).min(1),
});

export const reorderStorefrontMenuItemsSchema = z.object({
  order: z.array(z.string().min(1)).min(1),
});

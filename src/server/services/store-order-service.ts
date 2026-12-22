import { searchWords } from "@/lib/search-terms";
import { cardProductSelect } from "@/lib/card-product-select";
import { stockWhere, type StockOptions } from "@/lib/product-stock";
import { cache } from "react";
import { parseLpv } from "@/lib/palmera-afinidad";
import { WHOLESALE_FREE_SHIPPING_FROM, WHOLESALE_MIN_POSTALES, WHOLESALE_PACK_SIZE, wholesaleQuote } from "@/lib/wholesale-pricing";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { newStoreOrderReference } from "@/lib/payment-reference";
import { emitCustomerEvent, emitOrderEvent } from "@/server/services/webhook-service";
import { issueInvoiceAfterPayment } from "@/server/services/dataico-service";
import { getActivePaymentGateway, gatewayForOrder } from "@/server/payments/credentials";
import {
  buyerFromOrder,
  lookupPayment,
  mapWompiStatus,
  paymentDescription,
  paymentReturnUrl,
  startPayment,
  webhookUrlFor,
  wompiCheckoutUrl,
  wompiCustomerData,
} from "@/server/payments/gateway-service";
import type { PaymentOutcome } from "@/server/payments/types";
import { PAYMENT_PROVIDERS, type PaymentProviderId } from "@/lib/payment-providers";
import {
  findEnrollmentByDiscountCode,
  recordOrderFromWebhook,
} from "@/server/services/attribution-service";
import { sendServiceBookingConfirmedEmail } from "@/lib/email";
import {
  listShippingZones,
  matchShippingZone,
  pickShippingRate,
} from "@/server/services/shipping-zone-service";
import { ensureStoreCustomerExists } from "@/server/services/store-customer-service";
import { createStoreSaleFeeForOrder, reverseStoreSaleFee } from "@/server/services/store-sale-fee-service";
import { checkFirstPurchase, DiscountError, checkDiscountUses, usableStoreDiscount } from "@/server/services/discount-service";
import {
  taxIncluded,
  orderTotal,
  stockMovements,
  availableStock,
  RESERVATION_MINUTES,
} from "@/lib/order-math";
import { applyOrderStock } from "@/server/services/store-stock-service";
import { bundleComponentProductIds, bundleDefinitions, bundleProductIds, expandBundleMovements } from "@/server/services/bundle-service";
import {
  sendOrderPaidEmails,
  sendOrderShippedEmailFor,
  sendOrderRefundedEmailFor,
} from "@/server/services/store-order-email-service";
import { recordRefundFromWebhook } from "@/server/services/attribution-service";

/// Carrito y checkout nativos de "Mi tienda" — la vitrina pública de una
/// marca en marcolini.lat/t/{storefrontSlug}. El carrito vive en el
/// navegador (localStorage); este servicio solo entra en juego al pasar al
/// checkout: valida productos y código, calcula totales, y arma lo que
/// necesita el checkout para cobrar con la pasarela y las llaves propias
/// de la marca (Wompi, Mercado Pago, PayU, ePayco o Bold — ver
/// src/server/payments).

export class StoreOrderError extends Error {}

// Los usaban el checkout y las pruebas desde acá; ahora viven con el
// resto de las pasarelas en gateway-service.ts.
export { wompiCheckoutUrl, wompiCustomerData };

/// cache: en una misma visita la piden los metadatos, el layout y la
/// página, y Prisma Postgres cobra cada consulta (el 2026-10-23 se acabó el
/// plan gratis). Fuera de una página (cron, API, pruebas) no guarda nada.
export const getStorefrontBrand = cache(async (slug: string) =>
  prisma.brandProfile.findUnique({
    where: { storefrontSlug: slug },
  }),
);

/// Solo ACTIVE aparece en el catálogo — UNLISTED existe (se puede ver y
/// comprar con el link directo, ver getStorefrontProduct) pero no sale
/// acá, y DRAFT no se puede ver de ninguna forma. Ver ProductStatus en el
/// schema y conversación del 2026-09-14.
/// Los packs mayoristas (los de la colección «mayoristas») no salen en la
/// parte para el público: ni en el catálogo, ni en el buscador, ni en
/// «productos similares» ni en las sugerencias del carrito. Solo en su
/// sección Mayoristas. Pedido el 2026-12-18 (La Palmera Viajera).
export const WHOLESALE_COLLECTION_SLUG = "mayoristas";
const NOT_WHOLESALE = { NOT: { brandCollections: { some: { collection: { slug: WHOLESALE_COLLECTION_SLUG } } } } } as const;

export async function listStorefrontProducts(brandId: string, options?: StockOptions) {
  return prisma.product.findMany({
    where: { brandId, manual: true, status: "ACTIVE", ...NOT_WHOLESALE, ...stockWhere(options) },
    orderBy: { createdAt: "desc" },
    select: cardProductSelect,
  });
}

/// Buscador de la vitrina (header, "Buscador grande" en Diseño →
/// Encabezado) — coincide por nombre o SKU, sin distinguir mayúsculas.
/// Ver conversación del 2026-09-15.
export async function searchStorefrontProducts(brandId: string, query: string, options?: StockOptions) {
  const q = query.trim();
  if (!q) return [];
  const words = searchWords(q);
  // Coincide por nombre, SKU, destino o colección, sin importar tildes ni plural: «virgenes» encuentra «Vírgenes».
  // Primero con todas las palabras; si no hay nada, con cualquiera de ellas.
  const idsFor = async (mode: "all" | "any") => {
    if (words.length === 0) return [] as string[];
    const folded = (col: Prisma.Sql) => Prisma.sql`translate(lower(${col}), 'áéíóúüñ', 'aeiouun')`;
    const parts = words.map((w) => {
      const like = `%${w.replace(/[\\%_]/g, "\\$&")}%`;
      return Prisma.sql`(${folded(Prisma.sql`p."name"`)} LIKE ${like}
        OR ${folded(Prisma.sql`coalesce(p."sku", '')`)} LIKE ${like}
        OR EXISTS (SELECT 1 FROM "ProductDestination" d WHERE d."productId" = p."id" AND ${folded(Prisma.sql`d."name"`)} LIKE ${like})
        OR EXISTS (SELECT 1 FROM "ProductBrandCollection" pc JOIN "BrandCollection" c ON c."id" = pc."collectionId" WHERE pc."productId" = p."id" AND ${folded(Prisma.sql`c."name"`)} LIKE ${like}))`;
    });
    const rows = await prisma.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT p."id" FROM "Product" p WHERE p."brandId" = ${brandId} AND p."manual" = true AND p."status" = 'ACTIVE'
        AND (${Prisma.join(parts, mode === "all" ? " AND " : " OR ")}) LIMIT 400`,
    );
    return rows.map((r) => r.id);
  };
  let ids = await idsFor("all");
  if (ids.length === 0 && words.length > 1) ids = await idsFor("any");
  if (ids.length === 0) return [];
  return prisma.product.findMany({
    where: {
      id: { in: ids },
      brandId,
      manual: true,
      status: "ACTIVE",
      ...NOT_WHOLESALE,
      AND: [stockWhere(options)],
    },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: cardProductSelect,
  });
}

/// Para links viejos de la tienda Shopify que la marca migró (Instagram,
/// WhatsApp, Google): el handle de Shopify queda guardado en externalId
/// ("shopify-csv-{handle}", ver shopify-csv-import-service.ts), así que si
/// un slug no existe se busca por ahí y la página redirige al slug actual.
/// Ver conversación del 2026-09-30.
export async function findStorefrontProductByShopifyHandle(brandId: string, handle: string) {
  return prisma.product.findFirst({
    where: { brandId, manual: true, externalId: `shopify-csv-${handle}`, status: { not: "DRAFT" } },
    select: { slug: true },
  });
}

/// cache: lo piden los metadatos y la página (ver getStorefrontBrand).
export const getStorefrontProduct = cache(async (brandId: string, slug: string) =>
  prisma.product.findFirst({
    where: { brandId, manual: true, slug, status: { not: "DRAFT" } },
    include: {
      images: { orderBy: { position: "asc" } },
      variants: { orderBy: { position: "asc" } },
    },
  }),
);

/// Productos relacionados para el detalle de producto — mismo criterio
/// simple: comparten al menos una colección con este, excluyéndolo a él.
/// No hay curación manual todavía (ver theme.productDetail.relatedTitles
/// para los títulos configurables) — se arma solo.
export async function getRelatedProducts(brandId: string, productId: string, limit = 4, options?: StockOptions) {
  const collectionIds = (
    await prisma.productBrandCollection.findMany({
      where: { productId },
      select: { collectionId: true },
    })
  ).map((c) => c.collectionId);
  if (collectionIds.length === 0) return [];

  const related = await prisma.product.findMany({
    where: {
      brandId,
      manual: true,
      status: "ACTIVE",
      id: { not: productId },
      brandCollections: { some: { collectionId: { in: collectionIds } } },
      ...NOT_WHOLESALE,
      ...stockWhere(options),
    },
    select: cardProductSelect,
    take: limit,
  });
  return related;
}

/// Sugerencias del carrito (ver theme.cart.suggestComplementary y
/// CartList), hasta `limit` productos activos sin repetir los del carrito:
///
/// - "Otros clientes también compraron" (`alsoBought`): los que salieron
///   en pedidos pagados de verdad junto con alguno del carrito, los más
///   repetidos primero. Solo esos, sin rellenar: el título tiene que ser
///   cierto (pedido del 2026-10-19, antes decía "Completa tu compra").
/// - Si todavía no hay ventas así, "También te puede gustar": los de las
///   mismas colecciones y, si faltan, los más recientes de la tienda (ver
///   conversación del 2026-09-30).
export async function getComplementaryProducts(brandId: string, cartProductIds: string[], limit = 4, options?: StockOptions) {
  const select = {
    id: true,
    name: true,
    slug: true,
    imageUrl: true,
    price: true,
    compareAtPrice: true,
    stock: true,
    type: true,
    hasVariants: true,
  } as const;
  const base = { brandId, manual: true as const, status: "ACTIVE" as const, id: { notIn: cartProductIds }, ...NOT_WHOLESALE, ...stockWhere(options) };

  // Los últimos 200 pedidos pagados (no de prueba) con algo del carrito.
  const orders = await prisma.storeOrder.findMany({
    where: { brandId, kind: "PURCHASE", status: "PAID", paymentMode: "PRODUCTION", items: { some: { productId: { in: cartProductIds } } } },
    select: { items: { select: { productId: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const inCart = new Set(cartProductIds);
  const timesBought = new Map<string, number>();
  for (const order of orders) {
    for (const id of new Set(order.items.map((i) => i.productId))) {
      if (id && !inCart.has(id)) timesBought.set(id, (timesBought.get(id) ?? 0) + 1);
    }
  }
  if (timesBought.size > 0) {
    // Más pedidos primero; empate, el que se vendió más reciente (el Map
    // guarda el orden en que aparecieron, y los pedidos vienen del último).
    const ranked = [...timesBought.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
    const found = await prisma.product.findMany({ where: { ...base, id: { in: ranked.slice(0, 50) } }, select });
    const byId = new Map(found.map((p) => [p.id, p]));
    const alsoBought = ranked.flatMap((id) => byId.get(id) ?? []).slice(0, limit);
    if (alsoBought.length > 0) return { products: alsoBought, alsoBought: true };
  }

  const collectionIds = (
    await prisma.productBrandCollection.findMany({
      where: { productId: { in: cartProductIds } },
      select: { collectionId: true },
    })
  ).map((c) => c.collectionId);

  const fromCollections =
    collectionIds.length > 0
      ? await prisma.product.findMany({
          where: { ...base, brandCollections: { some: { collectionId: { in: collectionIds } } } },
          select,
          orderBy: { createdAt: "desc" },
          take: limit,
        })
      : [];
  if (fromCollections.length >= limit) return { products: fromCollections, alsoBought: false };

  const seen = new Set(fromCollections.map((p) => p.id));
  const latest = await prisma.product.findMany({
    where: { ...base, id: { notIn: [...cartProductIds, ...seen] } },
    select,
    orderBy: { createdAt: "desc" },
    take: limit - fromCollections.length,
  });
  return { products: [...fromCollections, ...latest], alsoBought: false };
}

/// Cotiza el envío para un departamento + peso/monto dados, sin crear
/// nada — el checkout la usa para mostrar el costo real antes de pagar
/// (ya no hay tarifa única de respaldo, ver createStoreOrder). Null si la
/// tienda no tiene zonas, ninguna cubre el departamento, o ninguna tarifa
/// de la zona aplica al pedido — el checkout muestra el mensaje
/// correspondiente en cada caso.
/// La tarifa de envío de un pedido. En un pedido mayorista no vale el envío gratis por monto de la tienda
/// ($120.000): el mayorista tiene el suyo, desde WHOLESALE_FREE_SHIPPING_FROM.
function pickRateForChannel<T extends { price: number | string | { toString(): string }; condition: string; conditionValue: number | string | { toString(): string } | null; conditionMaxValue?: number | string | { toString(): string } | null }>(
  priced: T[],
  cart: { orderAmountCents: number; weightKg: number },
  wholesale: boolean,
): { rate: T | null; free: boolean } {
  if (!wholesale) return { rate: pickShippingRate(priced, cart), free: false };
  const paid = priced.filter((r) => !(Number(r.price) === 0 && r.condition === "MIN_ORDER_AMOUNT"));
  return { rate: pickShippingRate(paid.length > 0 ? paid : priced, cart), free: cart.orderAmountCents >= WHOLESALE_FREE_SHIPPING_FROM * 100 };
}

export async function quoteShipping(
  brandId: string,
  params: { region: string; orderAmountCents: number; weightKg: number; wholesale?: boolean },
) {
  const zones = await listShippingZones(brandId);
  if (zones.length === 0) return { ok: false as const, reason: "NO_ZONES" as const };
  const zone = matchShippingZone(zones, params.region);
  if (!zone) return { ok: false as const, reason: "NO_ZONE_MATCH" as const };
  // Una tarifa sin precio (venía como contraentrega, que Marcolini no
  // permite) no se cotiza: si es la única que aplica, la zona queda
  // bloqueada hasta que la marca le ponga precio.
  const priced = zone.rates.filter((r) => !r.pendingPrice);
  const { rate, free } = pickRateForChannel(priced, { orderAmountCents: params.orderAmountCents, weightKg: params.weightKg }, Boolean(params.wholesale));
  if (!rate) {
    return { ok: false as const, reason: priced.length < zone.rates.length ? ("RATE_PENDING_PRICE" as const) : ("NO_RATE_MATCH" as const) };
  }
  return { ok: true as const, shippingCents: free ? 0 : Math.round(Number(rate.price) * 100), rateName: rate.name };
}

/// El código que escribió la compradora: el de una creadora (un % y su
/// comisión) o un descuento de la marca (%, monto fijo o envío gratis; ver
/// discount-service.ts). Si no sirve, lanza el motivo.
async function resolveDiscountCode(brandId: string, rawCode: string) {
  const enrollment = await findEnrollmentByDiscountCode(brandId, rawCode);
  if (enrollment) {
    const percent = Number(enrollment.discountPercentOverride ?? enrollment.offer.defaultDiscountPercent);
    return { kind: "PERCENT" as const, percent, amountCents: null, storeDiscount: null };
  }
  let discount;
  try {
    discount = await usableStoreDiscount(brandId, rawCode);
  } catch (err) {
    if (err instanceof DiscountError) throw new StoreOrderError(err.message);
    throw err;
  }
  if (!discount) throw new StoreOrderError("Ese código no aplica para esta tienda.");
  return {
    kind: discount.kind,
    percent: discount.percent != null ? Number(discount.percent) : null,
    amountCents: discount.amountCents,
    storeDiscount: discount,
  };
}

/// Valida un código sin crear nada — se usa para mostrar el descuento en
/// vivo en el checkout antes de confirmar el pedido. `discountPercent`
/// (con un %), `discountAmount` (monto fijo, en pesos) o `freeShipping`.
export async function previewDiscountCode(brandId: string, rawCode: string, buyerEmail?: string | null) {
  const resolved = await resolveDiscountCode(brandId, rawCode);
  // Código de primera compra: con el correo a la vista se avisa de una vez; sin
  // él se valida al crear el pedido.
  if (resolved.storeDiscount?.firstPurchaseOnly && buyerEmail?.trim()) {
    try {
      await checkFirstPurchase(prisma, brandId, resolved.storeDiscount, buyerEmail);
    } catch (err) {
      if (err instanceof DiscountError) throw new StoreOrderError(err.message);
      throw err;
    }
  }
  return {
    kind: resolved.kind,
    ...(resolved.kind === "PERCENT" ? { discountPercent: resolved.percent ?? 0 } : {}),
    ...(resolved.kind === "AMOUNT" ? { discountAmount: (resolved.amountCents ?? 0) / 100 } : {}),
    ...(resolved.kind === "FREE_SHIPPING" ? { freeShipping: true } : {}),
  };
}

type CartItemInput = {
  productId: string;
  /// Solo si el producto tiene variantes — ver Product.hasVariants.
  variantId?: string;
  quantity: number;
};

type CreateOrderInput = {
  items: CartItemInput[];
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  /// Solo hace falta si el carrito trae algún producto PHYSICAL — ver el
  /// chequeo de "no mezclar tipos" más abajo.
  shippingAddress?: string;
  shippingCity?: string;
  /// Departamento elegido en el checkout — determina qué zona de envío
  /// aplica (ver matchShippingZone). Requerido junto con shippingAddress/
  /// shippingCity para un carrito con productos físicos.
  shippingRegion?: string;
  shippingNotes?: string | null;
  /// Solo hace falta si el carrito es 100% de servicios.
  servicePreferredAt?: string | null;
  discountCode?: string | null;
  /// Casilla de autorización de datos personales del checkout.
  dataConsent?: boolean;
  /// Factura electrónica a nombre del comprador (ver dataico-service.ts).
  billingIdType?: string;
  billingIdNumber?: string;
  billingName?: string;
  billingAddress?: string;
  billingCity?: string;
  billingRegion?: string;
  buyerFirstName?: string;
  buyerLastName?: string;
  shippingPostalCode?: string;
  acceptsMarketing?: boolean;
  /// Carrito mayorista: surtidos y postales sueltas por paquetes de 6, con el precio por postal
  /// según el total del pedido (ver wholesale-pricing.ts). Los surtidos solo se piden por aquí.
  channel?: "RETAIL" | "WHOLESALE";
};

export async function createStoreOrder(slug: string, input: CreateOrderInput) {
  if (input.items.length === 0) {
    throw new StoreOrderError("El carrito está vacío.");
  }
  if (input.dataConsent !== true) {
    throw new StoreOrderError("Para continuar, autoriza el tratamiento de tus datos personales.");
  }

  const brand = await prisma.brandProfile.findUnique({
    where: { storefrontSlug: slug },
  });
  if (!brand) throw new StoreOrderError("Tienda no encontrada.");

  const gateway = getActivePaymentGateway(brand);
  if (!gateway) {
    throw new StoreOrderError(
      "Esta tienda todavía no activó los pagos — vuelve más tarde.",
    );
  }

  // El documento del comprador es obligatorio en toda tienda (pedido del
  // 2026-10-04): lo piden la factura electrónica y las transportadoras. El
  // checkout ya lo exige; esto cubre a quien llame la API directo.
  if (!(input.billingIdType && input.billingIdNumber?.trim())) {
    throw new StoreOrderError("Escribe tu número de documento.");
  }
  // Cédula, NIT, CE y PPT son números (la transportadora no acepta otra
  // cosa; un pedido del 2026-11-27 llegó con el documento sin números). El
  // pasaporte puede tener letras.
  if (input.billingIdType !== "PASAPORTE" && input.billingIdNumber.replace(/[\s.\-]/g, "").replace(/\D/g, "").length < 5) {
    throw new StoreOrderError("Escribe tu número de documento solo con números.");
  }
  if (input.billingIdType !== "PASAPORTE" && /[a-z]/i.test(input.billingIdNumber)) {
    throw new StoreOrderError("Escribe tu número de documento solo con números.");
  }

  const productIds = input.items.map((i) => i.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, brandId: brand.id, manual: true },
    include: { variants: true },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));

  let subtotalCents = 0;
  let totalWeightKg = 0;
  const itemsData: {
    productId: string;
    variantId: string | null;
    variantLabel: string | null;
    name: string;
    unitPriceCents: number;
    quantity: number;
    imageUrl: string | null;
  }[] = [];

  // El inventario de un pack sale de sus postales: lo revisa más abajo el
  // conteo completo (con el mensaje de qué postal falta), no el guardado.
  const packIdsInCart = await bundleProductIds(prisma, input.items.map((i) => i.productId));

  // Pedido mayorista (La Palmera Viajera): solo surtidos y postales por paquetes de 6, y el precio
  // por postal lo pone el total de postales del pedido, no el del producto. Los surtidos solo se
  // piden por este camino.
  const wholesale = input.channel === "WHOLESALE";
  const refOf = (productId: string) => parseLpv(productMap.get(productId)?.externalId);
  if (!wholesale && input.items.some((i) => refOf(i.productId)?.kind === "surtido")) {
    throw new StoreOrderError("Los surtidos se piden desde el carrito mayorista. Vacía tu carrito y vuelve a agregarlos.");
  }
  const lineUnits: number[] = [];
  if (wholesale) {
    const bundleRows = await prisma.productBundleItem.findMany({ where: { bundleProductId: { in: productIds } }, select: { bundleVariantId: true, quantity: true } });
    for (const item of input.items) {
      const ref = refOf(item.productId);
      if (!ref || ref.kind === "serie") throw new StoreOrderError("Uno de los productos no se vende al por mayor.");
      if (ref.kind === "postal") {
        if (item.quantity % WHOLESALE_PACK_SIZE !== 0) throw new StoreOrderError(`Las postales sueltas se piden en paquetes de ${WHOLESALE_PACK_SIZE} del mismo diseño.`);
        lineUnits.push(1);
      } else {
        const units = bundleRows.filter((r) => r.bundleVariantId === item.variantId).reduce((sum, r) => sum + r.quantity, 0);
        if (!item.variantId || units <= 0) throw new StoreOrderError("Elige el tamaño del surtido.");
        lineUnits.push(units);
      }
    }
    const quote = wholesaleQuote(input.items.map((item, i) => ({ units: lineUnits[i], quantity: item.quantity })));
    if (!quote.meetsMinimum) {
      throw new StoreOrderError(`El pedido mayorista es de mínimo ${WHOLESALE_MIN_POSTALES} postales: te faltan ${quote.missingToMinimum}.`);
    }
  }

  for (const item of input.items) {
    const product = productMap.get(item.productId);
    if (!product || !product.available) {
      throw new StoreOrderError("Uno de los productos ya no está disponible.");
    }
    if (item.quantity < 1) {
      throw new StoreOrderError("Cantidad inválida.");
    }

    let unitPrice = Number(product.price);
    let itemWeight = product.weight != null ? Number(product.weight) : 0;
    let itemImageUrl = product.imageUrl;
    let variantId: string | null = null;
    let variantLabel: string | null = null;

    if (product.hasVariants) {
      const variant = product.variants.find((v) => v.id === item.variantId);
      if (!variant) {
        throw new StoreOrderError(
          `Elige una combinación válida de "${product.name}".`,
        );
      }
      if (variant.stock != null && variant.stock < item.quantity && !packIdsInCart.has(product.id)) {
        throw new StoreOrderError(
          `No hay suficiente stock de "${product.name}" en esa combinación.`,
        );
      }
      unitPrice = variant.price != null ? Number(variant.price) : unitPrice;
      itemWeight = variant.weight != null ? Number(variant.weight) : itemWeight;
      itemImageUrl = variant.imageUrl ?? itemImageUrl;
      variantId = variant.id;
      variantLabel = product.optionNames
        .map((name, idx) => {
          const value = [
            variant.option1Value,
            variant.option2Value,
            variant.option3Value,
          ][idx];
          return value ? `${name}: ${value}` : null;
        })
        .filter(Boolean)
        .join(" · ");
    } else if (product.stock != null && product.stock < item.quantity) {
      throw new StoreOrderError(
        product.type === "SERVICE"
          ? `No quedan cupos de "${product.name}".`
          : `No hay suficiente stock de "${product.name}".`,
      );
    }

    const unitPriceCents = Math.round(unitPrice * 100);
    subtotalCents += unitPriceCents * item.quantity;
    totalWeightKg += itemWeight * item.quantity;
    itemsData.push({
      productId: product.id,
      variantId,
      variantLabel,
      name: product.name,
      unitPriceCents,
      quantity: item.quantity,
      imageUrl: itemImageUrl,
    });
  }

  if (wholesale) {
    const quote = wholesaleQuote(itemsData.map((item, i) => ({ units: lineUnits[i], quantity: item.quantity })));
    subtotalCents = 0;
    itemsData.forEach((item, i) => {
      item.unitPriceCents = quote.linePrices[i] * 100;
      subtotalCents += item.unitPriceCents * item.quantity;
    });
  }

  // Un carrito nunca mezcla tipos de producto (físico / servicio / digital)
  // — cada uno necesita datos distintos al pagar (envío vs. fecha/hora vs.
  // nada) y sería confuso resolverlos en un mismo formulario. Si el
  // comprador quiere varios tipos, hace pedidos separados.
  const cartTypes = new Set(input.items.map((i) => productMap.get(i.productId)!.type));
  if (cartTypes.size > 1) {
    throw new StoreOrderError(
      "No puedes mezclar distintos tipos de producto en el mismo pedido — hazlos por separado.",
    );
  }
  const isServiceOrder = cartTypes.has("SERVICE");
  const isDigitalOrder = cartTypes.has("DIGITAL");

  let servicePreferredAt: Date | null = null;
  if (isServiceOrder) {
    if (!input.servicePreferredAt) {
      throw new StoreOrderError("Elige la fecha y hora que prefieres.");
    }
    servicePreferredAt = new Date(input.servicePreferredAt);
    if (Number.isNaN(servicePreferredAt.getTime()) || servicePreferredAt.getTime() < Date.now()) {
      throw new StoreOrderError("Elige una fecha y hora válida, más adelante en el tiempo.");
    }
  } else if (!isDigitalOrder) {
    // Un producto digital no se envía ni se reserva — no pide nada de esto.
    if (
      !input.shippingAddress?.trim() ||
      !input.shippingCity?.trim() ||
      !input.shippingRegion?.trim()
    ) {
      throw new StoreOrderError(
        "Ingresa tu dirección, ciudad y departamento de envío.",
      );
    }
  }

  let discountCode: string | null = null;
  let discountCents = 0;
  /// Un descuento de la marca (no de una creadora): sus usos se vuelven a
  /// contar abajo, con la fila bloqueada.
  let storeDiscount: Awaited<ReturnType<typeof resolveDiscountCode>>["storeDiscount"] = null;
  let freeShipping = false;
  if (wholesale && input.discountCode && input.discountCode.trim()) {
    throw new StoreOrderError("Los códigos de descuento no aplican a pedidos mayoristas.");
  }
  if (input.discountCode && input.discountCode.trim()) {
    const resolved = await resolveDiscountCode(brand.id, input.discountCode);
    discountCode = input.discountCode.trim().toUpperCase();
    storeDiscount = resolved.storeDiscount;
    if (storeDiscount) {
      try {
        await checkFirstPurchase(prisma, brand.id, storeDiscount, input.buyerEmail);
      } catch (err) {
        if (err instanceof DiscountError) throw new StoreOrderError(err.message);
        throw err;
      }
    }
    if (resolved.kind === "PERCENT") discountCents = Math.round((subtotalCents * (resolved.percent ?? 0)) / 100);
    else if (resolved.kind === "AMOUNT") discountCents = Math.min(resolved.amountCents ?? 0, subtotalCents);
    else freeShipping = true;
    if (freeShipping && (isServiceOrder || isDigitalOrder)) {
      throw new StoreOrderError("Este código es de envío gratis y tu pedido no lleva envío.");
    }
  }

  const afterDiscount = subtotalCents - discountCents;

  // Zona de envío que cubra el departamento elegido (o la zona catch-all
  // "Resto de Colombia") — cada zona puede traer varias tarifas con
  // condición (peso, monto del pedido) y pickShippingRate elige la más
  // barata entre las que aplican. Ya no hay tarifa/umbral únicos de
  // respaldo (BrandProfile.shippingFlatRate/freeShippingThreshold quedaron
  // solo por compatibilidad con pedidos viejos) — toda marca con productos
  // físicos necesita al menos una ShippingZone configurada. Ver
  // conversación del 2026-09-14: "tienen que crear zonas de envío
  // obligatorio".
  let shippingCents = 0;
  let shippingMethod: string | null = null;
  if (!isServiceOrder && !isDigitalOrder) {
    const zones = await listShippingZones(brand.id);
    if (zones.length === 0) {
      throw new StoreOrderError(
        "Esta tienda todavía no configuró sus zonas de envío — vuelve más tarde.",
      );
    }
    const zone = matchShippingZone(zones, input.shippingRegion!);
    if (!zone) {
      throw new StoreOrderError(
        "Todavía no hacemos envíos a tu departamento — contacta a la tienda.",
      );
    }
    // Sin las tarifas que todavía no tienen precio (ver quoteShipping).
    const priced = zone.rates.filter((r) => !r.pendingPrice);
    const { rate, free: wholesaleFree } = pickRateForChannel(priced, { orderAmountCents: afterDiscount, weightKg: totalWeightKg }, wholesale);
    if (!rate) {
      throw new StoreOrderError(
        priced.length < zone.rates.length
          ? "Esta tienda todavía no definió el costo de envío a tu departamento — contacta a la tienda."
          : "No hay una tarifa de envío que aplique a tu pedido — contacta a la tienda.",
      );
    }
    // Con un código de envío gratis la zona igual tiene que cubrir el
    // departamento (la marca envía allá), pero no se cobra.
    shippingCents = freeShipping || wholesaleFree ? 0 : Math.round(Number(rate.price) * 100);
    shippingMethod = rate.name;
  }

  // Los precios ya traen el IVA (precio al público). taxCents es la parte
  // del subtotal con descuento que corresponde al impuesto — informativa,
  // para el comprobante y la contabilidad de la marca — y NO se suma al
  // total. Antes se calculaba encima del precio y se cobraba de más ("el
  // precio que se ingresa viene IVA incluido"). Se guarda en centavos, no
  // el %, para que un pedido viejo no cambie si la marca ajusta la tasa
  // después (ver StoreOrder.taxCents). Ver conversación del 2026-09-30.
  const taxCents = taxIncluded(afterDiscount, Number(brand.taxRatePercent));

  const totalCents = orderTotal({ subtotal: subtotalCents, discount: discountCents, shipping: shippingCents });
  if (totalCents <= 0) {
    throw new StoreOrderError("El total del pedido debe ser mayor a cero.");
  }

  const reference = newStoreOrderReference();

  const order = await prisma.$transaction(async (tx) => {
    // Apartar el inventario: un pedido sin pagar aparta sus unidades por
    // RESERVATION_MINUTES. Se bloquean las filas de los productos (en orden
    // de id, para que dos pedidos simultáneos no se traben entre sí) y se
    // vuelve a contar lo disponible = inventario menos lo apartado por
    // otros pedidos vigentes. Así dos personas no pueden pagar la misma
    // última unidad. El inventario guardado no se toca hasta que se paga
    // (ver applyWompiTransactionStatus), de modo que si la marca lo edita a
    // mano mientras alguien paga, nada se cuenta dos veces. Ver
    // conversación del 2026-10-01.
    // Un pack se arma con otras postales: también se bloquean y se cuentan
    // esas (ver bundle-service.ts), y lo apartado por otros pedidos sin
    // pagar incluye los packs que las llevan.
    const cartIds = Array.from(new Set(itemsData.map((i) => i.productId)));
    const componentIds = await bundleComponentProductIds(tx, cartIds);
    const lockedIds = Array.from(new Set([...cartIds, ...componentIds])).sort();
    await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" IN (${Prisma.join(lockedIds)}) ORDER BY "id" FOR UPDATE`;
    const fresh = await tx.product.findMany({
      where: { id: { in: lockedIds } },
      select: { id: true, name: true, stock: true, type: true, variants: { select: { id: true, stock: true } } },
    });
    const packIds = (await tx.productBundleItem.findMany({ where: { componentProductId: { in: lockedIds } }, select: { bundleProductId: true } })).map((r) => r.bundleProductId);
    const reservedRows = await tx.storeOrderItem.groupBy({
      by: ["productId", "variantId"],
      where: {
        productId: { in: Array.from(new Set([...lockedIds, ...packIds])) },
        order: {
          status: "PENDING",
          createdAt: { gt: new Date(Date.now() - RESERVATION_MINUTES * 60_000) },
        },
      },
      _sum: { quantity: true },
    });
    const reservedMoves = await expandBundleMovements(
      tx,
      reservedRows.filter((r) => r.productId).map((r) => ({ productId: r.productId as string, variantId: r.variantId, quantity: r._sum.quantity ?? 0 })),
    );
    const needed = await expandBundleMovements(tx, stockMovements(itemsData));
    const bundleDefs = await bundleDefinitions(tx, cartIds);
    for (const move of needed) {
      const product = fresh.find((p) => p.id === move.productId);
      if (!product) throw new StoreOrderError("Uno de los productos ya no está disponible.");
      const variant = move.variantId ? product.variants.find((v) => v.id === move.variantId) : null;
      // Variante que ya no existe: 0; sin control (null): sin límite.
      const stock = move.variantId ? (variant ? variant.stock : 0) : product.stock;
      const reserved = reservedMoves.find((r) => r.productId === move.productId && (r.variantId ?? null) === move.variantId)?.quantity ?? 0;
      const available = availableStock(stock, reserved);
      if (available != null && move.quantity > available) {
        // Si lo que falta es una postal que solo entra por una serie o un surtido del carrito, se explica con él.
        const viaPack = !cartIds.includes(move.productId) ? bundleDefs.find((d) => d.componentProductId === move.productId) : null;
        const packName = viaPack ? itemsData.find((i) => i.productId === viaPack.bundleProductId)?.name : null;
        if (packName) {
          throw new StoreOrderError(
            `No alcanzan las unidades para armar "${packName}": de "${product.name}" ${available === 0 ? "no queda ninguna" : `quedan ${available}`} y "${packName}" lleva ${viaPack!.quantity} por cada uno. Escoge otro estilo o una opción más pequeña.`,
          );
        }
        throw new StoreOrderError(
          available === 0 && (stock ?? 0) > 0
            ? `"${product.name}" se acaba de agotar: alguien más lo está pagando. Si no completa el pago, vuelve a estar disponible en unos minutos.`
            : available === 0
              ? `"${product.name}" se agotó.`
              : `Solo ${available === 1 ? "queda 1 unidad" : `quedan ${available} unidades`} de "${product.name}". Ajusta la cantidad en tu carrito.`,
        );
      }
    }

    // Los usos del descuento de la marca, con su fila bloqueada: dos
    // compradoras no se llevan el último uso a la vez.
    if (storeDiscount) {
      await tx.$queryRaw`SELECT "id" FROM "StoreDiscount" WHERE "id" = ${storeDiscount.id} FOR UPDATE`;
      try {
        await checkDiscountUses(tx, storeDiscount);
      } catch (err) {
        if (err instanceof DiscountError) throw new StoreOrderError(err.message);
        throw err;
      }
    }

    const created = await tx.storeOrder.create({
      data: {
        brandId: brand.id,
        reference,
        buyerName: input.buyerName.trim(),
        buyerEmail: input.buyerEmail.trim().toLowerCase(),
        buyerPhone: input.buyerPhone.trim(),
        shippingAddress:
          isServiceOrder || isDigitalOrder ? null : input.shippingAddress!.trim(),
        shippingCity:
          isServiceOrder || isDigitalOrder ? null : input.shippingCity!.trim(),
        shippingRegion:
          isServiceOrder || isDigitalOrder ? null : input.shippingRegion!.trim(),
        servicePreferredAt,
        shippingNotes: input.shippingNotes?.trim() || null,
        discountCode,
        storeDiscountId: storeDiscount?.id ?? null,
        subtotalCents,
        discountCents,
        shippingCents,
        taxCents,
        totalCents,
        paymentMode: gateway.mode,
        paymentProvider: gateway.provider,
        dataConsentAt: new Date(),
        ...(input.billingIdType && input.billingIdNumber?.trim()
          ? {
              billingIdType: input.billingIdType,
              billingIdNumber: input.billingIdNumber.trim(),
              billingName: input.billingIdType === "NIT" ? input.billingName?.trim() || null : null,
            }
          : {}),
        ...(input.billingAddress?.trim()
          ? {
              billingAddress: input.billingAddress.trim(),
              billingCity: input.billingCity?.trim() || null,
              billingRegion: input.billingRegion?.trim() || null,
            }
          : {}),
        buyerFirstName: input.buyerFirstName?.trim() || null,
        buyerLastName: input.buyerLastName?.trim() || null,
        shippingPostalCode: isServiceOrder || isDigitalOrder ? null : input.shippingPostalCode?.trim() || null,
        shippingMethod,
        acceptsMarketing: input.acceptsMarketing ?? false,
        wholesale,
        items: { create: itemsData },
      },
    });
    return created;
  });

  // Con el pedido creado se arma el cobro en la pasarela de la marca.
  // Mercado Pago y Bold lo crean en su API acá mismo; si eso falla, el
  // pedido queda Fallido (libera lo apartado) y el comprador puede volver
  // a intentar.
  let started: Awaited<ReturnType<typeof startPayment>>;
  try {
    started = await startPayment(gateway, {
      orderId: order.id,
      reference,
      amountCents: totalCents,
      currency: order.currency,
      description: paymentDescription(reference, brand.companyName),
      brandName: brand.companyName,
      buyer: buyerFromOrder(order),
      returnUrl: paymentReturnUrl(brand, order.id),
      webhookUrl: webhookUrlFor(gateway.provider, brand.id),
    });
  } catch (err) {
    await prisma.storeOrder.update({ where: { id: order.id }, data: { status: "FAILED", gatewayStatus: "START_ERROR" } });
    console.error(`[mi-tienda] No se pudo iniciar el pago del pedido ${order.id} en ${gateway.provider}:`, err);
    throw new StoreOrderError(
      `No se pudo iniciar el pago con ${PAYMENT_PROVIDERS[gateway.provider].name}. Intenta de nuevo en un momento.`,
    );
  }
  const final = started.gatewayReference
    ? await prisma.storeOrder.update({ where: { id: order.id }, data: { gatewayReference: started.gatewayReference } })
    : order;
  return { order: final, payment: started.launch };
}

export async function getStoreOrder(orderId: string) {
  return prisma.storeOrder.findUnique({
    where: { id: orderId },
    include: {
      // El `product` solo se necesita para el link de descarga de un
      // producto DIGITAL ya pagado (ver la página de confirmación) — el
      // resto del pedido usa la "foto" que ya guarda cada item.
      items: { include: { product: { select: { type: true, digitalFileUrl: true } } } },
      brand: true,
    },
  });
}

/// Compartido entre listBrandOrders y getBrandOrderDetail — trae también
/// el creador y la comisión de cada pedido atribuido (vía Transaction, ya
/// calculado por el Motor de Comisiones). Ver conversación del
/// 2026-09-14 pidiendo mostrar esto en el detalle de cada pedido.
const brandOrderInclude = {
  items: true,
  transaction: {
    include: {
      creator: { select: { displayName: true, storefrontSlug: true } },
      commission: true,
      enrollment: {
        include: {
          offer: { select: { defaultCommissionPercent: true } },
        },
      },
    },
  },
};

/// Para el submódulo "Pedidos" del portal de marca — incluye compras
/// (kind PURCHASE) y muestras aprobadas (kind SAMPLE) en la misma lista,
/// más recientes primero.
export async function listBrandOrders(brandId: string) {
  return prisma.storeOrder.findMany({
    where: { brandId },
    include: brandOrderInclude,
    orderBy: { createdAt: "desc" },
  });
}

/// Un pedido puntual, ya validado como propio de esta marca — para la
/// página de detalle dedicada /marca/tienda/pedidos/[orderId] (antes solo
/// había un acordeón inline en la lista). Null si no existe o es de otra
/// marca (el caller debe responder 404, nunca filtrar por id solo).
export async function getBrandOrderDetail(brandId: string, orderId: string) {
  return prisma.storeOrder.findFirst({
    where: { id: orderId, brandId },
    include: brandOrderInclude,
  });
}

/// La marca confirma (o ajusta) la fecha/hora de una reserva de servicio
/// ya pagada, y si es virtual deja el link de la videollamada — el
/// comprador se entera por correo (no tiene cuenta en Marcolini, así que
/// no hay notificación dentro de la plataforma para él) y también lo ve si
/// vuelve a su página de confirmación del pedido.
export async function confirmServiceBooking(
  brandId: string,
  data: { orderId: string; itemId: string; confirmedAt: string; meetingInfo?: string | null },
) {
  const item = await prisma.storeOrderItem.findFirst({
    where: { id: data.itemId, orderId: data.orderId, order: { brandId } },
    include: { order: { include: { brand: true } } },
  });
  if (!item) throw new StoreOrderError("Reserva no encontrada.");
  if (item.order.status !== "PAID") {
    throw new StoreOrderError("Solo se pueden confirmar reservas ya pagadas.");
  }

  const confirmedAt = new Date(data.confirmedAt);
  if (Number.isNaN(confirmedAt.getTime())) {
    throw new StoreOrderError("Fecha y hora inválidas.");
  }

  const updated = await prisma.storeOrderItem.update({
    where: { id: item.id },
    data: { serviceConfirmedAt: confirmedAt, serviceMeetingInfo: data.meetingInfo?.trim() || null },
  });

  await sendServiceBookingConfirmedEmail(item.order.buyerEmail, {
    companyName: item.order.brand.companyName,
    serviceName: item.name,
    confirmedAt: confirmedAt.toLocaleString("es-CO", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "America/Bogota",
    }),
    meetingInfo: updated.serviceMeetingInfo,
  });

  return updated;
}

/// Estado de preparación/entrega de un pedido — aparte del pago (ver
/// StoreOrderFulfillmentStatus). Solo tiene sentido en un pedido ya
/// pagado; sella la marca de tiempo correspondiente la primera vez que
/// pasa por cada estado (si la marca lo mueve para atrás y adelante, no
/// pisa una marca de tiempo ya puesta). Ver conversación del 2026-09-14:
/// "necesito estado del pago - estado de preparación del pedido".
export async function updateOrderFulfillment(
  brandId: string,
  data: {
    orderId: string;
    fulfillmentStatus: "UNFULFILLED" | "PREPARED" | "SHIPPED" | "DELIVERED";
    carrier?: string | null;
    trackingNumber?: string | null;
  },
  /// notifyBuyer: false = sin el correo de "va en camino" (una guía de
  /// prueba de Envia, ver envia-service.ts).
  options: { notifyBuyer?: boolean } = {},
) {
  const order = await prisma.storeOrder.findFirst({
    where: { id: data.orderId, brandId },
  });
  if (!order) throw new StoreOrderError("Pedido no encontrado.");
  if (order.status !== "PAID") {
    throw new StoreOrderError("Solo se puede preparar un pedido ya pagado.");
  }

  const now = new Date();
  const becomesShipped =
    !order.shippedAt && (data.fulfillmentStatus === "SHIPPED" || data.fulfillmentStatus === "DELIVERED");
  const result = await prisma.storeOrder.update({
    where: { id: order.id },
    data: {
      fulfillmentStatus: data.fulfillmentStatus,
      // Sin venir (el cambio rápido desde la lista de Pedidos) se conservan;
      // "" las borra (el detalle del pedido siempre las manda).
      carrier: data.carrier === undefined ? undefined : data.carrier?.trim() || null,
      trackingNumber: data.trackingNumber === undefined ? undefined : data.trackingNumber?.trim() || null,
      preparedAt:
        order.preparedAt ??
        (data.fulfillmentStatus === "PREPARED" ||
        data.fulfillmentStatus === "SHIPPED" ||
        data.fulfillmentStatus === "DELIVERED"
          ? now
          : null),
      shippedAt:
        order.shippedAt ??
        (data.fulfillmentStatus === "SHIPPED" || data.fulfillmentStatus === "DELIVERED"
          ? now
          : null),
      deliveredAt:
        order.deliveredAt ?? (data.fulfillmentStatus === "DELIVERED" ? now : null),
    },
  });
  // La primera vez que sale, el comprador recibe la guía y el link de
  // rastreo. Ver conversación del 2026-09-30.
  if (becomesShipped && options.notifyBuyer !== false) await sendOrderShippedEmailFor(order.id);
  await emitOrderEvent(order.id, becomesShipped ? ["orders/updated", "orders/fulfilled"] : ["orders/updated"]);
  return result;
}

/// Devolución de un pedido pagado, registrada por la marca desde el
/// detalle del pedido. El dinero se devuelve desde el panel de Wompi (la
/// API de Wompi no permite reembolsar todos los medios de pago); acá se
/// deja constancia, se repone el inventario si la marca lo pide, se
/// detiene la comisión del creador y se le avisa al comprador. Ver
/// conversación del 2026-09-30.
export async function refundStoreOrder(
  brandId: string,
  data: { orderId: string; reason?: string | null; restock: boolean },
) {
  const order = await prisma.storeOrder.findFirst({
    where: { id: data.orderId, brandId },
    include: { items: { select: { productId: true, variantId: true, quantity: true } } },
  });
  if (!order) throw new StoreOrderError("Pedido no encontrado.");
  if (order.status === "REFUNDED") throw new StoreOrderError("Este pedido ya tiene la devolución registrada.");
  if (order.status !== "PAID") throw new StoreOrderError("Solo se puede devolver un pedido pagado.");

  const reason = data.reason?.trim() || null;
  const updated = await prisma.$transaction(async (tx) => {
    const claimed = await tx.storeOrder.updateMany({
      where: { id: order.id, status: "PAID" },
      data: { status: "REFUNDED", refundedAt: new Date(), refundReason: reason, restocked: data.restock },
    });
    if (claimed.count === 0) throw new StoreOrderError("Este pedido ya cambió de estado. Recarga la página.");
    if (data.restock) await applyOrderStock(tx, order.items, 1);
    return tx.storeOrder.findUniqueOrThrow({ where: { id: order.id } });
  });

  if (order.discountCode && !order.storeDiscountId) {
    try {
      await recordRefundFromWebhook({
        brandId,
        source: "MARCOLINI",
        externalOrderId: order.id,
        refundedAt: updated.refundedAt ?? new Date(),
      });
    } catch (err) {
      console.error(`[mi-tienda] No se pudo revertir la comisión del pedido ${order.id}:`, err);
    }
  }

  // La tarifa de Marcolini de una venta sin creadora también se anula.
  try {
    await reverseStoreSaleFee(order.id);
  } catch (err) {
    console.error(`[mi-tienda] No se pudo anular la tarifa del pedido ${order.id}:`, err);
  }

  await sendOrderRefundedEmailFor(order.id, reason);
  await emitOrderEvent(order.id, ["orders/updated"]);
  return updated;
}

/// Notas internas — nunca las ve el comprador. Ver conversación del
/// 2026-09-14 (captura de referencia de Shopify).
export async function updateOrderNotes(
  brandId: string,
  data: { orderId: string; internalNotes: string | null },
) {
  const order = await prisma.storeOrder.findFirst({
    where: { id: data.orderId, brandId },
  });
  if (!order) throw new StoreOrderError("Pedido no encontrado.");
  return prisma.storeOrder.update({
    where: { id: order.id },
    data: { internalNotes: data.internalNotes?.trim() || null },
  });
}

/// Lo que dijo la pasarela, aplicado al pedido. Idempotente — puede
/// llamarse desde el webhook, desde la vuelta del comprador y desde la
/// conciliación sin duplicar nada: un pedido que ya no está pendiente no
/// se vuelve a procesar. La excepción es un pedido Vencido que la pasarela
/// confirma como pagado después (PSE o efectivo que entró tarde): pasa a
/// Pagado igual, para no perder una venta real.
export async function applyPaymentResult(params: {
  reference: string;
  /// La pasarela que lo dice (por defecto, la del pedido).
  provider?: PaymentProviderId;
  transactionId: string | null;
  rawStatus: string;
  outcome: PaymentOutcome;
  gatewayReference?: string;
}) {
  const order = await prisma.storeOrder.findUnique({
    where: { reference: params.reference },
  });
  if (!order) return { order: null };
  const revivable = order.status === "EXPIRED" && params.outcome === "APPROVED";
  if (order.status !== "PENDING" && !revivable) return { order };

  const isWompi = (params.provider ?? order.paymentProvider) === "WOMPI";
  const gatewayFields = {
    gatewayTransactionId: params.transactionId,
    gatewayStatus: params.rawStatus,
    ...(params.gatewayReference ? { gatewayReference: params.gatewayReference } : {}),
    ...(isWompi ? { wompiTransactionId: params.transactionId, wompiStatus: params.rawStatus } : {}),
  };

  if (params.outcome === "PENDING") {
    // Sigue esperando (PSE, efectivo, revisión): solo se anota lo que
    // dijo la pasarela. Antes un PENDING de Wompi marcaba el pedido como
    // Fallido.
    const updated = await prisma.storeOrder.update({ where: { id: order.id }, data: gatewayFields });
    return { order: updated };
  }

  if (params.outcome === "APPROVED") {
    // Marca pagado y descuenta el inventario en una sola transacción. El
    // updateMany condicionado al estado hace que, si el webhook y la
    // consulta directa a la pasarela llegan al mismo tiempo, solo uno de
    // los dos "gane" y el inventario se descuente una sola vez. Antes el
    // pago se registraba pero el inventario nunca bajaba. Ver conversación
    // del 2026-09-30.
    const updated = await prisma.$transaction(async (tx) => {
      const claimed = await tx.storeOrder.updateMany({
        where: { id: order.id, status: { in: ["PENDING", "EXPIRED"] } },
        data: {
          status: "PAID",
          ...gatewayFields,
          paidAt: new Date(),
        },
      });
      if (claimed.count === 0) return null;
      const items = await tx.storeOrderItem.findMany({
        where: { orderId: order.id },
        select: { productId: true, variantId: true, quantity: true },
      });
      await applyOrderStock(tx, items, -1);
      return tx.storeOrder.findUniqueOrThrow({ where: { id: order.id } });
    });
    if (!updated) {
      return { order: await prisma.storeOrder.findUnique({ where: { id: order.id } }) };
    }

    // Registra/actualiza el cliente en el CRM de "Mi tienda" — así el
    // registro existe desde la primera compra, sin que la marca tenga
    // que hacer nada. Nunca debe tumbar el pago si algo sale mal acá.
    try {
      const created = await ensureStoreCustomerExists(order.brandId, {
        email: order.buyerEmail,
        name: order.buyerName,
        phone: order.buyerPhone,
        emailSubscribed: order.acceptsMarketing,
      });
      if (created) await emitCustomerEvent(order.brandId, order.buyerEmail, "customers/create");
    } catch (err) {
      console.error(`[mi-tienda] No se pudo registrar el cliente para el pedido ${order.id}:`, err);
    }

    // Con el código de una creadora: su comisión. (Un descuento de la marca
    // no tiene creadora.)
    if (order.discountCode && !order.storeDiscountId) {
      try {
        const result = await recordOrderFromWebhook({
          brandId: order.brandId,
          source: "MARCOLINI",
          externalOrderId: order.id,
          discountCode: order.discountCode,
          grossAmount: order.subtotalCents / 100,
          discountAmount: order.discountCents / 100,
          netAmount: (order.subtotalCents - order.discountCents) / 100,
          occurredAt: updated.paidAt ?? new Date(),
          customerEmail: order.buyerEmail,
        });
        if (result.transaction) {
          await prisma.storeOrder.update({
            where: { id: order.id },
            data: { transactionId: result.transaction.id },
          });
        }
      } catch (err) {
        // No revertimos el pago — ya se cobró de verdad — solo dejamos
        // evidencia; la marca/admin puede revisar y atribuir a mano si
        // hace falta.
        console.error(
          `[mi-tienda] No se pudo atribuir el pedido ${order.id} al código "${order.discountCode}":`,
          err,
        );
      }
    }

    // Tarifa de Marcolini cuando la venta no quedó atribuida a una creadora
    // (sin código, o con un código que no se reconoció): la tarifa se cobra
    // sobre toda venta de la tienda. Con creadora ya va en la Commission.
    // Nunca tumba el pago (2026-10-17).
    try {
      await createStoreSaleFeeForOrder(order.id);
    } catch (err) {
      console.error(`[mi-tienda] No se pudo registrar la tarifa del pedido ${order.id}:`, err);
    }

    // Confirmación al comprador + "tienes una venta" a la marca. Nunca
    // tumba el pago (ver sendOrderPaidEmails).
    await sendOrderPaidEmails(order.id);

    // Conexiones (webhooks): pedido nuevo y pagado — con esto factura
    // Dataico (financial_status = "paid"). Nunca tumba el pago.
    await emitOrderEvent(order.id, ["orders/create", "orders/paid", "orders/updated"]);

    // Factura electrónica por la conexión directa con Dataico, si la
    // tienda la tiene activa. Corre después de responder; nunca tumba el
    // pago.
    await issueInvoiceAfterPayment(order.id);

    return { order: updated };
  }

  // DECLINED / VOIDED / ERROR / rechazada / expirada
  const updated = await prisma.storeOrder.update({
    where: { id: order.id },
    data: { status: "FAILED", ...gatewayFields },
  });
  return { order: updated };
}

/// Lo que llamaban el webhook de Wompi y las pruebas: el estado crudo de
/// Wompi traducido al resultado común.
export async function applyWompiTransactionStatus(params: {
  reference: string;
  wompiTransactionId: string;
  wompiStatus: string;
}) {
  return applyPaymentResult({
    reference: params.reference,
    provider: "WOMPI",
    transactionId: params.wompiTransactionId,
    rawStatus: params.wompiStatus,
    outcome: mapWompiStatus(params.wompiStatus),
  });
}

/// Pone al día los pedidos que siguen "Pendiente": le pregunta a la
/// pasarela de cada uno (por su referencia o por el id del cobro) y aplica
/// lo que diga — así un pago aprobado queda Pagado aunque el comprador no
/// haya vuelto a la tienda ni llegado el aviso. Los que no registran
/// ningún pago y llevan más de un día pasan a Vencido (dejan de verse como
/// pedidos; si la pasarela confirma un pago después, vuelven a Pagado —
/// ver applyPaymentResult). Se llama al abrir Pedidos y en el cron diario.
/// Ver conversación del 2026-10-01.
export async function reconcilePendingOrders(brandId?: string) {
  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const pending = await prisma.storeOrder.findMany({
    where: { status: "PENDING", kind: "PURCHASE", createdAt: { gte: since }, ...(brandId ? { brandId } : {}) },
    include: { brand: true },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  const dayAgo = Date.now() - 24 * 3600 * 1000;
  let updated = 0;
  await Promise.all(
    pending.map(async (order) => {
      const gateway = gatewayForOrder(order.brand, order);
      if (!gateway) return;
      try {
        const result = await lookupPayment(gateway, order);
        if (result && result.outcome !== "PENDING") {
          await applyPaymentResult({ reference: order.reference, ...result });
          updated++;
        } else if (!result && order.createdAt.getTime() < dayAgo) {
          await prisma.storeOrder.updateMany({ where: { id: order.id, status: "PENDING" }, data: { status: "EXPIRED" } });
          updated++;
        }
      } catch (err) {
        console.error(`[mi-tienda] No se pudo consultar en ${PAYMENT_PROVIDERS[gateway.provider].name} el pedido ${order.id}:`, err);
      }
    }),
  );
  return { checked: pending.length, updated };
}

/// La burbuja de "Pedidos" en el menú: pedidos pagados con envío que falta
/// preparar, los mismos de la vista «No preparados» (un pedido con guía ya
/// está preparado; pedido del 2026-11-27).
export async function countOpenOrders(brandId: string) {
  return prisma.storeOrder.count({
    where: {
      brandId,
      kind: "PURCHASE",
      status: "PAID",
      archivedAt: null,
      shippingAddress: { not: null },
      fulfillmentStatus: "UNFULFILLED",
    },
  });
}

/// Archivar / desarchivar pedidos (como en Shopify): salen de la lista sin
/// borrar nada. Ver StoreOrder.archivedAt y conversación del 2026-10-02.
export async function archiveStoreOrders(brandId: string, orderIds: string[], archived: boolean) {
  const result = await prisma.storeOrder.updateMany({
    where: { brandId, id: { in: orderIds } },
    data: { archivedAt: archived ? new Date() : null },
  });
  return { changed: result.count, skipped: orderIds.length - result.count };
}

/// Un pedido se puede eliminar solo si nunca fue una venta real: un intento
/// sin pagar (pendiente, rechazado o vencido) o una compra en modo de
/// prueba de Wompi. Una venta real pagada (o devuelta) no se borra —
/// tiene factura, comisión y contabilidad —, se archiva. Las muestras
/// tampoco (las crea una solicitud de muestra).
export function canDeleteStoreOrder(order: { kind: string; status: string; paymentMode: string }) {
  if (order.kind !== "PURCHASE") return false;
  return order.paymentMode === "TEST" || ["PENDING", "FAILED", "EXPIRED"].includes(order.status);
}

export async function deleteStoreOrders(brandId: string, orderIds: string[]) {
  const orders = await prisma.storeOrder.findMany({
    where: { brandId, id: { in: orderIds } },
    include: { items: { select: { productId: true, variantId: true, quantity: true } } },
  });
  let deleted = 0;
  for (const order of orders) {
    if (!canDeleteStoreOrder(order)) continue;
    await prisma.$transaction(async (tx) => {
      const current = await tx.storeOrder.findUnique({ where: { id: order.id }, select: { status: true, restocked: true } });
      if (!current) return;
      // Una compra de prueba pagada descontó inventario: se devuelve,
      // salvo que ya se haya repuesto con la devolución.
      if (current.status === "PAID" || (current.status === "REFUNDED" && !current.restocked)) {
        await applyOrderStock(tx, order.items, 1);
      }
      await tx.storeOrder.delete({ where: { id: order.id } });
    });
    // Si tenía comisión de creador (compra de prueba con código), se revierte.
    if (order.discountCode && !order.storeDiscountId && order.status === "PAID") {
      try {
        await recordRefundFromWebhook({ brandId, source: "MARCOLINI", externalOrderId: order.id, refundedAt: new Date() });
      } catch (err) {
        console.error(`[mi-tienda] No se pudo revertir la comisión del pedido eliminado ${order.id}:`, err);
      }
    }
    deleted++;
  }
  return { deleted, skipped: orderIds.length - deleted };
}

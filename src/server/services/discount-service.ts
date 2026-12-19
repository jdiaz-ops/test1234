import { Prisma, type StoreDiscount, type StoreDiscountKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { RESERVATION_MINUTES } from "@/lib/order-math";

/// Códigos de descuento de la marca para su tienda (Descuentos en el
/// portal, pedido del 2026-11-28): un % de los productos, un monto fijo o
/// envío gratis, con límite de usos y fechas opcionales. Se escriben en el
/// mismo campo del checkout que los códigos de las creadoras
/// (previewDiscountCode en store-order-service.ts); una venta con un código
/// de la marca no lleva comisión, como una venta sin código.

/// Mensaje para mostrarle a la marca tal cual.
export class DiscountError extends Error {}

/// Como se guarda y se compara: en mayúsculas y sin espacios.
export function normalizeDiscountCode(raw: string) {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,29}$/;

export type DiscountInput = {
  code: string;
  kind: StoreDiscountKind;
  /// Con PERCENT, de 1 a 100.
  percent?: number | null;
  /// Con AMOUNT, en pesos.
  amount?: number | null;
  maxUses?: number | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
  active: boolean;
  /// Solo para quien nunca ha comprado en la tienda.
  firstPurchaseOnly?: boolean;
};

type Db = Prisma.TransactionClient | typeof prisma;

/// Cuántas veces se usó: pedidos pagados (también los devueltos) y los que
/// se están pagando ahora mismo, que apartan su uso como apartan el
/// inventario (RESERVATION_MINUTES).
export async function discountUses(db: Db, discountId: string) {
  const [used, holding] = await Promise.all([
    db.storeOrder.count({ where: { storeDiscountId: discountId, status: { in: ["PAID", "REFUNDED"] } } }),
    db.storeOrder.count({
      where: {
        storeDiscountId: discountId,
        status: "PENDING",
        createdAt: { gt: new Date(Date.now() - RESERVATION_MINUTES * 60_000) },
      },
    }),
  ]);
  return { used, holding };
}

export type DiscountStatus = "ACTIVE" | "SCHEDULED" | "EXPIRED" | "EXHAUSTED" | "PAUSED";

export function discountStatus(
  discount: Pick<StoreDiscount, "active" | "startsAt" | "endsAt" | "maxUses">,
  used: number,
  now = new Date(),
): DiscountStatus {
  if (!discount.active) return "PAUSED";
  if (discount.endsAt && discount.endsAt <= now) return "EXPIRED";
  if (discount.maxUses != null && used >= discount.maxUses) return "EXHAUSTED";
  if (discount.startsAt && discount.startsAt > now) return "SCHEDULED";
  return "ACTIVE";
}

const dateLabel = (date: Date) =>
  new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", timeZone: "America/Bogota" }).format(date);

/// El descuento de la marca con ese código, listo para usar ahora. Con un
/// código que no es de la marca devuelve null (puede ser de una creadora);
/// con uno de la marca que no sirve ahora, lanza el motivo para la
/// compradora. `uses`: si se cuentan los usos (al crear el pedido se
/// vuelven a contar con la fila bloqueada, ver checkDiscountUses).
export async function usableStoreDiscount(brandId: string, rawCode: string, now = new Date()) {
  const code = normalizeDiscountCode(rawCode);
  if (!code) return null;
  const discount = await prisma.storeDiscount.findUnique({ where: { brandId_code: { brandId, code } } });
  if (!discount) return null;
  // Pausado: como si no existiera (no se le cuenta a la compradora).
  if (!discount.active) return null;
  if (discount.startsAt && discount.startsAt > now) {
    throw new DiscountError(`Este código se puede usar desde el ${dateLabel(discount.startsAt)}.`);
  }
  if (discount.endsAt && discount.endsAt <= now) throw new DiscountError("Este código ya venció.");
  await checkDiscountUses(prisma, discount);
  return discount;
}

/// Que todavía queden usos (contando los pedidos que se están pagando).
export async function checkDiscountUses(db: Db, discount: Pick<StoreDiscount, "id" | "maxUses">) {
  if (discount.maxUses == null) return;
  const { used, holding } = await discountUses(db, discount.id);
  if (used >= discount.maxUses) throw new DiscountError("Este código ya se usó el máximo de veces.");
  if (used + holding >= discount.maxUses) {
    throw new DiscountError("Los usos de este código se están terminando: alguien más lo está usando. Intenta en unos minutos.");
  }
}

/// Un código de «primera compra» solo sirve si ese correo nunca ha comprado en
/// la tienda: sin pedidos pagados (ni devueltos) y sin compras importadas de
/// otra tienda. Un pedido que se está pagando no cuenta (se puede reintentar).
export async function checkFirstPurchase(
  db: Db,
  brandId: string,
  discount: Pick<StoreDiscount, "firstPurchaseOnly">,
  rawEmail: string | null | undefined,
) {
  if (!discount.firstPurchaseOnly) return;
  const email = (rawEmail ?? "").trim().toLowerCase();
  if (!email) throw new DiscountError("Escribe tu correo para usar este código de primera compra.");
  const [orders, customer] = await Promise.all([
    db.storeOrder.count({ where: { brandId, buyerEmail: { equals: email, mode: "insensitive" }, status: { in: ["PAID", "REFUNDED"] } } }),
    db.storeCustomer.findUnique({ where: { brandId_email: { brandId, email } }, select: { importedOrderCount: true } }),
  ]);
  if (orders > 0 || (customer?.importedOrderCount ?? 0) > 0) throw new DiscountError("Este código es solo para tu primera compra.");
}

/// Lo que descuenta, en centavos, sobre los productos (sin el envío). El
/// envío gratis no descuenta acá: deja el envío en cero.
export function discountCentsFor(discount: Pick<StoreDiscount, "kind" | "percent" | "amountCents">, subtotalCents: number) {
  if (discount.kind === "PERCENT") return Math.round((subtotalCents * Number(discount.percent ?? 0)) / 100);
  if (discount.kind === "AMOUNT") return Math.min(discount.amountCents ?? 0, subtotalCents);
  return 0;
}

async function validate(brandId: string, input: DiscountInput, exceptId?: string) {
  const code = normalizeDiscountCode(input.code);
  if (!CODE_PATTERN.test(code)) {
    throw new DiscountError("El código lleva de 3 a 30 letras o números (también - y _), sin espacios ni tildes.");
  }
  const sameCode = await prisma.storeDiscount.findFirst({
    where: { brandId, code, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (sameCode) throw new DiscountError("Ya tienes un descuento con ese código.");
  // Tampoco el de una creadora: en el checkout los dos van en el mismo campo.
  const creatorCode = await prisma.creatorOfferEnrollment.findFirst({
    where: {
      offer: { brandId },
      status: { in: ["ACTIVE", "PENDING_APPROVAL"] },
      discountCode: { equals: code, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (creatorCode) throw new DiscountError("Ese código ya lo usa una de tus creadoras. Escoge otro.");

  let percent: Prisma.Decimal | null = null;
  let amountCents: number | null = null;
  if (input.kind === "PERCENT") {
    const value = Number(input.percent);
    if (!Number.isFinite(value) || value <= 0 || value > 100) throw new DiscountError("Escribe el porcentaje, de 1 a 100.");
    percent = new Prisma.Decimal(Math.round(value * 100) / 100);
  } else if (input.kind === "AMOUNT") {
    const value = Number(input.amount);
    if (!Number.isFinite(value) || value < 1) throw new DiscountError("Escribe el monto del descuento.");
    amountCents = Math.round(value * 100);
  }
  if (input.maxUses != null && (!Number.isInteger(input.maxUses) || input.maxUses < 1)) {
    throw new DiscountError("El límite de usos tiene que ser un número mayor a 0, o déjalo vacío.");
  }
  if (input.startsAt && input.endsAt && input.endsAt <= input.startsAt) {
    throw new DiscountError("La fecha final tiene que ser después de la inicial.");
  }
  return {
    code,
    kind: input.kind,
    percent,
    amountCents,
    maxUses: input.maxUses ?? null,
    startsAt: input.startsAt ?? null,
    endsAt: input.endsAt ?? null,
    active: input.active,
    firstPurchaseOnly: input.firstPurchaseOnly ?? false,
  };
}

export async function createStoreDiscount(brandId: string, input: DiscountInput) {
  return prisma.storeDiscount.create({ data: { brandId, ...(await validate(brandId, input)) } });
}

export async function updateStoreDiscount(brandId: string, id: string, input: DiscountInput) {
  const existing = await prisma.storeDiscount.findFirst({ where: { id, brandId } });
  if (!existing) throw new DiscountError("Descuento no encontrado.");
  return prisma.storeDiscount.update({ where: { id }, data: await validate(brandId, input, id) });
}

export async function setStoreDiscountActive(brandId: string, id: string, active: boolean) {
  const result = await prisma.storeDiscount.updateMany({ where: { id, brandId }, data: { active } });
  if (result.count === 0) throw new DiscountError("Descuento no encontrado.");
}

/// Borrar solo lo que nunca se usó; lo usado se pausa (los pedidos siguen
/// mostrando su código).
export async function deleteStoreDiscount(brandId: string, id: string) {
  const existing = await prisma.storeDiscount.findFirst({ where: { id, brandId } });
  if (!existing) throw new DiscountError("Descuento no encontrado.");
  const orders = await prisma.storeOrder.count({ where: { storeDiscountId: id } });
  if (orders > 0) throw new DiscountError("Este código ya se usó en pedidos: páusalo en vez de borrarlo.");
  await prisma.storeDiscount.delete({ where: { id } });
}

/// Los descuentos de la marca para el portal, con sus usos y su estado.
export async function listStoreDiscounts(brandId: string, now = new Date()) {
  const discounts = await prisma.storeDiscount.findMany({ where: { brandId }, orderBy: { createdAt: "desc" } });
  const used = await prisma.storeOrder.groupBy({
    by: ["storeDiscountId"],
    where: { brandId, storeDiscountId: { in: discounts.map((d) => d.id) }, status: { in: ["PAID", "REFUNDED"] } },
    _count: { _all: true },
  });
  const usedOf = new Map(used.map((u) => [u.storeDiscountId, u._count._all]));
  return discounts.map((d) => {
    const uses = usedOf.get(d.id) ?? 0;
    return { ...d, uses, status: discountStatus(d, uses, now) };
  });
}

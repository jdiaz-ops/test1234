/// Cuenta regresiva de la tienda: en la página de una colección (pedido del
/// 2026-12-03) y en la de un producto (2026-12-07): cuánto falta para que
/// termine una oferta o deje de estar disponible. La marca pone la fecha y
/// la hora en hora de Colombia (UTC-5 todo el año, sin horario de verano).
/// Ver countdownEndsAt en BrandCollection y Product, y StoreCountdown en la
/// vitrina.

/// El texto del reloj si la marca no escribe uno: en una colección…
export const DEFAULT_COUNTDOWN_TEXT = "La oferta termina en";
/// …y en un producto.
export const DEFAULT_PRODUCT_COUNTDOWN_TEXT = "Disponible por tiempo limitado";

const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/// "2026-12-08T23:59" (hora de Colombia, como la da un <input
/// type="datetime-local">) → ese momento. null si no viene o no es válida.
export function fromColombiaDateTime(value: string | null | undefined): Date | null {
  if (!value || !DATE_TIME.test(value)) return null;
  const date = new Date(`${value}:00-05:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/// Ese momento en hora de Colombia ("2026-12-08T23:59"), para un <input
/// type="datetime-local">. "" si no hay.
export function colombiaDateTime(date: Date | string | null | undefined): string {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(parsed);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

/// Lo que falta (en milisegundos) en días, horas, minutos y segundos.
export function countdownParts(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3_600),
    minutes: Math.floor((total % 3_600) / 60),
    seconds: total % 60,
  };
}

/// Las fechas de los descuentos van por día, en hora de Colombia (UTC-5 todo
/// el año): "desde" empieza a las 00:00 y "hasta" termina a las 23:59.

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function startOfColombiaDay(day: string | null | undefined): Date | null {
  return day && DAY.test(day) ? new Date(`${day}T00:00:00-05:00`) : null;
}

export function endOfColombiaDay(day: string | null | undefined): Date | null {
  return day && DAY.test(day) ? new Date(`${day}T23:59:59.999-05:00`) : null;
}

/// La fecha ("2026-12-31") de ese momento en Colombia, para un <input type="date">.
export function colombiaDay(date: Date | null | undefined): string | null {
  if (!date) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

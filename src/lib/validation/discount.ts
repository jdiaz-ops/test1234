import { z } from "zod";

/// Lo que manda el formulario de Descuentos (ver store-discounts-panel.tsx).
export const discountSchema = z.object({
  code: z.string().trim().min(1, "Escribe el código").max(40),
  kind: z.enum(["PERCENT", "AMOUNT", "FREE_SHIPPING"], "Elige el tipo de descuento"),
  percent: z.number().nullable().optional(),
  amount: z.number().nullable().optional(),
  maxUses: z.number().int("El límite de usos tiene que ser un número entero").nullable().optional(),
  startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida").nullable().optional(),
  endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida").nullable().optional(),
  active: z.boolean(),
  firstPurchaseOnly: z.boolean().optional(),
});

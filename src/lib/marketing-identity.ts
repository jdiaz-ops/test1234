import { createHmac, timingSafeEqual } from "node:crypto";

/// Identidad de marketing: una cookie firmada con el correo de quien dejó su
/// correo y aceptó novedades (ventana de bienvenida o casilla del checkout), y
/// el enlace firmado para darse de baja. Sin la firma nadie puede hacerse pasar
/// por otro correo (marketing automático, 2026-12-20).
export const IDENTITY_COOKIE = "mp_id";
export const IDENTITY_MAX_AGE = 60 * 60 * 24 * 180;

function secret(): string {
  const value = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") throw new Error("Falta AUTH_SECRET para firmar la identidad de marketing.");
  return "marcolini-dev-secret";
}

const sign = (text: string) => createHmac("sha256", secret()).update(text).digest("hex").slice(0, 32);

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function identityCookieValue(brandId: string, email: string): string {
  const e = email.trim().toLowerCase();
  return `${Buffer.from(e).toString("base64url")}.${sign(`id:${brandId}:${e}`)}`;
}

export function readIdentityCookie(brandId: string, value: string | undefined | null): string | null {
  if (!value) return null;
  const [encoded, signature] = value.split(".");
  if (!encoded || !signature) return null;
  let email: string;
  try {
    email = Buffer.from(encoded, "base64url").toString("utf8");
  } catch {
    return null;
  }
  return safeEqual(signature, sign(`id:${brandId}:${email}`)) ? email : null;
}

export const unsubscribeToken = (brandId: string, email: string) => sign(`baja:${brandId}:${email.trim().toLowerCase()}`);
export const verifyUnsubscribeToken = (brandId: string, email: string, token: string) => safeEqual(token, unsubscribeToken(brandId, email));

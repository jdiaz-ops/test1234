import { escapeHtml } from "@/lib/email";

/// Plantillas de los correos de marketing automático. Sobrias, sin banners de
/// oferta; si la tienda es La Palmera Viajera, habla ella (primera persona).
export type EmailProduct = { name: string; url: string; imageUrl: string | null; price: number; compareAtPrice?: number | null };

export type MarketingCopy = { subject: string; preheader: string; title: string; intro: string; cta: string };

export type FlowKey = "bienvenida" | "carrito-abandonado" | "miro-y-no-compro" | "compra-sugerencia" | "recompra" | "resena" | "mayoristas";

export const FLOW_LABEL: Record<FlowKey, string> = {
  bienvenida: "Bienvenida",
  "carrito-abandonado": "Carrito abandonado",
  "miro-y-no-compro": "Miró y no compró",
  "compra-sugerencia": "Después de comprar",
  recompra: "Recompra (30 días)",
  resena: "Pedir reseña (10 días)",
  mayoristas: "Mayoristas",
};

export const cop = (n: number) => `$${Math.round(n).toLocaleString("es-CO")}`;

export type CopyInput = { brandName: string; palmera: boolean; firstName?: string | null; code?: string | null; freeShippingFrom?: number | null; topic?: string | null; discountPercent?: number | null };

/// El texto de cada flujo. `topic` es la colección o el producto que le interesó.
export function copyFor(flow: FlowKey, i: CopyInput): MarketingCopy {
  const hola = i.firstName ? `Hola ${i.firstName},` : "Hola,";
  const envio = i.freeShippingFrom ? ` El envío es gratis desde ${cop(i.freeShippingFrom)}.` : "";
  const p = i.palmera;
  switch (flow) {
    case "bienvenida":
      return {
        subject: p ? "Soy la Palmera Viajera: bienvenida" : `Bienvenida a ${i.brandName}`,
        preheader: i.code ? `Tu código: ${i.code}` : "Gracias por unirte",
        title: p ? "Qué bueno que llegaste" : "Gracias por unirte",
        intro: p
          ? `${hola} Viajo, miro, encuentro, y lo que me emociona te lo traigo en postales para decorar, guardar y regalar.${i.code ? ` Para tu primera compra, usa el código ${i.code}.` : ""}${envio}`
          : `${hola} Gracias por unirte a ${i.brandName}.${i.code ? ` Para tu primera compra, usa el código ${i.code}.` : ""}${envio}`,
        cta: "Ver la tienda",
      };
    case "carrito-abandonado":
      return {
        subject: p ? "Dejaste unas postales esperándote" : `Dejaste algo en tu carrito de ${i.brandName}`,
        preheader: "Tu pedido sigue guardado",
        title: p ? "Se quedaron esperándote" : "Tu pedido sigue guardado",
        intro: `${hola} empezaste un pedido y no alcanzaste a terminarlo. Aquí está lo que elegiste.${envio}`,
        cta: "Terminar mi compra",
      };
    case "miro-y-no-compro":
      return {
        subject: p ? `Encontré algo que te gustó${i.topic ? `: ${i.topic}` : ""}` : `Lo que estabas mirando${i.topic ? `: ${i.topic}` : ""}`,
        preheader: "Por si quedó pendiente",
        title: i.topic ? i.topic : "Lo que estabas mirando",
        intro: p
          ? `${hola} te vi mirando ${i.topic ? `«${i.topic}»` : "algunas postales"} y te las dejo aquí, por si quedaron pendientes.${envio}`
          : `${hola} te dejamos lo que estabas mirando${i.topic ? ` en «${i.topic}»` : ""}, por si quedó pendiente.${envio}`,
        cta: "Verlo de nuevo",
      };
    case "compra-sugerencia":
      return {
        subject: p ? "Algo más que me encontré para ti" : "Algo más que te puede gustar",
        preheader: "Pensado en lo que compraste",
        title: "Para seguir la colección",
        intro: p
          ? `${hola} gracias por tu compra. Por lo que elegiste, creo que esto también te va a gustar.${envio}`
          : `${hola} gracias por tu compra. Por lo que elegiste, creemos que esto también te va a gustar.${envio}`,
        cta: "Ver más",
      };
    case "recompra":
      return {
        subject: p ? "Vuelvo con algo nuevo" : `Novedades de ${i.brandName}`,
        preheader: "Hace un tiempo que no nos vemos",
        title: p ? "Vuelvo con algo nuevo" : "Novedades para ti",
        intro: p ? `${hola} ya pasó un tiempo desde tu compra. Te cuento lo que traje en el último viaje.${envio}` : `${hola} ya pasó un tiempo desde tu compra. Mira lo que hay de nuevo.${envio}`,
        cta: "Ver novedades",
      };
    case "resena":
      return {
        subject: p ? "¿Cómo te fue con tus postales?" : `¿Cómo te fue con tu compra en ${i.brandName}?`,
        preheader: "Tu opinión ayuda a otras personas",
        title: "¿Nos cuentas?",
        intro: `${hola} esperamos que tu pedido ya esté contigo. Si tienes un minuto, cuéntanos qué te pareció: tu opinión ayuda a otras personas a decidir.`,
        cta: "Dejar mi reseña",
      };
    case "mayoristas":
      return {
        subject: p ? "Surtidos para tu tienda o tu hotel" : "Surtidos al por mayor",
        preheader: "Entre más postales, menos pagas por cada una",
        title: "Surtidos al por mayor",
        intro: `${hola} vimos que estuviste mirando los surtidos mayoristas. Con el de 72 la postal sale a $2.300 y con el de 144 a $2.100, y todo se compra directo en la tienda.${envio}`,
        cta: "Ver los surtidos",
      };
  }
}

/// Colores y letras del correo. La Palmera Viajera usa los de su tienda (crema, verde palmera, rosa);
/// las demás marcas, uno sobrio con su color de acento.
export type EmailPalette = { page: string; card: string; bar: string; barText: string; ink: string; soft: string; line: string; accent: string; button: string; buttonText: string; heading: string; body: string; fontsHref: string };
const NEUTRAL: EmailPalette = {
  page: "#f2f2ef", card: "#ffffff", bar: "#ffffff", barText: "#222222", ink: "#222222", soft: "#888888", line: "#eeeeee", accent: "#4D5A1F", button: "#4D5A1F", buttonText: "#ffffff",
  heading: "Georgia, 'Times New Roman', serif", body: "Arial, Helvetica, sans-serif", fontsHref: "",
};
export const PALMERA_PALETTE: EmailPalette = {
  page: "#EADFC6", card: "#F6EEDC", bar: "#545C24", barText: "#F6EEDC", ink: "#545C24", soft: "#8a7f63", line: "#E3D6B8", accent: "#B8647C", button: "#B8647C", buttonText: "#ffffff",
  heading: "'Playfair Display', Georgia, 'Times New Roman', serif", body: "'Nunito Sans', -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  fontsHref: "https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@400;600;700&family=Playfair+Display:wght@600;700&display=swap",
};

export type CopyOverride = Partial<Record<keyof MarketingCopy, string | null>>;
export const COPY_FIELDS = ["subject", "preheader", "title", "intro", "cta"] as const;
/// Palabras que se cambian al enviar: {nombre}, {codigo}, {tema} y {envio} (desde cuánto es gratis).
export const COPY_TOKENS = ["{nombre}", "{codigo}", "{tema}", "{envio}"] as const;

/// Pone encima del texto de fábrica lo que la tienda escribió (los campos vacíos se quedan como están) y
/// cambia las palabras entre llaves por los datos de la persona.
export function applyOverride(copy: MarketingCopy, o: CopyOverride | null | undefined, i: { firstName?: string | null; code?: string | null; topic?: string | null; freeShippingFrom?: number | null }): MarketingCopy {
  if (!o) return copy;
  const fill = (text: string) =>
    text
      .replace(/\{nombre\}/g, i.firstName ?? "")
      .replace(/\{codigo\}/g, i.code ?? "")
      .replace(/\{tema\}/g, i.topic ?? "")
      .replace(/\{envio\}/g, i.freeShippingFrom ? cop(i.freeShippingFrom) : "")
      .replace(/[ \t]+([,.;:!?])/g, "$1")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
  const out = { ...copy };
  for (const k of COPY_FIELDS) {
    const v = o[k]?.trim();
    if (v) out[k] = fill(v);
  }
  return out;
}

function productCard(p: EmailProduct, c: EmailPalette): string {
  const img = p.imageUrl ? `<img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" width="240" style="display:block;width:100%;max-width:240px;height:auto;border-radius:10px;border:0">` : "";
  const was = p.compareAtPrice && p.compareAtPrice > p.price ? ` <span style="color:${c.soft};text-decoration:line-through">${cop(p.compareAtPrice)}</span>` : "";
  return `<td class="col" width="50%" style="padding:8px;vertical-align:top;width:50%;font-family:${c.body}"><a href="${escapeHtml(p.url)}" style="text-decoration:none;color:inherit">${img}<div style="margin-top:8px;font-size:14px;font-weight:700;color:${c.ink}">${escapeHtml(p.name)}</div><div style="font-size:14px;color:${c.ink}">${cop(p.price)}${was}</div></a></td>`;
}

export type MarketingEmail = {
  brandName: string;
  logoUrl: string | null;
  copy: MarketingCopy;
  products: EmailProduct[];
  ctaUrl: string;
  unsubscribeUrl: string;
  accent?: string;
  /// Colores de la marca (por defecto, uno sobrio).
  palette?: EmailPalette;
  /// Foto grande opcional arriba del título (difusiones).
  imageUrl?: string | null;
  /// Encabezado con menú y pie con recuadros de la tienda (La Palmera Viajera).
  frame?: EmailFrame | null;
};

export type EmailFrame = {
  announcement: string;
  /// Dirección de la tienda (se muestra como «lapalmeraviajera.com» bajo el logo).
  siteUrl: string;
  /// Montaje de postales bajo el menú: dos filas de postales y una frase en medio.
  montage?: { title: string; images: string[] } | null;
  footerTitle: string;
  footerText: string;
  cards: { imageUrl: string; title: string; text: string; url: string; cta: string }[];
};

function frameHeader(e: MarketingEmail, f: EmailFrame, c: EmailPalette): string {
  const logo = e.logoUrl
    ? `<img src="${escapeHtml(e.logoUrl)}" alt="${escapeHtml(e.brandName)}" style="display:block;margin:0 auto;max-height:64px;max-width:240px;border:0">`
    : `<div style="font-family:${c.heading};font-size:26px;font-weight:700;color:${c.ink}">${escapeHtml(e.brandName)}</div>`;
  const host = f.siteUrl.replace(/^https?:\/\//i, "").split("/")[0];
  const site = host
    ? `<a href="${escapeHtml(`https://${host}`)}" style="display:inline-block;padding:4px 2px;border-bottom:1px solid ${c.accent};color:${c.accent};text-decoration:none;font-family:${c.body};font-size:13px;font-weight:600;letter-spacing:0.22em;text-transform:lowercase">${escapeHtml(host)}</a>`
    : "";
  return `<tr><td align="center" style="background:${c.bar};padding:10px 16px;font-family:${c.body};font-size:13px;font-weight:600;color:${c.barText}">${escapeHtml(f.announcement)}</td></tr>
<tr><td align="center" class="px" style="padding:22px 20px 6px">${logo}</td></tr>
<tr><td align="center" class="px" style="padding:4px 16px 22px;line-height:1.4">${site}</td></tr>
${f.montage && f.montage.images.length >= 4 ? montageRows(f.montage, c) : `<tr><td style="padding:0;border-top:1px solid ${c.line};font-size:0;line-height:0">&nbsp;</td></tr>`}`;
}

function montageRows(m: NonNullable<EmailFrame["montage"]>, c: EmailPalette): string {
  const half = Math.ceil(m.images.length / 2);
  const rowOf = (urls: string[], offset: boolean) =>
    `<tr><td align="center" style="padding:${offset ? "0 0 0 8%" : "0 8% 0 0"}"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>${urls
      .map((u) => `<td width="25%" style="padding:4px;width:25%"><img src="${escapeHtml(u)}" alt="" width="104" style="display:block;width:100%;max-width:104px;height:auto;margin:0 auto;border-radius:6px;border:0;box-shadow:0 3px 8px rgba(0,0,0,0.18)"></td>`)
      .join("")}</tr></table></td></tr>`;
  return `<tr><td align="center" style="background:#EFE5C8;padding:16px 6px 18px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
${rowOf(m.images.slice(0, half), false)}
<tr><td align="center" style="padding:6px 0"><span style="display:inline-block;background:${c.card};border-radius:999px;padding:10px 22px;font-family:${c.heading};font-size:18px;font-weight:600;color:${c.ink}">${escapeHtml(m.title)}</span></td></tr>
${rowOf(m.images.slice(half), true)}
</table></td></tr>`;
}

function frameFooter(f: EmailFrame, c: EmailPalette): string {
  if (f.cards.length === 0) return "";
  const cell = (x: EmailFrame["cards"][number]) =>
    `<td width="50%" valign="top" style="padding:6px;width:50%"><a href="${escapeHtml(x.url)}" style="display:block;text-decoration:none;color:${c.ink};background:#F5E6EE;border-radius:16px;padding:14px 8px;text-align:center"><img src="${escapeHtml(x.imageUrl)}" alt="${escapeHtml(x.title)}" width="100" style="display:block;margin:0 auto 10px;width:100px;height:auto;border-radius:6px;border:0"><span style="display:block;font-family:${c.heading};font-size:18px;font-weight:700;color:${c.ink}">${escapeHtml(x.title)}</span><span style="display:block;margin-top:4px;font-family:${c.body};font-size:13px;line-height:1.4;color:${c.soft}">${escapeHtml(x.text)}</span><span style="display:block;margin-top:8px;font-family:${c.body};font-size:13px;font-weight:700;color:${c.accent}">${escapeHtml(x.cta)}</span></a></td>`;
  const rows: string[] = [];
  for (let i = 0; i < f.cards.length; i += 2) rows.push(`<tr>${f.cards.slice(i, i + 2).map(cell).join("")}</tr>`);
  return `<tr><td class="px" align="center" style="padding:26px 28px 8px;border-top:1px solid ${c.line}">
<div style="font-family:${c.heading};font-size:24px;font-weight:700;color:${c.ink}">${escapeHtml(f.footerTitle)}</div>
<div style="margin-top:4px;font-family:${c.body};font-size:14px;color:${c.soft}">${escapeHtml(f.footerText)}</div>
</td></tr>
<tr><td style="padding:8px 14px 14px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${rows.join("")}</table></td></tr>`;
}

/// El correo, armado como los de Nail Fest y MEU Pulso: tablas y estilos en línea (para que lo lea cualquier
/// aplicación de correo), una franja de color con la marca arriba, la tarjeta con foto, título y texto, el
/// botón, los productos y el pie con el enlace de baja. Solo modo claro.
export function marketingHtml(e: MarketingEmail): string {
  const base = e.palette ?? NEUTRAL;
  const c: EmailPalette = e.accent && !e.palette ? { ...base, accent: e.accent, button: e.accent } : base;
  const rows: string[] = [];
  for (let i = 0; i < e.products.length; i += 2) rows.push(`<tr>${e.products.slice(i, i + 2).map((p) => productCard(p, c)).join("")}</tr>`);
  const mark = e.logoUrl
    ? `<img src="${escapeHtml(e.logoUrl)}" alt="${escapeHtml(e.brandName)}" style="display:block;margin:0 auto;max-height:56px;max-width:220px;border:0">`
    : `<div style="font-family:${c.heading};font-size:24px;font-weight:700;color:${c.barText};letter-spacing:0.02em">${escapeHtml(e.brandName)}</div>`;
  const paragraphs = e.copy.intro.split(/\n{2,}/).map((para) => `<p style="margin:0 0 16px">${escapeHtml(para.trim()).replace(/\n/g, "<br>")}</p>`).join("\n");
  const fill = "&#847;&zwnj;&nbsp;".repeat(40);
  return `<!doctype html>
<html lang="es"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(e.copy.subject)}</title>
${c.fontsHref ? `<link href="${c.fontsHref}" rel="stylesheet">` : ""}
<style>body{margin:0;padding:0;background:${c.page};-webkit-text-size-adjust:100%}a{color:inherit}@media (max-width:620px){.px{padding-left:20px!important;padding-right:20px!important}.col{display:block!important;width:100%!important}}</style>
</head>
<body style="margin:0;padding:0;background:${c.page}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${c.page}">${escapeHtml(e.copy.preheader)}${fill}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${c.page};border-collapse:separate"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:${c.card};border-radius:20px;overflow:hidden;border-collapse:separate">
${e.frame ? frameHeader(e, e.frame, c) : `<tr><td align="center" style="background:${c.bar};padding:22px 24px">${mark}</td></tr>`}
${e.imageUrl ? `<tr><td style="padding:0"><img src="${escapeHtml(e.imageUrl)}" alt="" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>` : ""}
<tr><td class="px" style="padding:30px 36px 8px;font-family:${c.body};font-size:16px;line-height:1.6;color:${c.ink}">
<h1 style="margin:0 0 14px;font-family:${c.heading};font-size:28px;line-height:1.2;font-weight:700;color:${c.ink}">${escapeHtml(e.copy.title)}</h1>
${paragraphs}
</td></tr>
${rows.length ? `<tr><td class="px" style="padding:0 28px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${rows.join("")}</table></td></tr>` : ""}
<tr><td align="center" class="px" style="padding:18px 36px 34px"><a href="${escapeHtml(e.ctaUrl)}" style="display:inline-block;background:${c.button};color:${c.buttonText};text-decoration:none;padding:15px 30px;border-radius:14px;font-family:${c.body};font-size:16px;font-weight:700">${escapeHtml(e.copy.cta)}</a></td></tr>
${e.frame ? frameFooter(e.frame, c) : ""}
<tr><td class="px" align="center" style="padding:18px 32px 26px;border-top:1px solid ${c.line};font-family:${c.body};font-size:12px;line-height:1.6;color:${c.soft}">Recibes este correo porque dejaste tu correo en ${escapeHtml(e.brandName)}.<br><a href="${escapeHtml(e.unsubscribeUrl)}" style="color:${c.soft}">Darme de baja</a></td></tr>
</table>
</td></tr></table>
</body></html>`;
}

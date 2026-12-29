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

function productCard(p: EmailProduct): string {
  const img = p.imageUrl ? `<img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" width="120" style="display:block;width:120px;height:auto;border-radius:4px">` : "";
  const was = p.compareAtPrice && p.compareAtPrice > p.price ? ` <span style="color:#888;text-decoration:line-through">${cop(p.compareAtPrice)}</span>` : "";
  return `<td style="padding:8px;vertical-align:top;width:50%"><a href="${escapeHtml(p.url)}" style="text-decoration:none;color:inherit">${img}<div style="margin-top:6px;font-size:13px;font-weight:bold">${escapeHtml(p.name)}</div><div style="font-size:13px">${cop(p.price)}${was}</div></a></td>`;
}

export type MarketingEmail = {
  brandName: string;
  logoUrl: string | null;
  copy: MarketingCopy;
  products: EmailProduct[];
  ctaUrl: string;
  unsubscribeUrl: string;
  accent?: string;
  /// Foto grande opcional arriba del título (difusiones).
  imageUrl?: string | null;
};

export function marketingHtml(e: MarketingEmail): string {
  const accent = e.accent ?? "#4D5A1F";
  const rows: string[] = [];
  for (let i = 0; i < e.products.length; i += 2) rows.push(`<tr>${e.products.slice(i, i + 2).map(productCard).join("")}</tr>`);
  const header = e.logoUrl ? `<img src="${escapeHtml(e.logoUrl)}" alt="${escapeHtml(e.brandName)}" style="max-height:56px;max-width:200px">` : `<strong style="font-size:18px">${escapeHtml(e.brandName)}</strong>`;
  return `<div style="font-family:Arial,Helvetica,sans-serif;color:#222;max-width:560px;margin:0 auto">
<span style="display:none;max-height:0;overflow:hidden">${escapeHtml(e.copy.preheader)}</span>
<div style="text-align:center;padding:24px 0;border-bottom:1px solid #eee">${header}</div>
<div style="padding:24px 8px;font-size:15px;line-height:1.55">
${e.imageUrl ? `<p style="margin:0 0 16px"><img src="${escapeHtml(e.imageUrl)}" alt="" width="544" style="width:100%;max-width:544px;height:auto;border-radius:8px;display:block"></p>` : ""}
<h1 style="font-size:22px;margin:0 0 12px;color:${accent}">${escapeHtml(e.copy.title)}</h1>
${e.copy.intro.split(/\n{2,}/).map((para) => `<p style="margin:0 0 16px">${escapeHtml(para.trim()).replace(/\n/g, "<br>")}</p>`).join("\n")}
${rows.length ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows.join("")}</table>` : ""}
<p style="text-align:center;margin:28px 0"><a href="${escapeHtml(e.ctaUrl)}" style="background:${accent};color:#fff;text-decoration:none;padding:12px 26px;border-radius:999px;font-weight:bold;display:inline-block">${escapeHtml(e.copy.cta)}</a></p>
</div>
<div style="border-top:1px solid #eee;padding:16px 8px;font-size:11px;color:#888;text-align:center">Recibes este correo porque dejaste tu correo en ${escapeHtml(e.brandName)}. <a href="${escapeHtml(e.unsubscribeUrl)}" style="color:#888">Darme de baja</a></div>
</div>`;
}

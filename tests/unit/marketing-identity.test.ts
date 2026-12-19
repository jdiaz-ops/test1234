import { describe, expect, it } from "vitest";
import { identityCookieValue, readIdentityCookie, unsubscribeToken, verifyUnsubscribeToken } from "@/lib/marketing-identity";
import { copyFor, marketingHtml } from "@/lib/marketing-email";

describe("identidad de marketing", () => {
  it("la cookie firmada devuelve el correo y no sirve en otra tienda ni alterada", () => {
    const value = identityCookieValue("brand1", "Ana@Correo.com");
    expect(readIdentityCookie("brand1", value)).toBe("ana@correo.com");
    expect(readIdentityCookie("brand2", value)).toBeNull();
    const [enc, sig] = value.split(".");
    const forged = `${Buffer.from("otra@correo.com").toString("base64url")}.${sig}`;
    expect(readIdentityCookie("brand1", forged)).toBeNull();
    expect(readIdentityCookie("brand1", `${enc}.malo`)).toBeNull();
    expect(readIdentityCookie("brand1", undefined)).toBeNull();
  });
  it("el enlace de baja solo vale para ese correo", () => {
    const t = unsubscribeToken("brand1", "ana@correo.com");
    expect(verifyUnsubscribeToken("brand1", "ANA@correo.com", t)).toBe(true);
    expect(verifyUnsubscribeToken("brand1", "otra@correo.com", t)).toBe(false);
    expect(verifyUnsubscribeToken("brand2", "ana@correo.com", t)).toBe(false);
  });
});

describe("plantillas de marketing", () => {
  it("La Palmera Viajera habla en primera persona y nunca dice que dibuja ni usa palabras vetadas", () => {
    const flows = ["bienvenida", "carrito-abandonado", "miro-y-no-compro", "compra-sugerencia", "recompra", "resena", "mayoristas"] as const;
    for (const flow of flows) {
      const c = copyFor(flow, { brandName: "La Palmera Viajera", palmera: true, firstName: "Ana", code: "PRIMERA10", freeShippingFrom: 120000, topic: "Vírgenes de Colombia" });
      const text = JSON.stringify(c);
      expect(text).not.toMatch(/dibuj|ilustr|escond|\b[Kk]its?\b|\b[Pp]acks?\b|curada|exclusiva|premium|influencer/i);
      expect(c.subject.length).toBeGreaterThan(5);
    }
    expect(copyFor("bienvenida", { brandName: "X", palmera: true, code: "PRIMERA10", freeShippingFrom: 120000 }).intro).toContain("PRIMERA10");
    expect(copyFor("bienvenida", { brandName: "X", palmera: true, freeShippingFrom: 120000 }).intro).toContain("$120.000");
  });
  it("el HTML escapa los textos y trae el enlace de baja y los productos", () => {
    const html = marketingHtml({
      brandName: "La <Palmera>", logoUrl: null, ctaUrl: "https://t.test/x", unsubscribeUrl: "https://t.test/baja?e=a&t=b",
      copy: { subject: "s", preheader: "p", title: "T", intro: "I <b>", cta: "Ir" },
      products: [{ name: "Postal <1>", url: "https://t.test/p1", imageUrl: "https://img.test/1.png", price: 6000 }, { name: "Serie", url: "https://t.test/s", imageUrl: null, price: 30000, compareAtPrice: 36000 }],
    });
    expect(html).toContain("La &lt;Palmera&gt;");
    expect(html).toContain("I &lt;b&gt;");
    expect(html).toContain("Darme de baja");
    expect(html).toContain("$6.000");
    expect(html).toContain("$36.000");
    expect(html).not.toContain("<Palmera>");
  });
});

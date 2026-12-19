import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { HeroSlides } from "@/components/storefront/hero-slides";

const render = (slides: Parameters<typeof HeroSlides>[0]["slides"]) =>
  renderToStaticMarkup(createElement(HeroSlides, { background: "#F5EDDA", textColor: "#4D5A1F", slides }));

describe("carrusel de portada", () => {
  it("pone el título, el texto y el botón en HTML debajo de cada imagen, con contador y puntos", () => {
    const html = render([
      { imageUrl: "/a.webp", title: "Vírgenes de Colombia", text: "Seis advocaciones", buttonText: "Ver la colección", href: "/coleccion/virgenes-de-colombia" },
      { imageUrl: "/b.webp", title: "Kits de 6 postales", text: "", buttonText: "Ver los kits", href: "/coleccion/kits-de-6" },
    ]);
    expect(html).toContain("Vírgenes de Colombia");
    expect(html).toContain('href="/coleccion/virgenes-de-colombia"');
    expect(html).toContain("1 / 2");
    expect(html.match(/aria-label="Ir a la imagen/g)).toHaveLength(2);
    expect(html).toContain("aspect-[4/5]");
  });
  it("una diapositiva sin título, texto ni botón es un banner 16:9 que entero es el link", () => {
    const html = render([
      { imageUrl: "/a.webp", title: "Kits de 6 postales", text: "", buttonText: "", href: "/coleccion/kits-de-6" },
      { imageUrl: "/b.webp", title: "Santa Marta Clásica", text: "", buttonText: "", href: null },
    ]);
    expect(html).toContain("aspect-[16/9]");
    expect(html).not.toContain("aspect-[4/5]");
    expect(html).toContain("max-w-[1440px]");
    expect(html).toContain('href="/coleccion/kits-de-6"');
    expect(html).not.toContain("<h2");
    expect(html).toContain('alt="Kits de 6 postales"');
    expect(html).toContain("Banner siguiente");
    expect(html).not.toContain("1 / 2");
  });
  it("sin imágenes no pinta nada", () => {
    expect(render([])).toBe("");
  });
});

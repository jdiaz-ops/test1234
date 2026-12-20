import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StoreImage } from "@/components/storefront/store-image";

describe("foto de la vitrina", () => {
  it("las de Vercel Blob van por el optimizador de Next (con respaldo en el navegador)", () => {
    const html = renderToStaticMarkup(createElement(StoreImage, { src: "https://abc.public.blob.vercel-storage.com/marcas/x/fotos/a.webp", alt: "Postal", sizes: "50vw" }));
    expect(html).toContain("/_next/image");
    expect(html).toContain('alt="Postal"');
  });
  it("las de otros orígenes se muestran tal cual", () => {
    const html = renderToStaticMarkup(createElement(StoreImage, { src: "https://otro.example/a.png", alt: "Postal", sizes: "50vw" }));
    expect(html).toContain('src="https://otro.example/a.png"');
    expect(html).not.toContain("/_next/image");
  });
});

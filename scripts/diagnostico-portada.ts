/// Lee la portada de una tienda tal como la ve el importador (ver
/// shopify-theme.ts) y muestra qué secciones reconoce, más el HTML
/// comprimido para poder reproducir la lectura. Se corre en GitHub Actions
/// ("Diagnóstico de portada", .github/workflows/diagnostico-portada.yml)
/// porque el entorno donde se programa no tiene salida a internet. Pedido
/// el 2026-10-18: Rumi y amglow (WooCommerce) se importaron sin portada.
///
/// Uso: npx tsx scripts/diagnostico-portada.ts https://tienda.com [productos]
/// Con "productos" baja el catálogo (products.json / Store API) en vez de
/// la portada; con "url" solo muestra lo que responde esa dirección; con
/// "esquema", lo que recibe la IA para copiar la portada.
import { gzipSync } from "node:zlib";
import { parseShopifyStorefront } from "@/lib/shopify-theme";
import { readShopifyStorefront } from "@/server/services/shopify-store-reader";
import { dibujoArriba, quitarTituloSurtido } from "@/lib/retoque-titulo";

const MARKERS: Record<string, RegExp> = {
  main: /<main\b/gi,
  elementor: /elementor-widget/gi,
  "elementor-section": /elementor-top-section|e-con\b/gi,
  woocommerce: /woocommerce/gi,
  "ul.products": /<ul\b[^>]*class=["'][^"']*\bproducts\b/gi,
  swiper: /swiper/gi,
  revslider: /rev_slider|rs-slide/gi,
  slick: /slick-/gi,
  owl: /owl-carousel/gi,
  smartslider: /n2-ss-/gi,
  "wp-block": /wp-block-/gi,
  divi: /et_pb_/gi,
  flatsome: /\bux-|flatsome/gi,
  wpbakery: /vc_row/gi,
  "links a categoría": /href=["'][^"']*(?:product-category|categoria-producto|\/categoria\/|\/collections\/)/gi,
  "links a producto": /href=["'][^"']*\/(?:product|producto|products|productos)\//gi,
  iframes: /<iframe\b/gi,
  "imágenes": /<img\b/gi,
  "fondos css": /background(?:-image)?\s*:\s*url\(/gi,
};

const headers = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml,application/json",
  "accept-language": "es-CO,es;q=0.9",
};

/// Un dominio pelado que no responde se prueba con "www." adelante.
async function fetchWithWww(url: string) {
  return fetch(url, { redirect: "follow", headers }).catch(async (err) => {
    const parsed = new URL(url);
    if (/^www\./i.test(parsed.hostname)) throw err;
    parsed.hostname = `www.${parsed.hostname}`;
    console.log(`Sin respuesta en ${url}; probando ${parsed.href}`);
    return fetch(parsed.href, { redirect: "follow", headers });
  });
}

function printGzip(label: string, data: unknown) {
  console.log(`---- ${label} gzip base64 ----`);
  const b64 = gzipSync(Buffer.from(typeof data === "string" ? data : JSON.stringify(data), "utf8")).toString("base64");
  for (let i = 0; i < b64.length; i += 4000) console.log(b64.slice(i, i + 4000));
}

async function getJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetchWithWww(url);
    if (!res.ok) return null;
    const text = await res.text();
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/// Modo "productos": baja el catálogo tal como lo publica la tienda
/// (products.json en Shopify, la Store API en WooCommerce) con lo justo
/// para estudiar su estructura — nombres, variantes, categorías,
/// descripciones, fotos, inventario. Pedido el 2026-10-18 para ver cómo
/// están armadas Rumi y amglow antes de diseñar las herramientas de
/// catálogo.
async function diagnoseProducts(url: string) {
  const origin = new URL(url).origin;
  const shopify = (await getJson(`${origin}/products.json?limit=250&page=1`)) as { products?: unknown[] } | null;
  if (shopify?.products) {
    console.log("Plataforma: Shopify");
    type P = {
      id: number; handle: string; title: string; product_type: string; tags: string[]; vendor: string;
      body_html: string; options: { name: string; values: string[] }[];
      variants: { id: number; title: string; price: string; compare_at_price: string | null; available: boolean; grams: number; sku: string; featured_image?: unknown }[];
      images: unknown[];
    };
    const products: P[] = [];
    for (let page = 1; page <= 8; page++) {
      const data = (page === 1 ? shopify : await getJson(`${origin}/products.json?limit=250&page=${page}`)) as { products?: P[] } | null;
      const batch = data?.products ?? [];
      products.push(...batch);
      if (batch.length < 250) break;
    }
    console.log(`Productos: ${products.length}`);
    const collections = ((await getJson(`${origin}/collections.json?limit=250`)) as { collections?: { handle: string; title: string; products_count: number }[] } | null)?.collections ?? [];
    console.log(`Colecciones: ${collections.length}`);
    const members: Record<string, string[]> = {};
    for (const c of collections.slice(0, 60)) {
      const data = (await getJson(`${origin}/collections/${c.handle}/products.json?limit=250`)) as { products?: { handle: string }[] } | null;
      members[c.handle] = (data?.products ?? []).map((p) => p.handle);
    }
    for (const p of products) {
      const avail = p.variants.filter((v) => v.available).length;
      const prices = p.variants.map((v) => Number(v.price));
      console.log(
        `· ${p.title} | tipo=${p.product_type || "-"} | tags=${(p.tags ?? []).join(",") || "-"} | opciones=${p.options.map((o) => `${o.name}(${o.values.length})`).join(" ") || "-"} | variantes=${p.variants.length} disp=${avail} | $${Math.min(...prices)}-${Math.max(...prices)} | fotos=${p.images.length} | desc=${(p.body_html ?? "").replace(/<[^>]+>/g, " ").trim().length}`,
      );
    }
    printGzip("catálogo", {
      platform: "shopify",
      products: products.map((p) => ({
        handle: p.handle, title: p.title, type: p.product_type, tags: p.tags, vendor: p.vendor,
        options: p.options, images: p.images.length,
        description: (p.body_html ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400),
        variants: p.variants.map((v) => ({ title: v.title, price: v.price, compareAt: v.compare_at_price, available: v.available, grams: v.grams, sku: v.sku, image: Boolean(v.featured_image) })),
      })),
      collections: collections.map((c) => ({ handle: c.handle, title: c.title, count: c.products_count, products: members[c.handle] ?? null })),
    });
    return;
  }
  type W = {
    id: number; name: string; slug: string; type: string; description: string; short_description: string;
    categories: { id: number; name: string; slug: string }[]; tags: { name: string }[];
    images: unknown[]; variations: unknown[]; is_in_stock: boolean; is_purchasable: boolean;
    prices: { price: string; regular_price: string; sale_price: string; currency_code: string };
    attributes: { name: string; terms: { name: string }[] }[];
  };
  const first = (await getJson(`${origin}/wp-json/wc/store/v1/products?per_page=100&page=1`)) as W[] | null;
  if (!Array.isArray(first)) {
    console.log("No se encontró products.json (Shopify) ni la Store API (WooCommerce).");
    return;
  }
  console.log("Plataforma: WooCommerce");
  const products: W[] = [...first];
  for (let page = 2; page <= 15 && products.length % 100 === 0 && products.length > 0; page++) {
    const batch = (await getJson(`${origin}/wp-json/wc/store/v1/products?per_page=100&page=${page}`)) as W[] | null;
    if (!Array.isArray(batch) || batch.length === 0) break;
    products.push(...batch);
  }
  console.log(`Productos: ${products.length}`);
  const categories = ((await getJson(`${origin}/wp-json/wc/store/v1/products/categories?per_page=100`)) as { id: number; name: string; slug: string; parent: number; count: number }[] | null) ?? [];
  console.log(`Categorías: ${categories.length}`);
  for (const p of products) {
    console.log(
      `· ${p.name} | tipo=${p.type} | cat=${p.categories.map((c) => c.name).join(",") || "-"} | atributos=${(p.attributes ?? []).map((a) => `${a.name}(${a.terms.length})`).join(" ") || "-"} | variaciones=${(p.variations ?? []).length} | stock=${p.is_in_stock ? "sí" : "no"} | $${p.prices?.price} | fotos=${p.images.length} | desc=${(p.description ?? "").replace(/<[^>]+>/g, " ").trim().length}/${(p.short_description ?? "").replace(/<[^>]+>/g, " ").trim().length}`,
    );
  }
  printGzip("catálogo", {
    platform: "woocommerce",
    products: products.map((p) => ({
      id: p.id, slug: p.slug, name: p.name, type: p.type,
      categories: p.categories.map((c) => c.slug), tags: (p.tags ?? []).map((t) => t.name),
      attributes: (p.attributes ?? []).map((a) => ({ name: a.name, terms: a.terms.map((t) => t.name) })),
      variations: (p.variations ?? []).length, inStock: p.is_in_stock, purchasable: p.is_purchasable,
      price: p.prices?.price, regular: p.prices?.regular_price, sale: p.prices?.sale_price, currency: p.prices?.currency_code,
      images: p.images.length,
      description: (p.description ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400),
      short: (p.short_description ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200),
    })),
    categories: categories.map((c) => ({ id: c.id, slug: c.slug, name: c.name, parent: c.parent, count: c.count })),
  });
}

async function main() {
  const url = process.argv[2];
  if (!url) {
    console.error("Falta el link de la tienda.");
    process.exit(1);
  }
  if (process.argv[3] === "productos") {
    await diagnoseProducts(url);
    console.log("---- fin ----");
    return;
  }
  if (process.argv[3] === "buscar") {
    // Modo "buscar": baja una o varias direcciones (separadas por espacios
    // o comas — por ejemplo los archivos JavaScript de una tienda) y muestra
    // solo los pedazos que coinciden con un patrón (expresión regular, en
    // PATRON), con contexto. Sirve para descubrir cómo una plataforma llama
    // a su API sin tener que leer todo el archivo.
    const pattern = new RegExp(process.env.PATRON || "apiv2|/api/|fetch\\(", "gi");
    for (const target of url.split(/[\s,]+/).filter(Boolean)) {
      const res = await fetchWithWww(target);
      const text = await res.text();
      console.log(`==== ${target} · Estado ${res.status} · ${text.length} caracteres`);
      let shown = 0;
      for (const m of text.matchAll(pattern)) {
        if (shown++ >= 150) break;
        // Una coincidencia larga (por ejemplo "query X[\s\S]{0,2000}") se
        // muestra completa; una corta, con 260 caracteres de contexto.
        const start = Math.max(0, m.index - 220);
        console.log(`@${m.index}: ${text.slice(start, m.index + Math.max(260, m[0].length + 40)).replace(/\s+/g, " ")}`);
      }
    }
    console.log("---- fin ----");
    return;
  }
  if (process.argv[3] === "escanear") {
    // Modo "escanear": corre el lector de otras tiendas (WooCommerce,
    // Tiendanube, Ecometri…) de punta a punta, igual que lo hace el
    // navegador en Duplicar tienda, y resume qué leyó.
    const { scanStore } = await import("@/server/services/other-store-reader");
    const first = await scanStore(null, { step: "detect", url });
    console.log(`Plataforma ${first.platform} · tienda "${first.storeName}" · origen ${first.origin}`);
    console.log(JSON.stringify({ storeInfo: first.storeInfo, categories: first.categories, infoPages: first.infoPages.length, warnings: first.warnings }, null, 1));
    const queue = [...first.next];
    const byHandle = new Map<string, Record<string, unknown> & { handle: string; collectionNames: string[]; description: string; hasVariants: boolean; images: string[]; price: number }>(first.products.map((p) => [p.handle, p]));
    const warnings: string[] = [];
    let steps = 0;
    let failed = 0;
    while (queue.length > 0) {
      const step = queue.shift()!;
      steps++;
      try {
        const r = await scanStore(first.origin, step);
        warnings.push(...r.warnings);
        queue.push(...r.next);
        for (const p of r.products) {
          const prev = byHandle.get(p.handle);
          if (!prev) {
            byHandle.set(p.handle, p);
            continue;
          }
          for (const name of p.collectionNames) if (!prev.collectionNames.includes(name)) prev.collectionNames.push(name);
          if (!prev.description && p.description) prev.description = p.description;
          if (!prev.hasVariants && p.hasVariants) byHandle.set(p.handle, { ...p, collectionNames: prev.collectionNames });
        }
      } catch (err) {
        failed++;
        console.log(`Paso ${JSON.stringify(step).slice(0, 160)} falló: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    const products = Array.from(byHandle.values());
    console.log(`Pasos ${steps} (fallidos ${failed}) · productos ${products.length}`);
    console.log(`Con descripción ${products.filter((p) => p.description).length} · con variantes ${products.filter((p) => p.hasVariants).length} · con foto ${products.filter((p) => p.images.length > 0).length} · con precio ${products.filter((p) => p.price > 0).length} · con colección ${products.filter((p) => p.collectionNames.length > 0).length}`);
    const perCollection = new Map<string, number>();
    for (const p of products) for (const c of p.collectionNames) perCollection.set(c, (perCollection.get(c) ?? 0) + 1);
    console.log("Por colección:", JSON.stringify(Object.fromEntries(perCollection)));
    console.log("Avisos:", JSON.stringify(Array.from(new Set(warnings))));
    console.log("Muestra:", JSON.stringify(products.slice(0, 3), null, 1).slice(0, 6000));
    console.log("---- fin ----");
    return;
  }
  if (process.argv[3] === "post") {
    // Modo "post": manda PATRON como cuerpo JSON a la dirección (por ejemplo
    // una consulta GraphQL de otra plataforma) y muestra la respuesta.
    const res = await fetch(url, {
      method: "POST",
      redirect: "follow",
      headers: { ...headers, "content-type": "application/json", accept: "application/json" },
      body: process.env.PATRON || "{}",
    });
    const text = await res.text();
    console.log(`Estado ${res.status} · ${res.headers.get("content-type") ?? "?"} · ${text.length} caracteres · URL final ${res.url}`);
    console.log(text.slice(0, 300_000));
    console.log("---- fin ----");
    return;
  }
  if (process.argv[3] === "esquema") {
    // Modo "esquema": el esquema de la portada que recibe la IA en la copia
    // fiel de Duplicar tienda (ver home-copy.ts), tal cual, y la letra que
    // quedaría. Pedido el 2026-10-19: "una copia fiel de la tienda original".
    const { buildHomeOutline } = await import("@/lib/shopify-theme");
    const { outlineForPrompt } = await import("@/lib/home-copy");
    const { readStorefrontDocument } = await import("@/server/services/shopify-store-reader");
    const doc = await readStorefrontDocument(url);
    const outline = buildHomeOutline(doc.html, doc.storeUrl, doc.css);
    const kinds = new Map<string, number>();
    for (const item of outline.items) kinds.set(item.kind, (kinds.get(item.kind) ?? 0) + 1);
    console.log(`Tienda ${doc.storeUrl} · HTML ${doc.html.length} · CSS ${doc.css.length} · elementos ${outline.items.length}${outline.truncated ? " (cortado)" : ""}`);
    console.log("Por tipo:", JSON.stringify(Object.fromEntries(kinds)));
    console.log("---- esquema ----");
    console.log(outlineForPrompt(outline));
    const { theme } = await readShopifyStorefront(url);
    console.log("---- letra y colores ----");
    console.log(JSON.stringify({ fonts: theme.fonts, colors: theme.colors }, null, 1));
    console.log("---- fin ----");
    return;
  }
  if (process.argv[3] === "galerias") {
    // Modo "galerias": ¿cada colección entera (surtido) trae en su galería la foto de cada una de sus 6 postales?
    // Lee de la tienda las colecciones enteras (página de «Colecciones enteras») y las postales sueltas (página de
    // «Todas las postales» de mayoristas), junta cada colección con sus postales (misma «Colección» y mismo «Estilo»),
    // pide la galería de la colección y mira cuáles de las 6 fotos de postal están. Imprime completas y faltantes.
    const base = new URL(url).origin;
    const [slug, dimsDe] = (process.env.PATRON || "lapalmeraviajera").split(";");
    const unesc = (t: string) => t.replace(/\\"/g, '"').replace(/\\u0026/g, "&");
    const page = async (path: string) => unesc(await (await fetchWithWww(`${base}${path}`)).text());
    const attrsOf = (raw: string) => Object.fromEntries(Array.from(raw.matchAll(/"([^"]+)":"([^"]*)"/g), (m) => [m[1], m[2]]));
    const fileOf = (u: string) => u.split("/").pop()?.split("?")[0] ?? u;
    const enteras = await page("/mayoristas/coleccion/colecciones-enteras");
    const todas = await page("/mayoristas/coleccion/todas");
    // Cada colección ocupa un pedazo de la página (hasta la siguiente): ahí está su «attributes».
    const heads = Array.from(enteras.matchAll(/"id":"(cm[a-z0-9]+)","name":"([^"]+)","slug":/g), (m) => ({ id: m[1], name: m[2], at: m.index ?? 0 }));
    const surtidos = heads.map((h, k) => {
      const chunk = enteras.slice(h.at, heads[k + 1]?.at ?? h.at + 6000);
      const a = /"attributes":\{([^{}]*)\}/.exec(chunk);
      return { id: h.id, name: h.name, attrs: attrsOf(a?.[1] ?? "") };
    });
    const unicos = new Map(surtidos.map((x) => [x.id, x]));
    const postales = Array.from(todas.matchAll(/"id":"(cm[a-z0-9]+)","slug":"[^"]*","name":"([^"]+)","imageUrl":"([^"]*)","images":\[[^\]]*\],"stock":[^,]*,"attributes":\{([^{}]*)\}/g), (m) => ({ id: m[1], name: m[2], img: m[3], attrs: attrsOf(m[4]) }));
    console.log(`Colecciones enteras: ${unicos.size} · postales sueltas leídas: ${postales.length}`);
    const resumen = { ok: 0, falta: 0, sinPostales: 0 };
    const out: string[] = [];
    const lista = [...unicos.values()];
    let next = 0;
    async function worker() {
      while (next < lista.length) {
        const sx = lista[next++];
        const col = sx.attrs["Colección"];
        const est = sx.attrs["Estilo"];
        const suyas = postales.filter((p) => col && p.attrs["Colección"] === col && p.attrs["Estilo"] === est);
        const r = await fetch(`${base}/api/tienda/${slug}/fotos?id=${sx.id}`);
        const { images = [] } = (await r.json()) as { images?: string[] };
        // Cada foto de la galería se compara con las 6 postales por parecido visual (la postal aparece sola, enmarcada
        // sobre el fondo): se recorta lo que no es fondo y se compara en pequeño. Las fotos con varias postales no coinciden.
        const huella = async (buf: Buffer, recortar: boolean): Promise<Float32Array> => {
          const sharp = (await import("sharp")).default;
          let img = sharp(buf).removeAlpha();
          if (recortar) {
            const { data, info } = await img.clone().raw().toBuffer({ resolveWithObject: true });
            const bg = [data[0], data[1], data[2]];
            let x0 = info.width, x1 = 0, y0 = info.height, y1 = 0;
            for (let y = 0; y < info.height; y += 2) for (let x = 0; x < info.width; x += 2) {
              const i = (y * info.width + x) * info.channels;
              if (Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]) > 45) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
            }
            if (x1 > x0 && y1 > y0) img = sharp(buf).removeAlpha().extract({ left: x0, top: y0, width: Math.min(info.width - x0, x1 - x0), height: Math.min(info.height - y0, y1 - y0) });
          }
          const g = await img.resize(24, 36, { fit: "fill" }).greyscale().raw().toBuffer();
          const f = Float32Array.from(g);
          const mean = f.reduce((t, v) => t + v, 0) / f.length;
          const sd = Math.sqrt(f.reduce((t, v) => t + (v - mean) ** 2, 0) / f.length) || 1;
          return f.map((v) => (v - mean) / sd);
        };
        const corr = (a: Float32Array, b: Float32Array) => a.reduce((t, v, i) => t + v * b[i], 0) / a.length;
        const galeria = await Promise.all(images.map(async (u) => huella(Buffer.from(await (await fetch(u)).arrayBuffer()), true)));
        const dePostal = await Promise.all(suyas.map(async (p) => huella(Buffer.from(await (await fetch(p.img)).arrayBuffer()), false)));
        const faltan = suyas.filter((_, k) => !galeria.some((gf) => corr(gf, dePostal[k]) > (Number(process.env.UMBRAL) || 0.8)));
        if (dimsDe && sx.name.includes(dimsDe)) out.push(`CORR | ${sx.name} | ${suyas.map((p, k) => `${p.name.replace(/^Postal /, "").slice(0, 14)}=${Math.max(...galeria.map((gf) => corr(gf, dePostal[k]))).toFixed(2)}`).join(" ")}`);
        if (suyas.length === 0) { resumen.sinPostales++; out.push(`SIN POSTALES | ${images.length} fotos | ${sx.name} | (no encontré sus postales: Colección=${col ?? "?"})`); continue; }
        if (faltan.length === 0 && suyas.length >= 6) { resumen.ok++; out.push(`OK | ${suyas.length}/${suyas.length} | ${images.length} fotos | ${sx.name}`); }
        else { resumen.falta++; out.push(`FALTA | ${suyas.length - faltan.length}/${suyas.length} postales en la galería | ${images.length} fotos | ${sx.name} | faltan: ${faltan.map((p) => p.name.replace(/^Postal /, "")).join("; ")}`); }
      }
    }
    await Promise.all(Array.from({ length: 6 }, () => worker()));
    out.sort();
    for (const l of out) console.log(l);
    console.log(`RESUMEN: ${resumen.ok} completas · ${resumen.falta} con fotos faltantes · ${resumen.sinPostales} sin poder cruzar, de ${lista.length}`);
    console.log("---- fin ----");
    return;
  }
  if (process.argv[3] === "retoque") {
    // Modo "retoque": en la página de un producto, prueba el borrado del título de «Surtido Starter» en cada foto
    // (sin guardar nada) y dibuja la parte de arriba antes y después, para revisarlo sin ver la foto.
    const res0 = await fetchWithWww(url);
    const html = await res0.text();
    // Con PATRON (una expresión con un grupo que captura la dirección) solo se miran esas fotos.
    const only = process.env.PATRON ? Array.from(html.matchAll(new RegExp(process.env.PATRON, "gi")), (m) => m[1]).filter(Boolean) : null;
    const urls = only ? Array.from(new Set(only)) : Array.from(new Set((html.match(/https:\/\/[a-z0-9.-]+\/[^"'\s)\\]*?marcas\/[^"'\s)\\]+\.(?:webp|png|jpe?g)/gi) ?? [])));
    console.log(`Fotos en la página: ${urls.length} (estado ${res0.status}, ${html.length} caracteres)`);
    for (const u of urls) {
      const res = await fetch(u);
      if (!res.ok) { console.log(`✗ ${u} → ${res.status}`); continue; }
      const buffer = Buffer.from(await res.arrayBuffer());
      const result = await quitarTituloSurtido(buffer);
      if (!result.ok) {
        console.log(`· sin tocar (${result.motivo}): ${u}`);
        // Con PATRON (fotos concretas) se dibuja también la parte de arriba de las rechazadas, las primeras de cada motivo.
        if (only) {
          const seen = (globalThis as { __motivos?: Record<string, number> }).__motivos ?? ((globalThis as { __motivos?: Record<string, number> }).__motivos = {});
          seen[result.motivo] = (seen[result.motivo] ?? 0) + 1;
          if (seen[result.motivo] <= 2) console.log("DIBUJO\n" + (await dibujoArriba(buffer)));
        }
        continue;
      }
      console.log(`✔ se pintaría: ${u}\n  ${result.width}×${result.height} · postales desde y=${result.artStart} · bandas ${result.bandas.map((b) => `${b.y0}-${b.y1}`).join(", ")}`);
      console.log("ANTES\n" + (await dibujoArriba(buffer)));
      console.log("DESPUÉS\n" + (await dibujoArriba(result.buffer)));
    }
    console.log("---- fin ----");
    return;
  }
  if (process.argv[3] === "url") {
    // Modo "url": muestra lo que responde una dirección cualquiera (por
    // ejemplo /api/salud de la plataforma), sin interpretar nada.
    const res = await fetchWithWww(url);
    const text = await res.text();
    console.log(`Estado ${res.status} · ${res.headers.get("content-type") ?? "?"} · ${text.length} caracteres · URL final ${res.url}`);
    // El catálogo de Meta (RSS) pasa de 300 000 caracteres con 160 productos: se resume
    // una línea por producto (id, título, disponibilidad, foto, fotos extra) para no cortarlo.
    if (/<rss\b/.test(text) && /<item>/.test(text)) {
      const items = text.match(/<item>[\s\S]*?<\/item>/g) ?? [];
      const tag = (item: string, name: string) => item.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1].trim() ?? "";
      console.log(`Productos en el catálogo: ${items.length}`);
      for (const item of items) {
        const image = tag(item, "g:image_link");
        const extra = (item.match(/<g:additional_image_link>/g) ?? []).length;
        console.log(`ITEM|${tag(item, "g:id")}|${tag(item, "g:title")}|${tag(item, "g:availability")}|${/vercel-storage/.test(image) ? "blob" : /\.r2\.dev/.test(image) ? "r2" : /githubusercontent/.test(image) ? "github" : /drive\.google/.test(image) ? "drive" : "externa"}|${extra}|${tag(item, "g:price")}`);
      }
      // Fotos que no están en R2 (o que no responden): una línea por foto, para encontrar las rotas.
      const hostOf = (u: string) => (/vercel-storage/.test(u) ? "blob" : /\.r2\.dev/.test(u) ? "r2" : /githubusercontent/.test(u) ? "github" : /drive\.google/.test(u) ? "drive" : "externa");
      let checked = 0;
      for (const item of items) {
        const all = [tag(item, "g:image_link"), ...(item.match(/<g:additional_image_link>([\s\S]*?)<\/g:additional_image_link>/g) ?? []).map((m) => m.replace(/<\/?g:additional_image_link>/g, "").trim())].filter(Boolean).map((u) => u.replace(/&amp;/g, "&"));
        const title = tag(item, "g:title");
        const watch = /Santa Marta Cl/.test(title) && /Serie de 6/.test(title);
        for (const [i, u] of all.entries()) {
          const host = hostOf(u);
          if (host === "r2" && !watch) continue;
          if (checked++ > 400) break;
          let status = "?";
          try {
            const r = await fetch(u, { method: "GET", headers: { Range: "bytes=0-64" }, signal: AbortSignal.timeout(8000) });
            status = `${r.status} ${r.headers.get("content-type") ?? ""}`;
          } catch (err) {
            status = `error ${(err as Error).message}`;
          }
          console.log(`IMG|${title}|${i}|${host}|${status}|${u}`);
        }
      }
      console.log("---- fin ----");
      return;
    }
    // Completo (hasta 300 000 caracteres) para poder estudiar el HTML de
    // una vitrina de Marcolini desde afuera.
    console.log(text.slice(0, 300_000));
    console.log("---- fin ----");
    return;
  }
  const res = await fetchWithWww(url);
  const html = await res.text();
  console.log(`Estado ${res.status} · ${html.length} caracteres · URL final ${res.url}`);
  console.log("---- marcadores ----");
  for (const [name, re] of Object.entries(MARKERS)) console.log(`${name}: ${(html.match(re) ?? []).length}`);

  // Tal como lo lee el importador (baja también las hojas de estilo que
  // hagan falta para colores, letra y fotos de sliders).
  const { theme } = await readShopifyStorefront(url);
  console.log("---- tema ----");
  console.log(JSON.stringify({ storeName: theme.storeName, logoUrl: theme.logoUrl, colors: theme.colors, fonts: theme.fonts, menu: theme.menu, announcements: theme.announcements }, null, 1));
  console.log("---- secciones (como las lee el importador) ----");
  console.log(JSON.stringify(theme.homeSections, null, 1));
  console.log("---- secciones (solo con el HTML, sin hojas de estilo) ----");
  console.log(JSON.stringify(parseShopifyStorefront(html, res.url).homeSections, null, 1));

  printGzip("HTML", html);
  console.log("---- fin ----");
}

main().catch((err) => {
  console.error("Falló la lectura:", err);
  process.exit(1);
});

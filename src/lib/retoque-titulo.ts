import sharp from "sharp";

/// Quita el título de arriba («Surtido Starter») de las fotos de los surtidos mayoristas, sin tocar nada más
/// (pedido del 2026-12-22). La foto es un fondo liso con letras arriba y, abajo, las 6 postales: se buscan las filas
/// donde hay letras (poca tinta) antes de que empiecen las postales (mucha tinta) y se pintan con el color del fondo
/// de esa misma fila. Si la foto no tiene esa forma (una foto de ambiente, por ejemplo), no se toca.

export type Banda = { y0: number; y1: number };
export type Retoque =
  | { ok: true; buffer: Buffer; bandas: Banda[]; width: number; height: number; artStart: number }
  | { ok: false; motivo: string };

const TINTA = 40; // distancia de color con el fondo para contar un píxel como «tinta»
const CENTRO = [0.08, 0.92] as const; // columnas donde se mide la tinta de cada fila
const BORDE = [0.012, 0.04] as const; // franja del borde izquierdo con el color de fondo
const PINTAR = [0.05, 0.95] as const; // columnas que se pintan
/// El título de la plantilla vive arriba (hasta ~13 % de la altura, con su segunda línea) y las postales empiezan más abajo. Una postal clara
/// (cielo, papel) no se distingue por su tinta, así que no se mira más abajo de este tope.
const TECHO = 0.1355;

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

export function analizarTitulo(data: Buffer, width: number, height: number, channels: number): { bandas: Banda[]; artStart: number; fondo: (y: number) => [number, number, number] } | { motivo: string } {
  const px = (x: number, y: number): [number, number, number] => {
    const i = (y * width + x) * channels;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const bx0 = Math.floor(width * BORDE[0]);
  const bx1 = Math.max(bx0 + 1, Math.floor(width * BORDE[1]));
  // Color de fondo de una fila: mediana de la franja del borde izquierdo.
  const fondoCache = new Map<number, [number, number, number]>();
  const fondo = (y: number): [number, number, number] => {
    const cached = fondoCache.get(y);
    if (cached) return cached;
    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];
    for (let x = bx0; x < bx1; x++) {
      const [r, g, b] = px(x, y);
      rs.push(r);
      gs.push(g);
      bs.push(b);
    }
    const color: [number, number, number] = [median(rs), median(gs), median(bs)];
    fondoCache.set(y, color);
    return color;
  };

  const limite = Math.floor(height * 0.4);
  const cx0 = Math.floor(width * CENTRO[0]);
  const cx1 = Math.floor(width * CENTRO[1]);
  const ratio: number[] = [];
  let bordeSucio = 0;
  for (let y = 0; y < limite; y++) {
    const [fr, fg, fb] = fondo(y);
    let tinta = 0;
    for (let x = cx0; x < cx1; x++) {
      const [r, g, b] = px(x, y);
      if (Math.hypot(r - fr, g - fg, b - fb) > TINTA) tinta++;
    }
    ratio.push(tinta / (cx1 - cx0));
    // El borde izquierdo tiene que ser liso: si no, no es esta plantilla.
    for (let x = bx0; x < bx1; x++) {
      const [r, g, b] = px(x, y);
      if (Math.hypot(r - fr, g - fg, b - fb) > 18) bordeSucio++;
    }
  }
  if (bordeSucio / (limite * (bx1 - bx0)) > 0.03) return { motivo: "el fondo de arriba no es liso" };

  // Dónde empiezan las postales: primera fila con mucha tinta que se mantiene por el 2 % de la altura.
  const sostener = Math.max(3, Math.floor(height * 0.02));
  let artStart = -1; // dónde acaban las letras: donde empiezan las postales o, si no se ven, el tope de la zona del título
  for (let y = 0; y < limite - sostener; y++) {
    let todas = true;
    for (let k = 0; k < sostener; k++) if (ratio[y + k] < 0.45) { todas = false; break; }
    if (todas) { artStart = y; break; }
  }
  // Sin postales «llenas» a la vista (o muy abajo): solo se mira la zona del título.
  const techo = Math.floor(height * TECHO);
  if (artStart < 0 || artStart > techo) artStart = techo;

  // Filas con letras: algo de tinta pero poca, antes de las postales.
  const hayLetras = (y: number) => ratio[y] >= 0.002 && ratio[y] < 0.45;
  const bandas: Banda[] = [];
  const pad = Math.max(2, Math.round(height * 0.006));
  const hueco = Math.max(3, Math.round(height * 0.012));
  let actual: Banda | null = null;
  let ultima = -1;
  for (let y = 0; y < artStart; y++) {
    if (!hayLetras(y)) continue;
    if (actual && y - ultima <= hueco) actual.y1 = y;
    else {
      if (actual) bandas.push(actual);
      actual = { y0: y, y1: y };
    }
    ultima = y;
  }
  if (actual) bandas.push(actual);
  // Una franja finita pegada a las postales es su borde o su sombra, no letras: se deja intacta.
  for (let i = bandas.length - 1; i >= 0; i--) {
    if (bandas[i].y1 >= artStart - height * 0.02 && bandas[i].y1 - bandas[i].y0 < height * 0.015) bandas.splice(i, 1);
  }
  if (bandas.length === 0) return { motivo: "no hay letras arriba" };
  // Se ensancha un poco para cubrir el borde suave de las letras, sin tocar las postales.
  for (const b of bandas) {
    b.y0 = Math.max(0, b.y0 - pad);
    b.y1 = Math.min(artStart - 2, b.y1 + pad);
  }
  const pintado = bandas.reduce((s, b) => s + (b.y1 - b.y0 + 1), 0);
  if (pintado > height * 0.25) return { motivo: "la zona de letras es demasiado grande" };
  // Solo el título (la primera franja) puede ser grande; una franja ancha más abajo se parece más a una postal
  // que a un renglón de letras, y ahí es mejor no tocar nada.
  if (bandas.slice(1).some((b) => b.y1 - b.y0 > height * 0.05)) return { motivo: "hay una franja ancha que no parece texto" };
  if (bandas.some((b) => b.y1 <= b.y0)) return { motivo: "las letras quedan pegadas a las postales" };
  return { bandas, artStart, fondo };
}

/// Devuelve la foto sin el título (WebP de alta calidad), o por qué no se tocó.
export async function quitarTituloSurtido(input: Buffer): Promise<Retoque> {
  const { data, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const result = analizarTitulo(data, width, height, channels);
  if ("motivo" in result) return { ok: false, motivo: result.motivo };
  const out = Buffer.from(data);
  const x0 = Math.floor(width * PINTAR[0]);
  const x1 = Math.floor(width * PINTAR[1]);
  for (const b of result.bandas) {
    for (let y = b.y0; y <= b.y1; y++) {
      const [r, g, bl] = result.fondo(y);
      for (let x = x0; x < x1; x++) {
        const i = (y * width + x) * channels;
        out[i] = r;
        out[i + 1] = g;
        out[i + 2] = bl;
      }
    }
  }
  const buffer = await sharp(out, { raw: { width, height, channels } }).webp({ quality: 95, effort: 4 }).toBuffer();
  return { ok: true, buffer, bandas: result.bandas, width, height, artStart: result.artStart };
}

/// Un dibujo en letras de la parte de arriba de la foto (para revisar el resultado sin verla): «#» = tinta.
export async function dibujoArriba(input: Buffer, cols = 64, filas = 28, hasta = 0.4): Promise<string> {
  const { data, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const r = analizarTitulo(data, width, height, channels);
  const fondoY = "fondo" in r ? r.fondo : (y: number): [number, number, number] => [data[(y * width + 2) * channels], data[(y * width + 2) * channels + 1], data[(y * width + 2) * channels + 2]];
  const lines: string[] = [];
  const alto = Math.floor(height * hasta);
  for (let f = 0; f < filas; f++) {
    const y0 = Math.floor((f / filas) * alto);
    const y1 = Math.max(y0 + 1, Math.floor(((f + 1) / filas) * alto));
    let line = "";
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor((c / cols) * width);
      const x1 = Math.max(x0 + 1, Math.floor(((c + 1) / cols) * width));
      let tinta = 0;
      let total = 0;
      for (let y = y0; y < y1; y += 2) {
        const [fr, fg, fb] = fondoY(y);
        for (let x = x0; x < x1; x += 2) {
          const i = (y * width + x) * channels;
          if (Math.hypot(data[i] - fr, data[i + 1] - fg, data[i + 2] - fb) > TINTA) tinta++;
          total++;
        }
      }
      const p = total ? tinta / total : 0;
      line += p > 0.6 ? "#" : p > 0.25 ? "+" : p > 0.04 ? "." : " ";
    }
    lines.push(`${String(y0).padStart(4)}|${line}|`);
  }
  return lines.join("\n");
}

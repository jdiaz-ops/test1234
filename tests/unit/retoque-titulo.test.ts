import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { analizarTitulo, quitarTituloSurtido } from "@/lib/retoque-titulo";

const W = 400;
const H = 500;

/// Una foto de prueba con la forma de la real: fondo arena, letras sueltas arriba y 6 postales llenas debajo.
async function foto(opts: { titulo?: boolean; subtitulo?: boolean; ambiente?: boolean } = {}) {
  const raw = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    raw[i * 3] = 240;
    raw[i * 3 + 1] = 230;
    raw[i * 3 + 2] = 200;
  }
  const rect = (x0: number, y0: number, x1: number, y1: number, c: [number, number, number]) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 3; raw[i] = c[0]; raw[i + 1] = c[1]; raw[i + 2] = c[2]; }
  };
  if (opts.titulo !== false) for (let k = 0; k < 14; k++) rect(120 + k * 12, 50, 126 + k * 12, 78, [80, 90, 40]); // letras sueltas
  if (opts.subtitulo) for (let k = 0; k < 20; k++) rect(60 + k * 14, 84, 66 + k * 14, 96, [150, 90, 100]);
  // 3 × 2 postales llenas
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) rect(30 + c * 125, 130 + r * 170, 140 + c * 125, 285 + r * 170, [200 - r * 60, 90 + c * 50, 60 + c * 40]);
  if (opts.ambiente) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 3; raw[i] = (x * 7 + y * 3) % 255; raw[i + 1] = (x * 3) % 255; raw[i + 2] = (y * 5) % 255; }
  return sharp(raw, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
}

describe("quitar el título de los surtidos", () => {
  it("pinta las letras de arriba con el fondo y deja las postales igual", async () => {
    const res = await quitarTituloSurtido(await foto({ subtitulo: true }));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.bandas).toHaveLength(2);
    const { data, info } = await sharp(res.buffer).raw().toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => [data[(y * info.width + x) * 3], data[(y * info.width + x) * 3 + 1], data[(y * info.width + x) * 3 + 2]];
    // Donde estaba el título, ahora es fondo (con tolerancia por la compresión).
    const t = at(130, 60);
    expect(Math.abs(t[0] - 240) + Math.abs(t[1] - 230) + Math.abs(t[2] - 200)).toBeLessThan(25);
    // Una postal sigue ahí.
    const p = at(80, 200);
    expect(p[0]).toBeGreaterThan(150);
    expect(p[2]).toBeLessThan(120);
    // Y ya no queda título que quitar.
    const otra = await quitarTituloSurtido(res.buffer);
    expect(otra.ok).toBe(false);
  });
  it("no toca una foto sin título ni una foto de ambiente", async () => {
    expect((await quitarTituloSurtido(await foto({ titulo: false }))).ok).toBe(false);
    const amb = await quitarTituloSurtido(await foto({ ambiente: true }));
    expect(amb.ok).toBe(false);
    if (!amb.ok) expect(amb.motivo).toMatch(/liso|postales/);
  });
  it("no pasa a las postales", async () => {
    const { data, info } = await sharp(await foto()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const r = analizarTitulo(data, info.width, info.height, info.channels);
    expect("bandas" in r && r.bandas.every((b) => b.y1 < r.artStart)).toBe(true);
  });
});

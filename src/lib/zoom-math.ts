/// Cuentas del visor de fotos con zoom (zoom-viewer.tsx): acercar con dos
/// dedos, tocar dos veces y mover la foto sin que se salga del cuadro.

export const MIN_SCALE = 1;
export const MAX_SCALE = 5;
export const DOUBLE_TAP_SCALE = 2.5;

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/// Hasta dónde se puede mover una foto acercada: la mitad de lo que sobra de
/// cada lado. Sin zoom (o si cabe entera) no se mueve.
export function clampPan(scale: number, tx: number, ty: number, image: { w: number; h: number }, box: { w: number; h: number }) {
  const maxX = Math.max(0, (image.w * scale - box.w) / 2);
  const maxY = Math.max(0, (image.h * scale - box.h) / 2);
  return { tx: clamp(tx, -maxX, maxX), ty: clamp(ty, -maxY, maxY) };
}

/// Cambia el zoom dejando quieto el punto `p` (relativo al centro del cuadro):
/// lo que estaba bajo el dedo sigue bajo el dedo.
export function zoomAround(p: { x: number; y: number }, from: { scale: number; tx: number; ty: number }, nextScale: number) {
  const scale = clamp(nextScale, MIN_SCALE, MAX_SCALE);
  const cx = (p.x - from.tx) / from.scale;
  const cy = (p.y - from.ty) / from.scale;
  return { scale, tx: p.x - cx * scale, ty: p.y - cy * scale };
}

export const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const midpoint = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

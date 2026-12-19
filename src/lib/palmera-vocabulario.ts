/// Vocabulario de La Palmera Viajera (pedido del 2026-12-19): para el público
/// «serie» (antes «kit») y para mayoristas «surtido» (antes «pack»). Solo se
/// cambian palabras sueltas en textos que lee la gente; nunca URLs ni SKUs.
const MAPA: Record<string, string> = {
  "un solo kit": "una sola serie",
  "del kit": "de la serie",
  "el kit": "la serie",
  "los kits": "las series",
  kits: "series",
  kit: "serie",
  packs: "surtidos",
  pack: "surtido",
};
const PATRON = /(?<![\w/#-])(un solo kit|del kit|el kit|los kits|kits|kit|packs|pack)(?![\w-])/gi;

export function serieYSurtido(texto: string): string {
  return texto.replace(PATRON, (m) => {
    // SIGLAS como «KIT» o «PACK» (SKUs, códigos) no se tocan.
    if (m === m.toUpperCase() && !/\s/.test(m)) return m;
    const nuevo = MAPA[m.toLowerCase()];
    if (!nuevo) return m;
    return m[0] === m[0].toUpperCase() ? nuevo[0].toUpperCase() + nuevo.slice(1) : nuevo;
  });
}

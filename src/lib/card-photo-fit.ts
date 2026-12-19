/// Cómo llena una foto el marco de la tarjeta en modo «auto»: si es mucho más
/// alta que el marco (una postal 2:3 en un marco 4:5), se muestra completa para
/// no cortar la etiqueta de abajo; si no, se recorta parejo como siempre (las
/// fotos con aire alrededor se ven más grandes así).
export function fitForAspect(width: number, height: number): "cover" | "contain" {
  if (!width || !height) return "cover";
  return width / height < 0.72 ? "contain" : "cover";
}

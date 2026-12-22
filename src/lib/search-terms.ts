/// Palabras de búsqueda sin tildes, en minúsculas y sin plural simple («vírgenes» → «virgen»),
/// para que el buscador de la tienda encuentre aunque se escriba distinto.
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
  return word;
}

/// Hasta 5 palabras útiles de lo que escribió la persona.
export function searchWords(query: string): string[] {
  const words = normalizeSearch(query)
    .split(" ")
    .filter((w) => w.length >= 2)
    .map(stem);
  return Array.from(new Set(words)).slice(0, 5);
}

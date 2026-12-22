/// «Postal Virgen de Chiquinquirá · Óleo» → título y estilo por separado (el estilo va debajo, en rosado, como en
/// la tarjeta de producto). Solo para las postales, series y surtidos, que son los que llevan el estilo al final.
export function splitCartName(name: string, wholesale?: boolean): { title: string; style: string | null } {
  if (!(wholesale || /^(Postal|Serie de)\s/.test(name))) return { title: name, style: null };
  const at = name.lastIndexOf(" · ");
  if (at <= 0) return { title: name, style: null };
  return { title: name.slice(0, at).replace(/ de Colombia$/, ""), style: name.slice(at + 3) };
}


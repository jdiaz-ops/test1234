/// Sets de productos del catálogo de Meta, armados por regla con las
/// etiquetas del catálogo (custom_label_0 tema, 1 destino, 2 estilo, 3 tipo,
/// 4 colección; ver meta-catalog-service.ts). Como van por regla, los
/// productos nuevos entran solos. Pedido del 2026-12-21: remarketing por tema
/// para el público y uno aparte solo con los surtidos para mayoristas.
/// Necesita META_CATALOG_ID y META_CATALOG_TOKEN (variables de Vercel).

type Filter = Record<string, unknown>;
export type SetPlan = { name: string; filter: Filter };

const eq = (label: number, value: string): Filter => ({ [`custom_label_${label}`]: { eq: value } });
/// Los surtidos mayoristas salen del catálogo con tema «Mayoristas» y sin destino
/// (ver meta-catalog-service.ts), así que ningún set del público los trae y
/// cada set lleva una sola condición.
const publico = (name: string, filter: Filter): SetPlan => ({ name, filter });

/// Los mismos que el menú de la tienda: Temas (Religiosas, Aves y animales, Naturaleza) y Destinos
/// (los curados de menu-destinos.ts). «Pueblos y puertas» ya no es un tema: son dos colecciones dentro de «Destinos».
export const TEMAS_PARA_SETS = ["Religiosas", "Aves y animales", "Naturaleza"];
export const DESTINOS_PARA_SETS = ["Santa Marta", "Cartagena", "Bogotá", "Medellín", "Eje Cafetero"];
const any = (filters: Filter[]): Filter => ({ or: filters });

export function metaSetPlans(): SetPlan[] {
  return [
    ...TEMAS_PARA_SETS.map((tema) => publico(`Tema · ${tema}`, eq(0, tema))),
    ...DESTINOS_PARA_SETS.map((destino) => publico(`Destino · ${destino}`, eq(1, destino))),
    // Boyacá: la etiqueta de destino guarda la ciudad principal de cada postal (Tunja), no el departamento.
    publico("Destino · Boyacá", any([eq(1, "Boyacá"), eq(1, "Tunja")])),
    // Colecciones que cuelgan de «Destinos» en el menú (el nombre de la etiqueta es el de la colección original).
    publico("Colección · Pueblos de Colombia", any(["Pueblos de Colombia", "Pueblos I: Boyacá y Santander", "Pueblos II: Antioquia y Eje Cafetero"].map((n) => eq(4, n)))),
    publico("Colección · Puertas y ventanas de Colombia", any(["Puertas y ventanas de Colombia", "Puertas y ventanas I: Caribe", "Puertas y ventanas II: Andes"].map((n) => eq(4, n)))),
    publico("Postales sueltas", eq(3, "Postal")),
    publico("Series de 6 postales", eq(3, "Serie de 6")),
    // Solo para el remarketing de mayoristas.
    { name: "Mayoristas · Surtidos", filter: eq(3, "Surtido") },
  ];
}

/// Meta no deja crear un set sin productos (código 1798130): pasa mientras el
/// catálogo no se haya vuelto a leer con las etiquetas nuevas.
export class EmptySetError extends Error {}

type Fetch = typeof fetch;

/// Crea los sets que faltan y corrige el filtro de los que ya existen.
/// Devuelve cuántos creó, cuántos actualizó y cuántos quedaron pendientes por estar vacíos.
export async function syncMetaSets(options: { catalogId: string; token: string; fetchImpl?: Fetch }) {
  const doFetch = options.fetchImpl ?? fetch;
  const base = "https://graph.facebook.com";
  const auth = { Authorization: `Bearer ${options.token}` };
  const call = async (path: string, init?: { method: "POST"; body: Record<string, string> }) => {
    const res = await doFetch(`${base}/${path}`, {
      method: init?.method ?? "GET",
      headers: init ? { ...auth, "Content-Type": "application/x-www-form-urlencoded" } : auth,
      body: init ? new URLSearchParams(init.body).toString() : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_subcode?: number; error_user_msg?: string }; data?: { id: string; name: string; filter?: unknown }[] };
    if (!res.ok || json.error) {
      const e = json.error;
      const what = init ? `POST ${path.split("?")[0].replace(/^\d+/, "…")} ${init.body.name ?? ""}`.trim() : `GET ${path.split("?")[0].replace(/^\d+/, "…")}`;
      if (e?.error_subcode === 1798130) throw new EmptySetError(what);
      throw new Error(`Meta (${what}): ${e?.message ?? res.status} [código ${e?.code ?? "?"}/${e?.error_subcode ?? "-"}] ${e?.error_user_msg ?? ""}`.trim());
    }
    return json;
  };
  const existing = new Map<string, { id: string; filter: string }>();
  let path: string | null = `${options.catalogId}/product_sets?fields=id,name,filter&limit=100`;
  while (path) {
    const page = (await call(path)) as { data?: { id: string; name: string; filter?: unknown }[]; paging?: { next?: string } };
    for (const s of page.data ?? []) existing.set(s.name, { id: s.id, filter: typeof s.filter === "string" ? s.filter : JSON.stringify(s.filter ?? "") });
    path = page.paging?.next ? page.paging.next.replace(`${base}/`, "") : null;
  }
  let created = 0;
  let updated = 0;
  let empty = 0;
  for (const plan of metaSetPlans()) {
    const filter = JSON.stringify(plan.filter);
    const found = existing.get(plan.name);
    try {
      if (!found) {
        await call(`${options.catalogId}/product_sets`, { method: "POST", body: { name: plan.name, filter } });
        created++;
      } else if (found.filter !== filter) {
        await call(found.id, { method: "POST", body: { filter } });
        updated++;
      }
    } catch (err) {
      if (!(err instanceof EmptySetError)) throw err;
      empty++;
    }
  }
  return { created, updated, empty };
}

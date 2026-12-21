/// Públicos de remarketing de catálogo en Meta: uno por set (los de
/// meta-sets-service.ts), con quienes vieron o agregaron al carrito productos
/// de ese set en los últimos días y todavía no compraron. Pedido del
/// 2026-12-21. Necesita META_CATALOG_ID, META_CATALOG_TOKEN, META_AD_ACCOUNT_ID
/// y META_PIXEL_ID (el ID del dataset del píxel). No crea campañas ni gasta nada.

import { metaSetPlans } from "@/server/services/meta-sets-service";

export const AUDIENCE_PREFIX = "Remarketing · ";
const DAYS = 30;

export function audienceName(setName: string) {
  return `${AUDIENCE_PREFIX}${setName}`;
}

/// Reglas de un público de catálogo: interés = producto visto o agregado al carrito; se excluye a quien compró.
export function audienceRules(days = DAYS) {
  const seconds = days * 24 * 60 * 60;
  return {
    inclusions: [
      { retention_seconds: seconds, rule: { event: { eq: "ViewContent" } } },
      { retention_seconds: seconds, rule: { event: { eq: "AddToCart" } } },
    ],
    exclusions: [{ retention_seconds: seconds, rule: { event: { eq: "Purchase" } } }],
  };
}

type Fetch = typeof fetch;

export async function syncMetaAudiences(options: { catalogId: string; accountId: string; pixelId: string; token: string; fetchImpl?: Fetch }) {
  const doFetch = options.fetchImpl ?? fetch;
  // Las llamadas de anuncios sin versión usan una vieja que Meta ya no acepta: se pide una explícita (cambiable con META_GRAPH_VERSION).
  const version = process.env.META_GRAPH_VERSION || "v27.0";
  const base = `https://graph.facebook.com/${version}`;
  const account = options.accountId.startsWith("act_") ? options.accountId : `act_${options.accountId}`;
  const auth = { Authorization: `Bearer ${options.token}` };
  type Page = { data?: { id: string; name: string }[]; paging?: { next?: string }; error?: { message?: string; code?: number; error_subcode?: number; error_user_msg?: string } };
  const call = async (path: string, body?: Record<string, string>): Promise<Page> => {
    const res = await doFetch(`${base}/${path}`, {
      method: body ? "POST" : "GET",
      headers: body ? { ...auth, "Content-Type": "application/x-www-form-urlencoded" } : auth,
      body: body ? new URLSearchParams(body).toString() : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as Page;
    if (!res.ok || json.error) {
      const e = json.error;
      throw new Error(`Meta (${body ? "POST" : "GET"} ${path.split("?")[0].replace(/\d{6,}/g, "…")}${body?.name ? ` ${body.name}` : ""}): ${e?.message ?? res.status} [código ${e?.code ?? "?"}/${e?.error_subcode ?? "-"}] ${e?.error_user_msg ?? ""}`.trim());
    }
    return json;
  };
  const listAll = async (first: string) => {
    const out = new Map<string, string>();
    let path: string | null = first;
    while (path) {
      const page: Page = await call(path);
      for (const row of page.data ?? []) out.set(row.name, row.id);
      path = page.paging?.next ? page.paging.next.replace(`${base}/`, "") : null;
    }
    return out;
  };

  const sets = await listAll(`${options.catalogId}/product_sets?fields=id,name&limit=100`);
  const audiences = await listAll(`${account}/customaudiences?fields=id,name&limit=200`);
  const { inclusions, exclusions } = audienceRules();
  let created = 0;
  let missingSets = 0;
  for (const plan of metaSetPlans()) {
    const setId = sets.get(plan.name);
    if (!setId) {
      missingSets++;
      continue;
    }
    const name = audienceName(plan.name);
    if (audiences.has(name)) continue;
    await call(`${account}/product_audiences`, {
      name,
      product_set_id: setId,
      pixel_id: options.pixelId,
      inclusions: JSON.stringify(inclusions),
      exclusions: JSON.stringify(exclusions),
    });
    created++;
  }
  return { created, missingSets };
}

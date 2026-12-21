/// Prueba de permisos de la cuenta publicitaria de Meta: crea UNA campaña vacía
/// y APAGADA (sin conjuntos de anuncios, anuncios ni presupuesto: no gasta
/// nada). Sirve para saber si la app puede crear campañas antes de construir
/// las de remarketing por tema. Pedido del 2026-12-21.

type Fetch = typeof fetch;

export async function createPausedTestCampaign(options: { accountId: string; token: string; name: string; fetchImpl?: Fetch }) {
  const doFetch = options.fetchImpl ?? fetch;
  const version = process.env.META_GRAPH_VERSION || "v27.0";
  const account = options.accountId.startsWith("act_") ? options.accountId : `act_${options.accountId}`;
  const headers = { Authorization: `Bearer ${options.token}`, "Content-Type": "application/x-www-form-urlencoded" };
  type Json = { id?: string; data?: { id: string; name: string }[]; error?: { message?: string; code?: number; error_subcode?: number; error_user_msg?: string } };
  const call = async (path: string, body?: Record<string, string>): Promise<Json> => {
    const res = await doFetch(`https://graph.facebook.com/${version}/${path}`, { method: body ? "POST" : "GET", headers, body: body ? new URLSearchParams(body).toString() : undefined });
    const json = (await res.json().catch(() => ({}))) as Json;
    if (!res.ok || json.error) {
      const e = json.error;
      throw new Error(`Meta (${body ? "POST" : "GET"} ${path.replace(/\d{6,}/g, "…")}): ${e?.message ?? res.status} [código ${e?.code ?? "?"}/${e?.error_subcode ?? "-"}] ${e?.error_user_msg ?? ""}`.trim());
    }
    return json;
  };
  const existing = await call(`${account}/campaigns?fields=id,name&limit=200`);
  const found = existing.data?.find((c) => c.name === options.name);
  if (found) return { id: found.id, created: false };
  const created = await call(`${account}/campaigns`, {
    name: options.name,
    objective: "OUTCOME_SALES",
    status: "PAUSED",
    special_ad_categories: "[]",
    // Meta lo exige cuando el presupuesto va en los conjuntos y no en la campaña.
    is_adset_budget_sharing_enabled: "false",
  });
  return { id: created.id ?? "", created: true };
}

import { describe, expect, it } from "vitest";
import { metaSetPlans, syncMetaSets } from "@/server/services/meta-sets-service";

describe("sets de Meta", () => {
  it("los del público excluyen los surtidos y el de mayoristas es solo de surtidos", () => {
    const plans = metaSetPlans();
    const may = plans.find((p) => p.name === "Mayoristas · Surtidos")!;
    expect(may.filter).toEqual({ custom_label_3: { eq: "Surtido" } });
    // Cada set lleva una sola condición, y ninguno del público pide «Surtido».
    for (const p of plans) expect(Object.keys(p.filter)).toHaveLength(1);
    for (const p of plans.filter((x) => x.name !== "Mayoristas · Surtidos")) expect(JSON.stringify(p.filter)).not.toContain("Surtido");
    expect(plans.map((p) => p.name)).toContain("Tema · Religiosas");
  });

  it("crea los que faltan, corrige los distintos y no repite", async () => {
    const plans = metaSetPlans();
    const store = new Map<string, { id: string; filter: string }>();
    store.set(plans[0].name, { id: "s0", filter: "viejo" });
    store.set(plans[1].name, { id: "s1", filter: JSON.stringify(plans[1].filter) });
    const calls: string[] = [];
    const fakeFetch = (async (url: string, init?: { method?: string; body?: string }) => {
      const u = String(url);
      if ((init?.method ?? "GET") === "GET") {
        return new Response(JSON.stringify({ data: [...store].map(([name, v]) => ({ id: v.id, name, filter: v.filter })) }), { status: 200 });
      }
      const params = new URLSearchParams(init!.body);
      if (u.endsWith("/product_sets")) {
        store.set(params.get("name")!, { id: `n${store.size}`, filter: params.get("filter")! });
        calls.push("create");
      } else {
        const entry = [...store.values()].find((v) => u.endsWith(`/${v.id}`))!;
        entry.filter = params.get("filter")!;
        calls.push("update");
      }
      return new Response(JSON.stringify({ id: "x" }), { status: 200 });
    }) as unknown as typeof fetch;
    const first = await syncMetaSets({ catalogId: "123", token: "t", fetchImpl: fakeFetch });
    expect(first).toEqual({ created: plans.length - 2, updated: 1, empty: 0 });
    const second = await syncMetaSets({ catalogId: "123", token: "t", fetchImpl: fakeFetch });
    expect(second).toEqual({ created: 0, updated: 0, empty: 0 });
  });

  it("deja pendientes los sets que Meta rechaza por estar vacíos y crea los demás", async () => {
    const plans = metaSetPlans();
    const fakeFetch = (async (_url: string, init?: { method?: string; body?: string }) => {
      if ((init?.method ?? "GET") === "GET") return new Response(JSON.stringify({ data: [] }), { status: 200 });
      const name = new URLSearchParams(init!.body).get("name");
      if (name === plans[0].name) return new Response(JSON.stringify({ error: { message: "Invalid parameter", code: 100, error_subcode: 1798130 } }), { status: 400 });
      return new Response(JSON.stringify({ id: "x" }), { status: 200 });
    }) as unknown as typeof fetch;
    const result = await syncMetaSets({ catalogId: "123", token: "t", fetchImpl: fakeFetch });
    expect(result).toEqual({ created: plans.length - 1, updated: 0, empty: 1 });
  });
});

import { describe, expect, it } from "vitest";
import { audienceName, audienceRules, syncMetaAudiences } from "@/server/services/meta-audiences-service";
import { metaSetPlans } from "@/server/services/meta-sets-service";

describe("públicos de remarketing de Meta", () => {
  it("cuentan producto visto y agregado al carrito y excluyen la compra", () => {
    const { inclusions, exclusions } = audienceRules(30);
    expect(inclusions.map((i) => i.rule.event.eq)).toEqual(["ViewContent", "AddToCart"]);
    expect(inclusions[0].retention_seconds).toBe(30 * 86400);
    expect(exclusions.map((e) => e.rule.event.eq)).toEqual(["Purchase"]);
    expect(audienceName("Tema · Religiosas")).toBe("Remarketing · Tema · Religiosas");
  });

  it("crea un público por set existente, no repite y avisa de los sets que faltan", async () => {
    const plans = metaSetPlans();
    const sets = plans.slice(0, plans.length - 1).map((p, i) => ({ id: `set${i}`, name: p.name }));
    const audiences = [{ id: "a0", name: audienceName(plans[0].name) }];
    const posts: URLSearchParams[] = [];
    const fakeFetch = (async (url: string, init?: { method?: string; body?: string }) => {
      const u = String(url);
      expect(u).toContain("graph.facebook.com/v27.0/");
      if ((init?.method ?? "GET") === "GET") return new Response(JSON.stringify({ data: u.includes("/product_sets") ? sets : audiences }), { status: 200 });
      expect(u).toContain("/act_999/product_audiences");
      const params = new URLSearchParams(init!.body);
      posts.push(params);
      audiences.push({ id: `a${audiences.length}`, name: params.get("name")! });
      return new Response(JSON.stringify({ id: "x" }), { status: 200 });
    }) as unknown as typeof fetch;
    const first = await syncMetaAudiences({ catalogId: "1", accountId: "999", pixelId: "555", token: "t", fetchImpl: fakeFetch });
    expect(first).toEqual({ created: plans.length - 2, missingSets: 1 });
    expect(posts[0].get("pixel_id")).toBe("555");
    expect(posts[0].get("product_set_id")).toBe("set1");
    expect(JSON.parse(posts[0].get("exclusions")!)[0].rule.event.eq).toBe("Purchase");
    const second = await syncMetaAudiences({ catalogId: "1", accountId: "act_999", pixelId: "555", token: "t", fetchImpl: fakeFetch });
    expect(second.created).toBe(0);
  });
});

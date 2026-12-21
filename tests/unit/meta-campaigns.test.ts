import { describe, expect, it } from "vitest";
import { createPausedTestCampaign } from "@/server/services/meta-campaigns-service";

describe("campaña de prueba de Meta", () => {
  it("la crea apagada, sin presupuesto, y no la repite", async () => {
    const campaigns: { id: string; name: string }[] = [];
    const bodies: URLSearchParams[] = [];
    const fakeFetch = (async (url: string, init?: { method?: string; body?: string }) => {
      expect(String(url)).toContain("graph.facebook.com/v27.0/act_9/campaigns");
      if ((init?.method ?? "GET") === "GET") return new Response(JSON.stringify({ data: campaigns }), { status: 200 });
      const body = new URLSearchParams(init!.body);
      bodies.push(body);
      campaigns.push({ id: "c1", name: body.get("name")! });
      return new Response(JSON.stringify({ id: "c1" }), { status: 200 });
    }) as unknown as typeof fetch;
    const first = await createPausedTestCampaign({ accountId: "9", token: "t", name: "Prueba", fetchImpl: fakeFetch });
    expect(first).toEqual({ id: "c1", created: true });
    expect(bodies[0].get("status")).toBe("PAUSED");
    expect(bodies[0].has("daily_budget")).toBe(false);
    expect(bodies[0].get("is_adset_budget_sharing_enabled")).toBe("false");
    const second = await createPausedTestCampaign({ accountId: "act_9", token: "t", name: "Prueba", fetchImpl: fakeFetch });
    expect(second.created).toBe(false);
  });
});

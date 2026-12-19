import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { runDataSteps, type DataStep } from "@/server/data-steps/runner";
import { hasDb } from "./helpers";

const step = (id: string, result: "done" | "later" | "skip" | "boom", calls: string[]): DataStep => ({
  id,
  async run() {
    calls.push(id);
    if (result === "boom") throw new Error("falló");
    return result;
  },
});

describe.skipIf(!hasDb)("pasos de datos de tienda", () => {
  it("cada paso corre una sola vez, el que no aplica se salta y el que queda a medias frena a los demás", async () => {
    const tag = `t${Date.now()}`;
    await prisma.storeDataStep.deleteMany({ where: { id: { startsWith: "test:" } } });
    const calls: string[] = [];
    const a = `test:${tag}:a`, b = `test:${tag}:b`, c = `test:${tag}:c`, d = `test:${tag}:d`;

    // a termina, b no aplica todavía, c queda a medias → d espera.
    let reports = await runDataSteps([step(a, "done", calls), step(b, "skip", calls), step(c, "later", calls), step(d, "done", calls)]);
    expect(reports.map((r) => `${r.id.split(":")[2]}:${r.result}`)).toEqual(["a:done", "b:skip", "c:later"]);
    expect(calls).toEqual([a, b, c]);

    // Segunda corrida: a ya no corre; b, c se reintentan; d sigue esperando.
    calls.length = 0;
    reports = await runDataSteps([step(a, "done", calls), step(b, "done", calls), step(c, "done", calls), step(d, "done", calls)]);
    expect(calls).toEqual([b, c, d]);
    expect(reports.every((r) => r.result === "done")).toBe(true);

    // Un paso independiente corre aunque uno anterior haya quedado a medias, y no frena a los siguientes.
    calls.length = 0;
    const f = `test:${tag}:f`, g = `test:${tag}:g`, h = `test:${tag}:h`, i = `test:${tag}:i`;
    reports = await runDataSteps([step(f, "later", calls), { ...step(g, "later", calls), independent: true }, step(h, "done", calls), { ...step(i, "done", calls), independent: true }]);
    expect(calls).toEqual([f, g, i]);
    expect(reports.map((r) => r.result)).toEqual(["later", "later", "done"]);

    // Un error no tumba la corrida ni se anota como hecho.
    calls.length = 0;
    const e = `test:${tag}:e`;
    reports = await runDataSteps([step(e, "boom", calls)]);
    expect(reports[0]).toMatchObject({ result: "error", error: "falló" });
    expect(await prisma.storeDataStep.count({ where: { id: e } })).toBe(0);
    await prisma.storeDataStep.deleteMany({ where: { id: { startsWith: `test:${tag}` } } });
  });

  it("anota lo último que pasó con cada paso a medias y cuando se acaba el tiempo", async () => {
    const tag = `t${Date.now()}r`;
    const calls: string[] = [];
    const a = `test:${tag}:a`, b = `test:${tag}:b`, c = `test:${tag}:c`;
    await runDataSteps([step(a, "later", calls), { ...step(b, "boom", calls), independent: true }]);
    await runDataSteps([step(a, "later", calls)]);
    const logs = await prisma.storeDataStepRun.findMany({ where: { stepId: { in: [a, b] } }, orderBy: { stepId: "asc" } });
    expect(logs.map((l) => [l.stepId.split(":")[2], l.result, l.runs])).toEqual([["a", "later", 2], ["b", "error", 1]]);
    expect(logs[1].note).toBe("falló");
    // Sin tiempo: lo deja dicho.
    await runDataSteps([step(c, "done", calls)], { budgetMs: -1 });
    expect(calls).not.toContain(c);
    expect((await prisma.storeDataStepRun.findUniqueOrThrow({ where: { stepId: "_presupuesto" } })).note).toContain(c);
  });
});

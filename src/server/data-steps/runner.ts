import { prisma } from "@/lib/prisma";

/// Pasos de contenido de tienda que se aplican solos (pedido del
/// 2026-12-18: «no quiero volver a darle a botones desde el admin»). Se
/// corren al publicar una versión (scripts/run-data-steps.ts, justo después
/// de las migraciones) y otra vez cada día en el cron, para reintentar los
/// que quedaron a medias (por ejemplo fotos que Drive no dejó bajar).
///
/// Cada paso tiene un id fijo y se aplica UNA vez: al terminar bien queda
/// anotado en StoreDataStep. Para cambiar algo después se agrega un paso
/// nuevo; nunca se edita uno que ya corrió. Deben ser idempotentes y no
/// borrar nada de lo que la marca haya hecho por su cuenta.

export type StepContext = {
  /// Hora (ms) en la que el paso debe dejar de trabajar y devolver "later".
  deadline: number;
};

/// - done: terminó, se anota y no vuelve a correr.
/// - later: quedó a medias, se reintenta en la próxima corrida.
/// - skip: no aplica todavía (por ejemplo la marca aún no existe).
export type StepResult = "done" | "later" | "skip";

export type DataStep = {
  id: string;
  /// Un paso independiente no espera a los de antes ni los frena: si uno
  /// anterior quedó «later» (por ejemplo una foto que Drive no deja bajar),
  /// este igual corre; y si este queda «later», los siguientes siguen.
  independent?: boolean;
  run: (ctx: StepContext) => Promise<StepResult>;
};

/// Anota lo último que pasó con un paso (nunca debe tumbar la corrida).
async function logRun(stepId: string, result: string, note: string | null) {
  try {
    await prisma.storeDataStepRun.upsert({
      where: { stepId },
      create: { stepId, result, note: note?.slice(0, 500) ?? null },
      update: { result, note: note?.slice(0, 500) ?? null, runs: { increment: 1 } },
    });
  } catch {
    // Sin la tabla (migración pendiente) o sin base: el registro es solo ayuda.
  }
}

export type StepReport = { id: string; result: StepResult | "error"; error?: string };

export async function runDataSteps(steps: DataStep[], options: { budgetMs?: number } = {}): Promise<StepReport[]> {
  const deadline = Date.now() + (options.budgetMs ?? 45_000);
  const applied = new Set((await prisma.storeDataStep.findMany({ select: { id: true } })).map((s) => s.id));
  const reports: StepReport[] = [];
  let blocked = false;

  for (const step of steps) {
    if (applied.has(step.id)) continue;
    if (Date.now() >= deadline) {
      await logRun("_presupuesto", "agotado", `Se acabó el tiempo antes de «${step.id}». Pasos corridos en esta vuelta: ${reports.length}.`);
      break;
    }
    if (blocked && !step.independent) continue;
    try {
      const result = await step.run({ deadline });
      reports.push({ id: step.id, result });
      if (result !== "done") await logRun(step.id, result, result === "later" ? "Quedó a medias; se reintenta en la próxima corrida." : null);
      if (result === "done") {
        await prisma.storeDataStep.createMany({ data: [{ id: step.id }], skipDuplicates: true });
      } else if (result === "later") {
        // Los pasos siguientes pueden depender de este: se sigue en la próxima corrida.
        blocked = true;
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      console.error(`[data-steps] ${step.id}:`, error);
      reports.push({ id: step.id, result: "error", error });
      await logRun(step.id, "error", error);
      blocked = true;
    }
  }
  return reports;
}

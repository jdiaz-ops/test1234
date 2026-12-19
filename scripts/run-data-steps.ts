import { DATA_STEPS } from "@/server/data-steps";
import { runDataSteps } from "@/server/data-steps/runner";
import { prisma } from "@/lib/prisma";

/// Corre los pasos de contenido de tienda pendientes (ver
/// src/server/data-steps/runner.ts). Va en el build, justo después de las
/// migraciones. Nunca hace fallar el build: lo que no alcance a terminar se
/// reintenta en el cron diario.
async function main() {
  const reports = await runDataSteps(DATA_STEPS, { budgetMs: 15 * 60_000 });
  for (const r of reports) console.log(`[data-steps] ${r.id}: ${r.result}${r.error ? ` (${r.error})` : ""}`);
  if (reports.length === 0) console.log("[data-steps] nada pendiente");
}

main()
  .catch((err) => console.error("[data-steps] error:", err instanceof Error ? err.message : err))
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });

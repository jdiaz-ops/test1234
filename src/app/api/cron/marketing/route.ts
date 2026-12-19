import { NextResponse } from "next/server";
import { runMarketingFlows } from "@/server/services/marketing-service";

/// Corre los flujos de marketing automático a mano o desde otro scheduler (el
/// cron diario ya los corre). Se autentica igual que /api/cron/pagos-diarios.
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || (auth !== `Bearer ${secret}` && req.headers.get("x-cron-secret") !== secret)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  return NextResponse.json({ ok: true, flows: await runMarketingFlows() });
}
export const GET = handle;
export const POST = handle;

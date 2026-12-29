import { continueAllBroadcasts } from "@/server/services/store-broadcast-service";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CAMPAIGNS_ENABLED } from "@/lib/features";
import { approveEligibleCommissions } from "@/server/services/commission-service";
import {
  runBrandCharges,
  runCreatorPayouts,
  markOverdueCharges,
  sendUpcomingDueReminders,
  sendDeactivationReminders,
  deactivateOverdueBrands,
} from "@/server/services/payment-service";
import {
  approveEligibleChallengeRewards,
  closeEndedLeaderboards,
  sendChallengeUrgencyReminders,
  syncDiscountBoosts,
  notifyStartedCampaigns,
} from "@/server/services/challenge-service";
import { evaluateCreatorBadges } from "@/server/services/creator-badge-service";
import { sendOnboardingReminders } from "@/server/services/creator-onboarding-service";
import { retryFailedDeliveries } from "@/server/services/webhook-service";
import { retryFailedInvoices } from "@/server/services/dataico-service";
import { refreshShippedEnviaOrders } from "@/server/services/envia-service";
import { reconcilePendingOrders } from "@/server/services/store-order-service";
import { notifyGatewayReady } from "@/server/services/payment-gateway-request-service";
import { DATA_STEPS } from "@/server/data-steps";
import { runDataSteps } from "@/server/data-steps/runner";
import { runMarketingFlows } from "@/server/services/marketing-service";

/// Punto de entrada para el cron diario real. Soporta dos formas de
/// autenticarse, según quién lo llame:
///  - Vercel Cron llama por GET y manda `Authorization: Bearer <CRON_SECRET>`
///    automáticamente (así funciona su cron nativo — ver vercel.json).
///  - Cualquier otro scheduler externo (o una prueba manual con curl) puede
///    llamar por POST con el header `x-cron-secret: <CRON_SECRET>`.
///
/// Cada día: 1) levanta la espera de 15 días de comisiones y premios de
/// retos vencidos, 2) cierra los leaderboards que ya terminaron, 3) manda
/// recordatorios a las marcas con un corte por vencer (48h/24h antes),
/// 4) marca como OVERDUE (Nivel 2: panel bloqueado, marketplace y códigos
/// siguen funcionando) los cortes cuyo plazo de pago ya venció sin
/// comprobante verificado, 5) manda el aviso de "se te va a desactivar el
/// servicio" a las marcas OVERDUE cerca de su fecha de desactivación,
/// 6) pasa a DEACTIVATED (Nivel 3: fuera del marketplace, códigos dejan de
/// atribuir) los cortes OVERDUE cuyo plazo de desactivación ya venció,
/// 7) manda avisos de urgencia a creadores con un reto por cerrar (3
/// días/1 día antes) en el que pueden participar y no han completado,
/// 7.5) prende/apaga el % de descuento real en la tienda de las campañas
/// que arrancan o terminan hoy con el lado de descuento activado,
/// 7.75) avisa a los creadores vinculados cuando arranca una Misión/Flash
/// Sale/Mix programada a futuro (la que arranca el mismo día ya se avisa
/// al crearla — esto es solo para las que quedaron pendientes),
/// 8) otorga las insignias nuevas que ya se ganaron los creadores,
/// 9) manda recordatorios de onboarding a creadores (3 y 7 días de
/// registrados) que todavía no completaron su perfil, 10) si hoy es el
/// día de corte configurado, genera el aviso de cobro a las marcas
/// (Nivel 1), 11) si hoy es el día de pago configurado, paga a los
/// creadores — sin importar el estado de pago de sus marcas.
async function runDailyJob() {
  const config = await prisma.platformConfig.findUniqueOrThrow({ where: { id: "singleton" } });
  const today = new Date().getDate();

  const approvedCommissions = await approveEligibleCommissions();
  const closedLeaderboards = await closeEndedLeaderboards();
  const approvedRewards = await approveEligibleChallengeRewards();
  const reminders = await sendUpcomingDueReminders();
  const overdue = await markOverdueCharges();
  const deactivationReminders = await sendDeactivationReminders();
  const deactivated = await deactivateOverdueBrands();
  // Campañas escondidas (CAMPAIGNS_ENABLED): no se avisa a nadie de una
  // campaña que no puede ver. Lo demás (bonos, descuentos temporales) sigue
  // corriendo para que las que ya existían terminen bien.
  const challengeUrgency = CAMPAIGNS_ENABLED ? await sendChallengeUrgencyReminders() : { sentCount: 0 };
  const discountBoosts = await syncDiscountBoosts();
  const campaignsStarted = CAMPAIGNS_ENABLED ? await notifyStartedCampaigns() : { notifiedCount: 0 };
  const badges = await evaluateCreatorBadges();
  const onboardingReminders = await sendOnboardingReminders();
  // Conexiones: reintenta los webhooks que no llegaron (ver
  // retryFailedDeliveries). Va acá y no en un cron propio para no sumar
  // otro a vercel.json. Un fallo acá no frena el resto del cierre diario.
  const webhookRetries = await retryFailedDeliveries().catch((err) => {
    console.error("[cron] Falló el reintento de webhooks:", err);
    return { retried: 0, succeeded: 0, pruned: 0 };
  });
  // Pedidos que siguen "Pendiente" aunque la pasarela ya los resolvió (ver
  // reconcilePendingOrders). Va antes de las facturas: un pedido que pasa
  // a Pagado acá se factura en ese mismo momento.
  const ordersReconciled = await reconcilePendingOrders().catch((err) => {
    console.error("[cron] Falló la conciliación de pedidos con las pasarelas:", err);
    return { checked: 0, updated: 0 };
  });
  // Marcas que pidieron una pasarela que ya está integrada: se les avisa
  // una vez (ver notifyGatewayReady).
  const gatewayReady = await notifyGatewayReady().catch((err) => {
    console.error("[cron] Falló el aviso de pasarelas listas:", err);
    return 0;
  });
  // Facturas de Dataico que no salieron (ver retryFailedInvoices).
  const invoiceRetries = await retryFailedInvoices().catch((err) => {
    console.error("[cron] Falló el reintento de facturas:", err);
    return { retried: 0, issued: 0 };
  });
  // Guías de Envia sin entregar: por si no llegó el aviso de Envia.
  const enviaTracking = await refreshShippedEnviaOrders().catch((err) => {
    console.error("[cron] Falló la revisión de guías de Envia:", err);
    return { checked: 0, shipped: 0, delivered: 0 };
  });

  // Pasos de contenido de tienda que quedaron a medias al publicar (por
  // ejemplo fotos que Drive no dejó bajar): se reintentan (ver data-steps).
  const dataSteps = await runDataSteps(DATA_STEPS, { budgetMs: 40_000 }).catch((err) => {
    console.error("[cron] Falló la revisión de pasos de tienda:", err);
    return [];
  });

  // Marketing automático de las tiendas que lo tienen prendido (correos de carrito abandonado, etc.).
  const marketing = await runMarketingFlows().catch((err) => {
    console.error("[cron] Falló el marketing automático:", err);
    return {};
  });

  // Correos masivos que quedaron a medias (un envío largo se parte en tramos).
  const broadcasts = await continueAllBroadcasts().catch((err) => {
    console.error("[cron] Falló la continuación de correos masivos:", err);
    return {};
  });

  const chargeResults = today === config.chargeDayOfMonth ? await runBrandCharges() : [];
  const payoutResults = today === config.payoutDayOfMonth ? await runCreatorPayouts() : [];

  return {
    ok: true,
    marketing,
    broadcasts,
    commissionsApproved: approvedCommissions.approvedCount,
    leaderboardsClosed: closedLeaderboards.closedCount,
    rewardsApproved: approvedRewards.approvedCount,
    remindersSent: reminders.sentCount,
    brandsLocked: overdue.lockedCount,
    deactivationRemindersSent: deactivationReminders.sentCount,
    brandsDeactivated: deactivated.deactivatedCount,
    challengeUrgencyPingsSent: challengeUrgency.sentCount,
    discountBoostsActivated: discountBoosts.activatedCount,
    discountBoostsReverted: discountBoosts.revertedCount,
    campaignsStartedNotified: campaignsStarted.notifiedCount,
    badgesAwarded: badges.awardedCount,
    onboardingRemindersSent: onboardingReminders.sentCount,
    webhooksRetried: webhookRetries.retried,
    webhooksRecovered: webhookRetries.succeeded,
    ordersReconciled: ordersReconciled.updated,
    gatewayReady,
    invoicesRetried: invoiceRetries.retried,
    invoicesIssued: invoiceRetries.issued,
    enviaLabelsChecked: enviaTracking.checked,
    enviaLabelsShipped: enviaTracking.shipped,
    enviaLabelsDelivered: enviaTracking.delivered,
    dataSteps: dataSteps.map((r) => `${r.id}: ${r.result}`),
    brandCharges: chargeResults.length,
    creatorPayouts: payoutResults.length,
  };
}

function isAuthorized(req: Request) {
  if (!process.env.CRON_SECRET) return false;
  const bearer = req.headers.get("authorization");
  if (bearer === `Bearer ${process.env.CRON_SECRET}`) return true;
  const custom = req.headers.get("x-cron-secret");
  if (custom === process.env.CRON_SECRET) return true;
  return false;
}

export async function GET(req: Request) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  return NextResponse.json(await runDailyJob());
}

export async function POST(req: Request) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  return NextResponse.json(await runDailyJob());
}

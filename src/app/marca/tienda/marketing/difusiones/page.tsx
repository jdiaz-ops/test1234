import Link from "next/link";
import { redirect } from "next/navigation";
import { requireBrandProfile } from "@/lib/current-brand";
import { publicStoreUrl } from "@/lib/store-url";
import { countSubscribers, listBroadcasts } from "@/server/services/store-broadcast-service";
import { BroadcastsPanel } from "@/components/portal/broadcasts-panel";

/// Mi tienda → Marketing → Correos masivos: escribir un correo y mandarlo a todos los suscritos.
export default async function BroadcastsPage() {
  const profile = await requireBrandProfile();
  if (!profile) redirect("/login");
  const [rows, subscribers] = await Promise.all([listBroadcasts(profile.id), countSubscribers(profile.id)]);
  const storeUrl = publicStoreUrl(profile) ?? "";
  const items = rows.map((r) => ({
    id: r.id,
    subject: r.subject,
    preheader: r.preheader ?? "",
    title: r.title,
    body: r.body,
    imageUrl: r.imageUrl ?? "",
    ctaLabel: r.ctaLabel,
    ctaUrl: r.ctaUrl,
    status: r.status,
    total: r.totalRecipients,
    sent: r.sent,
    failed: r.failed,
    createdAt: r.createdAt.toISOString(),
  }));

  return (
    <div className="max-w-3xl">
      <Link href="/marca/tienda/marketing" className="text-xs text-brand-ink-soft hover:underline">← Marketing</Link>
      <h1 className="mb-1 mt-2 font-display text-2xl font-semibold text-brand-ink">Correos masivos</h1>
      <p className="mb-6 text-sm text-brand-ink-soft">
        Escribe un correo y mándalo a todos los que aceptaron recibir novedades. Cada correo trae el enlace para darse de baja, y a quien se dio de baja no le llega.
        Hoy hay {subscribers} suscritos.
      </p>
      <BroadcastsPanel items={items} subscribers={subscribers} defaultUrl={storeUrl} />
    </div>
  );
}

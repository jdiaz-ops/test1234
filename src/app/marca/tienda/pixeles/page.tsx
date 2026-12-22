import { redirect } from "next/navigation";
import { requireBrandProfile } from "@/lib/current-brand";
import { SettingsShell } from "@/components/portal/settings-shell";
import { AdPixelsForm } from "@/components/portal/ad-pixels-form";
import { publicStoreUrl } from "@/lib/store-url";

export default async function TiendaPixelesPage() {
  const profile = await requireBrandProfile();
  if (!profile) redirect("/login");

  const storeUrl = publicStoreUrl(profile);
  return (
    <SettingsShell active="pixeles">
      <AdPixelsForm
        initialMetaPixelId={profile.metaPixelId ?? ""}
        initialGoogleAnalyticsId={profile.googleAnalyticsId ?? ""}
        initialTiktokPixelId={profile.tiktokPixelId ?? ""}
      />
      {storeUrl && (
        <section className="mt-8 rounded-xl border border-neutral-200 p-5">
          <h2 className="text-base font-semibold">Catálogo para Meta (Facebook e Instagram)</h2>
          <p className="mt-1 text-sm text-neutral-600">
            En Commerce Manager, crea un catálogo y agrégale una fuente de datos programada con esta dirección. Meta la lee sola cada día, así que
            los productos, precios y fotos de la tienda se actualizan solos. Los packs mayoristas no van.
          </p>
          <input readOnly value={`${storeUrl}/catalogo-meta.xml`} className="mt-3 w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 font-mono text-xs" />
        </section>
      )}
      {storeUrl && (
        <section className="mt-8 rounded-xl border border-neutral-200 p-5">
          <h2 className="text-base font-semibold">Catálogo para Google Shopping y Pinterest</h2>
          <p className="mt-1 text-sm text-neutral-600">
            En Google Merchant Center (Productos → Fuentes de datos → archivo programado) y en Pinterest (Catálogos → Fuente de datos) pega esta
            dirección: la leen solas cada día y publican tus postales en Shopping, Google Imágenes y como pines de producto. Sin los packs mayoristas.
          </p>
          <input readOnly value={`${storeUrl}/catalogo-google.xml`} className="mt-3 w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 font-mono text-xs" />
        </section>
      )}
    </SettingsShell>
  );
}

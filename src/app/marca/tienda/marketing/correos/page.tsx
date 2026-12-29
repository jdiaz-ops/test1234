import Link from "next/link";
import { redirect } from "next/navigation";
import { requireBrandProfile } from "@/lib/current-brand";
import { listFlowTemplates } from "@/server/services/marketing-template-service";
import { FlowTemplatesPanel } from "@/components/portal/flow-templates-panel";

/// Mi tienda → Marketing → Correos automáticos: ver cada correo, cambiar su texto y mandarse una prueba.
export default async function FlowTemplatesPage() {
  const profile = await requireBrandProfile();
  if (!profile) redirect("/login");
  const items = await listFlowTemplates(profile.id);
  return (
    <div className="max-w-4xl">
      <Link href="/marca/tienda/marketing" className="text-xs text-brand-ink-soft hover:underline">← Marketing</Link>
      <h1 className="mb-1 mt-2 font-display text-2xl font-semibold text-brand-ink">Correos automáticos</h1>
      <p className="mb-6 text-sm text-brand-ink-soft">
        Mira cómo queda cada correo, cambia lo que dice y mándate una prueba. Lo que dejes vacío se queda con el texto original. Cuándo sale cada uno ya está fijado y se ve debajo del nombre.
      </p>
      <FlowTemplatesPanel items={items} />
    </div>
  );
}

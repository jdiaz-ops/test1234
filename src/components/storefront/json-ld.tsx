import { jsonLdText } from "@/lib/seo-jsonld";

/// Datos estructurados de la página para Google y Pinterest (ver src/lib/seo-jsonld.ts).
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(data) }} />;
}

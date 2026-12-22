"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const LABEL = { NEW: "Nueva", STUDYING: "En estudio", DONE: "Hecha" } as const;

/// Menú para cambiar el estado de una idea del buscador (admin → Búsquedas).
export function SearchRequestStatus({ id, status }: { id: string; status: keyof typeof LABEL }) {
  const router = useRouter();
  const [value, setValue] = useState(status);
  async function change(next: keyof typeof LABEL) {
    setValue(next);
    await fetch(`/api/admin/busquedas/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next }) });
    router.refresh();
  }
  return (
    <select value={value} onChange={(e) => change(e.target.value as keyof typeof LABEL)} className="rounded border border-brand-line bg-white px-2 py-1 text-xs">
      {(Object.keys(LABEL) as (keyof typeof LABEL)[]).map((k) => (
        <option key={k} value={k}>{LABEL[k]}</option>
      ))}
    </select>
  );
}

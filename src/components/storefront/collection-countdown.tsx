"use client";

import { useEffect, useState } from "react";
import { countdownParts } from "@/lib/collection-countdown";

/// La cuenta regresiva de una colección, arriba de sus productos (ver
/// countdownEndsAt en BrandCollection). Los números arrancan ocultos y se
/// calculan al montar: el servidor no sabe en qué segundo exacto va a
/// hidratar el navegador (como CountdownFooter de los retos), y el recuadro
/// ya ocupa su lugar para que los productos no salten. Al llegar a cero
/// desaparece.
export function CollectionCountdown({ endsAt, text }: { endsAt: string; text: string }) {
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const end = new Date(endsAt).getTime();
    const id = setInterval(tick, 1000);
    function tick() {
      const ms = Math.max(0, end - Date.now());
      setLeft(ms);
      if (ms === 0) clearInterval(id);
    }
    tick();
    return () => clearInterval(id);
  }, [endsAt]);

  if (left === 0) return null;

  const { days, hours, minutes, seconds } = countdownParts(left ?? 0);
  const units = [
    { key: "d", value: days, label: days === 1 ? "día" : "días" },
    { key: "h", value: hours, label: hours === 1 ? "hora" : "horas" },
    { key: "m", value: minutes, label: "min" },
    { key: "s", value: seconds, label: "seg" },
  ];

  return (
    <section
      aria-label={text}
      className="mb-8 flex flex-col items-center gap-3 rounded-2xl bg-brand-accent-soft px-4 py-5 text-center sm:flex-row sm:justify-between sm:px-6 sm:text-left"
    >
      <p className="font-display text-base font-semibold text-brand-ink text-balance sm:text-lg">{text}</p>
      <div role="timer" className="flex gap-2 sm:gap-3">
        {units.map((u) => (
          <div key={u.key} className="flex min-w-[3.75rem] flex-col items-center rounded-xl bg-brand-surface px-2 py-2 sm:min-w-[4.5rem]">
            <span
              className={`font-display text-2xl font-semibold leading-none tabular-nums text-brand-ink sm:text-3xl ${left == null ? "invisible" : ""}`}
            >
              {String(u.value).padStart(2, "0")}
            </span>
            <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-brand-ink-soft">{u.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

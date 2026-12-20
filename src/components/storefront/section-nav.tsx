"use client";

import { useEffect, useState } from "react";

/// Barra «Detalles · Explorar · Opiniones» de la ficha: queda fija arriba al
/// bajar y lleva a cada parte (como la de Amazon). Resalta la sección que se
/// está viendo.
export function SectionNav({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  useEffect(() => {
    const targets = items.map((i) => document.getElementById(i.id)).filter((el): el is HTMLElement => el != null);
    if (targets.length === 0) return;
    const onScroll = () => {
      const line = window.innerHeight * 0.3;
      let current = targets[0].id;
      for (const el of targets) if (el.getBoundingClientRect().top <= line) current = el.id;
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [items]);
  if (items.length < 2) return null;
  return (
    <nav aria-label="Secciones del producto" className="sticky top-0 z-20 mb-6 border-y border-brand-line bg-brand-bg/95 backdrop-blur">
      <ul className="mx-auto flex max-w-[1600px] justify-around px-2 sm:justify-start sm:gap-8 sm:px-8">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className={`block border-b-2 px-3 py-3 text-sm font-medium ${active === item.id ? "border-brand-accent text-brand-accent" : "border-transparent text-brand-ink hover:text-brand-accent"}`}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

/// Foto de la vitrina optimizada por Next, con respaldo: si el optimizador no
/// responde (por ejemplo, Vercel se pasó del cupo mensual de imágenes
/// optimizadas y devuelve 402), se muestra la misma foto directo desde
/// Vercel Blob, que ya está en WebP, en vez de dejar un cuadro roto.
export function OptimizedImage({
  src,
  alt,
  className,
  sizes,
  priority,
  natural,
}: {
  src: string;
  alt: string;
  className?: string;
  sizes: string;
  priority?: boolean;
  natural?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLSpanElement>(null);

  // Si la foto falló antes de que la página se activara, el evento de error ya pasó: se revisa al montar.
  useEffect(() => {
    const img = box.current?.querySelector("img");
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);

  if (failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- respaldo sin optimizar
      <img
        src={src}
        alt={alt}
        className={natural ? `w-full h-auto block ${className ?? ""}` : `absolute inset-0 w-full h-full ${className ?? ""}`}
        loading={priority ? "eager" : "lazy"}
      />
    );
  }
  const common = { src, alt, sizes, priority, onError: () => setFailed(true) };
  return (
    <span ref={box} className="contents">
      {natural ? (
        <Image {...common} width={2000} height={1000} className={`w-full h-auto block ${className ?? ""}`} />
      ) : (
        <Image {...common} fill className={className} />
      )}
    </span>
  );
}

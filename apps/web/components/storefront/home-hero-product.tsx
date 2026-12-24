"use client";

import { useState } from "react";
import Link from "next/link";
import { Smartphone } from "lucide-react";

export function HomeHeroProduct({
  slug,
  name,
  imageUrl,
  altText,
}: {
  slug: string;
  name: string;
  imageUrl: string;
  altText: string | null;
}) {
  const [imageState, setImageState] = useState<"loading" | "ready" | "error">("loading");

  return (
    <Link
      href={`/products/${slug}`}
      className="flex w-full flex-col items-center gap-3 p-5"
    >
      <div className="relative flex h-52 w-full items-center justify-center sm:h-64 lg:h-72">
        {imageState !== "ready" && (
          <div className="flex h-32 w-32 items-center justify-center rounded-3xl border border-blue-200 bg-white/70 text-blue-700 shadow-sm">
            <Smartphone size={64} strokeWidth={1.3} aria-hidden="true" />
          </div>
        )}
        {imageState !== "error" && (
          // Product images are supplied by the catalog.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            alt={altText ?? name}
            onLoad={() => setImageState("ready")}
            onError={() => setImageState("error")}
            className={`absolute inset-0 h-full w-full object-contain ${imageState === "ready" ? "opacity-100" : "opacity-0"}`}
          />
        )}
      </div>
      <span className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm">
        {name} <span aria-hidden="true">→</span>
      </span>
    </Link>
  );
}

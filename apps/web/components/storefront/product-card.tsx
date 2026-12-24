import Link from "next/link";
import type { Product } from "@/lib/catalog";

type ProductCardProps = {
  product: Product;
};

function formatPrice(price: string) {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 2,
  }).format(Number(price));
}

export function ProductCard({ product }: ProductCardProps) {
  const variant =
    product.variants.find((item) => item.isDefault) ?? product.variants[0];

  const image =
    product.images.find((item) => item.isPrimary) ?? product.images[0];

  const regularPrice = variant ? formatPrice(variant.regularPrice) : null;

  const discountPrice = variant?.discountPrice
    ? formatPrice(variant.discountPrice)
    : null;

  return (
    <article className="group overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl">
      <Link href={`/products/${product.slug}`} className="block">
        <div className="relative aspect-square overflow-hidden bg-slate-100">
          {image ? (
            <div
              role="img"
              aria-label={image.altText ?? product.name}
              className="h-full w-full bg-contain bg-center bg-no-repeat p-5 transition duration-300 group-hover:scale-105"
              style={{
                backgroundImage: `url("${image.secureUrl}")`,
              }}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              No image available
            </div>
          )}

          {product.isFeatured && (
            <span className="absolute left-3 top-3 rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold text-white">
              Featured
            </span>
          )}
        </div>

        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold uppercase tracking-wider text-blue-600">
              {product.brand?.name ?? "Voltique"}
            </span>

            <span className="truncate text-xs text-slate-400">
              {product.category?.name}
            </span>
          </div>

          <h2 className="line-clamp-2 min-h-12 text-base font-semibold text-slate-900 transition group-hover:text-blue-600">
            {product.name}
          </h2>

          {variant ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-bold text-slate-950">
                {discountPrice ?? regularPrice}
              </span>

              {discountPrice && (
                <span className="text-sm text-slate-400 line-through">
                  {regularPrice}
                </span>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Price unavailable</p>
          )}

          <div className="border-t border-slate-100 pt-3 text-sm font-semibold text-blue-600">
            View product →
          </div>
        </div>
      </Link>
    </article>
  );
}

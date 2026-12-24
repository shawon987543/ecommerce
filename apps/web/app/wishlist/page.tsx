"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, ShoppingCart, Trash2 } from "lucide-react";
import { getAuthSessionUser } from "@/lib/api";
import { addCartItem } from "@/lib/cart";
import {
  getWishlist,
  isCustomerWishlistSession,
  removeWishlistItem,
  type WishlistItem,
} from "@/lib/wishlist";

function formatPrice(price: string) {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(Number(price));
}

export default function WishlistPage() {
  const router = useRouter();

  const [items, setItems] = useState<WishlistItem[]>([]);
  const [selectedVariants, setSelectedVariants] = useState<
    Record<string, string>
  >({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!getAuthSessionUser()) {
      router.replace(
        `/login?${new URLSearchParams({ returnTo: "/wishlist" })}`,
      );
      return;
    }

    if (!isCustomerWishlistSession()) {
      setError("Only customer accounts can access the wishlist.");
      setLoading(false);
      return;
    }

    let active = true;

    getWishlist()
      .then((wishlistItems) => {
        if (!active) return;

        setItems(wishlistItems);

        const initialSelections: Record<string, string> = {};

        wishlistItems.forEach((item) => {
          const onlyVariant = item.variants[0];

          if (item.variants.length === 1 && onlyVariant) {
            initialSelections[item.productId] = onlyVariant.id;
          }
        });

        setSelectedVariants(initialSelections);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load your wishlist.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  async function handleRemove(productId: string) {
    setBusyId(productId);
    setError("");
    setMessage("");

    try {
      const updatedItems = await removeWishlistItem(productId);
      setItems(updatedItems);
      setMessage("Product removed from your wishlist.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to remove this product.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleMoveToCart(item: WishlistItem) {
    const variantId = selectedVariants[item.productId];
    const variant = item.variants.find(
      (candidate) => candidate.id === variantId,
    );

    if (!variant) {
      setError("Please select a product variant first.");
      return;
    }

    if (variant.availableStockQuantity < 1) {
      setError("This variant is currently out of stock.");
      return;
    }

    setBusyId(item.productId);
    setError("");
    setMessage("");

    try {
      await addCartItem({
        variantId: variant.id,
        productId: item.productId,
        productName: item.name,
        productSlug: item.slug,
        variantName: variant.name,
        sku: variant.sku,
        unitPrice: variant.discountPrice ?? variant.regularPrice,
        imageUrl: item.imageUrl,
        availableStockQuantity: variant.availableStockQuantity,
        quantity: 1,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to add this product to cart.",
      );
      setBusyId(null);
      return;
    }

    try {
      const updatedItems = await removeWishlistItem(item.productId);
      setItems(updatedItems);
      setMessage(`${item.name} moved to your cart.`);
    } catch {
      setMessage(
        `${item.name} was added to your cart, but could not be removed from your wishlist.`,
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
              <Link href="/" className="hover:text-blue-600">
                Home
              </Link>
              <span>/</span>
              <span>Wishlist</span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-slate-950">
              My Wishlist
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Products you have saved for later.
            </p>
          </div>

          <Link
            href="/products"
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-600 hover:text-blue-600"
          >
            Continue Shopping
          </Link>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
          >
            {message}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Loading your wishlist...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
            <Heart className="mx-auto size-12 text-slate-300" />

            <h2 className="mt-4 text-xl font-semibold text-slate-900">
              Your wishlist is empty
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              Save products you like and find them here later.
            </p>

            <Link
              href="/products"
              className="mt-6 inline-flex rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Explore Products
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => {
              const selectedVariant = item.variants.find(
                (variant) =>
                  variant.id === selectedVariants[item.productId],
              );

              const availableVariants = item.variants.filter(
                (variant) => variant.availableStockQuantity > 0,
              );

              const isBusy = busyId === item.productId;

              return (
                <article
                  key={item.productId}
                  className="grid gap-5 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-[160px_1fr] lg:grid-cols-[180px_1fr]"
                >
                  <Link
                    href={`/products/${item.slug}`}
                    className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-slate-50"
                  >
                    {item.imageUrl ? (
                      <div
                        role="img"
                        aria-label={item.name}
                        className="h-full w-full bg-contain bg-center bg-no-repeat"
                        style={{
                          backgroundImage: `url("${item.imageUrl}")`,
                        }}
                      />
                    ) : (
                      <span className="text-sm text-slate-400">
                        No image
                      </span>
                    )}
                  </Link>

                  <div className="flex min-w-0 flex-col">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <Link
                          href={`/products/${item.slug}`}
                          className="text-lg font-semibold text-slate-950 hover:text-blue-600"
                        >
                          {item.name}
                        </Link>

                        <p className="mt-1 text-xs text-slate-500">
                          SKU: {item.sku}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRemove(item.productId)}
                        aria-label={`Remove ${item.name} from wishlist`}
                        className="inline-flex items-center gap-2 text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
                      >
                        <Trash2 className="size-4" />
                        Remove
                      </button>
                    </div>

                    {!item.isAvailable && (
                      <p className="mt-3 text-sm font-semibold text-red-600">
                        Currently unavailable
                      </p>
                    )}

                    {item.variants.length > 1 && (
                      <div className="mt-4 max-w-sm">
                        <label
                          htmlFor={`variant-${item.productId}`}
                          className="mb-2 block text-sm font-medium text-slate-700"
                        >
                          Select variant
                        </label>

                        <select
                          id={`variant-${item.productId}`}
                          value={selectedVariants[item.productId] ?? ""}
                          onChange={(event) =>
                            setSelectedVariants((current) => ({
                              ...current,
                              [item.productId]: event.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500"
                        >
                          <option value="">Choose a variant</option>

                          {item.variants.map((variant) => (
                            <option
                              key={variant.id}
                              value={variant.id}
                              disabled={variant.availableStockQuantity < 1}
                            >
                              {variant.name} — {variant.sku}
                              {variant.availableStockQuantity < 1
                                ? " (Out of stock)"
                                : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {selectedVariant && (
                      <div className="mt-4">
                        <span className="text-xl font-bold text-slate-950">
                          {formatPrice(
                            selectedVariant.discountPrice ??
                              selectedVariant.regularPrice,
                          )}
                        </span>

                        {selectedVariant.discountPrice &&
                          Number(selectedVariant.discountPrice) <
                            Number(selectedVariant.regularPrice) && (
                            <span className="ml-2 text-sm text-slate-400 line-through">
                              {formatPrice(selectedVariant.regularPrice)}
                            </span>
                          )}

                        <p className="mt-1 text-xs text-slate-500">
                          {selectedVariant.availableStockQuantity > 0
                            ? `${selectedVariant.availableStockQuantity} available`
                            : "Out of stock"}
                        </p>
                      </div>
                    )}

                    <div className="mt-auto pt-5">
                      <button
                        type="button"
                        disabled={
                          isBusy ||
                          !item.isAvailable ||
                          !selectedVariant ||
                          selectedVariant.availableStockQuantity < 1
                        }
                        onClick={() => handleMoveToCart(item)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                      >
                        <ShoppingCart className="size-4" />
                        {isBusy ? "Please wait..." : "Move to Cart"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

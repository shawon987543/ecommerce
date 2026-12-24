"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CART_UPDATED_EVENT,
  dismissCartSyncWarnings,
  getCart,
  getCartSyncWarnings,
  getCartItemCount,
  getCartSubtotal,
  loadCartForCurrentUser,
  removeCartItem,
  updateCartItem,
  type CartItem,
} from "@/lib/cart";

function formatPrice(value: number | string): string {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

export default function CartPage() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);

  const refreshCart = useCallback(() => {
    setItems(getCart());
    setWarnings(getCartSyncWarnings());
    setReady(true);
  }, []);

  useEffect(() => {
    let active = true;

    void loadCartForCurrentUser()
      .then((cartItems) => {
        if (active) {
          setItems(cartItems);
          setWarnings(getCartSyncWarnings());
          setError("");
        }
      })
      .catch((err) => {
        if (active) {
          setItems(getCart());
          setError(
            err instanceof Error ? err.message : "Unable to load your saved cart.",
          );
        }
      })
      .finally(() => {
        if (active) setReady(true);
      });

    window.addEventListener(CART_UPDATED_EVENT, refreshCart);

    return () => {
      active = false;
      window.removeEventListener(CART_UPDATED_EVENT, refreshCart);
    };
  }, [refreshCart]);

  async function handleQuantityChange(variantId: string, quantity: number) {
    try {
      const updated = await updateCartItem(variantId, quantity);
      setItems(updated);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update quantity.",
      );
    }
  }

  async function handleRemove(variantId: string) {
    try {
      const updated = await removeCartItem(variantId);
      setItems(updated);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove this item.",
      );
    }
  }

  const subtotal = getCartSubtotal(items);
  const itemCount = getCartItemCount(items);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link href="/" className="text-2xl font-black tracking-tight">
            Voltique<span className="text-blue-600">.</span>
          </Link>

          <nav className="flex items-center gap-5 text-sm font-medium">
            <Link
              href="/products"
              className="text-slate-600 hover:text-blue-600"
            >
              Products
            </Link>
            <Link
              href="/account"
              className="text-slate-600 hover:text-blue-600"
            >
              Account
            </Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-10">
        <div className="mb-8">
          <p className="text-sm font-medium uppercase tracking-widest text-slate-500">
            Shopping
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Your Cart</h1>
          <p className="mt-2 text-sm text-slate-500">
            Review your selected products before checkout.
          </p>
        </div>

        {warnings.length > 0 && (
          <div role="status" className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <p className="font-semibold">Some cart items could not be merged.</p>
            <ul className="mt-1 list-disc pl-5">
              {warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
            <button
              type="button"
              className="mt-2 underline"
              onClick={() => {
                dismissCartSyncWarnings();
                setWarnings([]);
              }}
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {!ready ? (
          <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-500">
            Loading your cart...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
            <h2 className="text-xl font-semibold">Your cart is empty</h2>
            <p className="mt-2 text-sm text-slate-500">
              Browse our products and add something to your cart.
            </p>
            <Link
              href="/products"
              className="mt-6 inline-flex rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Browse products
            </Link>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b p-5">
                <h2 className="font-semibold">Cart items</h2>
                <span className="text-sm text-slate-500">
                  {itemCount} {itemCount === 1 ? "item" : "items"}
                </span>
              </div>

              <div className="divide-y divide-slate-200">
                {items.map((item) => (
                  <article
                    key={item.variantId}
                    className="flex flex-col gap-4 p-5 sm:flex-row"
                  >
                    <div
                      role={item.imageUrl ? "img" : undefined}
                      aria-label={item.imageUrl ? item.productName : undefined}
                      className="size-24 shrink-0 rounded-lg border border-slate-100 bg-slate-50 bg-contain bg-center bg-no-repeat"
                      style={
                        item.imageUrl
                          ? {
                              backgroundImage: `url("${item.imageUrl}")`,
                            }
                          : undefined
                      }
                    >
                      {!item.imageUrl && (
                        <span className="flex h-full items-center justify-center text-xs text-slate-400">
                          No image
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/products/${item.productSlug}`}
                        className="font-semibold hover:text-blue-600"
                      >
                        {item.productName}
                      </Link>

                      <p className="mt-1 text-sm text-slate-500">
                        {item.variantName}
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        SKU: {item.sku}
                      </p>

                      <p className="mt-2 text-sm font-medium">
                        {formatPrice(Number(item.unitPrice))}
                      </p>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center rounded-lg border border-slate-200">
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${item.productName}`}
                            disabled={item.quantity <= 1}
                            onClick={() =>
                              handleQuantityChange(
                                item.variantId,
                                item.quantity - 1,
                              )
                            }
                            className="px-3 py-2 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                          >
                            −
                          </button>

                          <span
                            aria-live="polite"
                            className="min-w-10 px-2 text-center text-sm font-semibold"
                          >
                            {item.quantity}
                          </span>

                          <button
                            type="button"
                            aria-label={`Increase quantity of ${item.productName}`}
                            disabled={
                              item.quantity >= item.availableStockQuantity
                            }
                            onClick={() =>
                              handleQuantityChange(
                                item.variantId,
                                item.quantity + 1,
                              )
                            }
                            className="px-3 py-2 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                          >
                            +
                          </button>
                        </div>

                        <div className="flex items-center gap-4">
                          <p className="font-semibold">
                            {formatPrice(
                              Number(item.unitPrice) * item.quantity,
                            )}
                          </p>

                          <button
                            type="button"
                            onClick={() => handleRemove(item.variantId)}
                            className="text-sm font-medium text-red-600 hover:text-red-700"
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      {item.quantity >= item.availableStockQuantity && (
                        <p className="mt-2 text-xs text-amber-600">
                          Current displayed stock limit reached. Final
                          availability is verified at checkout.
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>

              <div className="border-t p-5">
                <Link
                  href="/products"
                  className="text-sm font-medium text-blue-600 hover:underline"
                >
                  Continue shopping
                </Link>
              </div>
            </section>

            <aside className="h-fit rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-semibold">Order summary</h2>

              <div className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Items</span>
                  <span>{itemCount}</span>
                </div>

                <div className="flex justify-between text-slate-600">
                  <span>Subtotal (estimated)</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>

                <div className="flex justify-between text-slate-600">
                  <span>Shipping</span>
                  <span>Calculated at checkout</span>
                </div>
              </div>

              <div className="my-5 border-t border-slate-200" />

              <div className="flex items-center justify-between">
                <span className="font-semibold">Estimated total</span>
                <span className="text-xl font-bold">
                  {formatPrice(subtotal)}
                </span>
              </div>

              <p className="mt-3 text-xs leading-5 text-slate-500">
                Prices and stock shown here are saved product information. The
                server will verify current prices and available stock before
                creating your order.
              </p>

              <Link
                href="/checkout"
                className="mt-6 flex w-full items-center justify-center rounded-lg bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Proceed to checkout
              </Link>
            </aside>
          </div>
        )}
      </section>
    </main>
  );
}

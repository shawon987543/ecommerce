"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart, ShoppingCart, UserRound } from "lucide-react";
import {
  AUTH_SESSION_UPDATED_EVENT,
  getAuthSessionUser,
} from "@/lib/api";
import {
  CART_UPDATED_EVENT,
  getCart,
  getCartItemCount,
  loadCartForCurrentUser,
} from "@/lib/cart";
import {
  getWishlist,
  isCustomerWishlistSession,
  WISHLIST_UPDATED_EVENT,
} from "@/lib/wishlist";

export function StoreHeader() {
  const [cartCount, setCartCount] = useState(0);
  const [wishlistCount, setWishlistCount] = useState(0);
  const [customerEmail, setCustomerEmail] = useState<string | null>(null);

  useEffect(() => {
    function updateCustomer() {
      const user = getAuthSessionUser();
      setCustomerEmail(
        user?.role === "CUSTOMER" ? (user.email ?? "Customer") : null,
      );
    }

    updateCustomer();
    window.addEventListener(AUTH_SESSION_UPDATED_EVENT, updateCustomer);
    window.addEventListener("storage", updateCustomer);
    return () => {
      window.removeEventListener(AUTH_SESSION_UPDATED_EVENT, updateCustomer);
      window.removeEventListener("storage", updateCustomer);
    };
  }, []);

  useEffect(() => {
    function updateCartCount() {
      setCartCount(getCartItemCount(getCart()));
    }

    function reloadCart() {
      updateCartCount();
      void loadCartForCurrentUser()
        .then((items) => setCartCount(getCartItemCount(items)))
        .catch(updateCartCount);
    }

    reloadCart();

    window.addEventListener(CART_UPDATED_EVENT, updateCartCount);
    window.addEventListener(AUTH_SESSION_UPDATED_EVENT, reloadCart);
    window.addEventListener("storage", reloadCart);

    return () => {
      window.removeEventListener(CART_UPDATED_EVENT, updateCartCount);
      window.removeEventListener(AUTH_SESSION_UPDATED_EVENT, reloadCart);
      window.removeEventListener("storage", reloadCart);
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function updateWishlistCount() {
      if (!isCustomerWishlistSession()) {
        setWishlistCount(0);
        return;
      }

      try {
        const items = await getWishlist();

        if (active) {
          setWishlistCount(items.length);
        }
      } catch {
        if (active) {
          setWishlistCount(0);
        }
      }
    }

    void updateWishlistCount();

    window.addEventListener(
      WISHLIST_UPDATED_EVENT,
      updateWishlistCount,
    );

    return () => {
      active = false;
      window.removeEventListener(
        WISHLIST_UPDATED_EVENT,
        updateWishlistCount,
      );
    };
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-slate-50/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="text-2xl font-black tracking-tight text-slate-950"
          aria-label="Voltique home"
        >
          Voltique<span className="text-blue-600">.</span>
        </Link>

        <form
          action="/products"
          method="GET"
          className="order-3 w-full sm:order-none sm:w-auto sm:flex-1 sm:px-8 sm:max-w-xl"
        >
          <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
            <input
              type="search"
              name="search"
              placeholder="Search smartphones, laptops, accessories..."
              aria-label="Search products"
              className="min-w-0 flex-1 bg-transparent px-4 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400"
            />

            <button
              type="submit"
              className="bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Search
            </button>
          </div>
        </form>

        <nav
          aria-label="Main navigation"
          className="flex items-center gap-4 text-sm font-medium text-slate-600"
        >
          <Link
            href="/products"
            className="hidden transition hover:text-blue-600 sm:inline"
          >
            Products
          </Link>

          <Link
            href="/wishlist"
            className="relative inline-flex items-center gap-2 transition hover:text-blue-600"
            aria-label={`Wishlist, ${wishlistCount} items`}
          >
            <Heart className="size-5" />
            <span>Wishlist</span>
            <span className="flex min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {wishlistCount}
            </span>
          </Link>

          <Link
            href="/cart"
            className="relative inline-flex items-center gap-2 transition hover:text-blue-600"
            aria-label={`Shopping cart, ${cartCount} items`}
          >
            <ShoppingCart className="size-5" />
            <span>Cart</span>
            <span className="flex min-w-5 items-center justify-center rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {cartCount}
            </span>
          </Link>

          {customerEmail ? (
            <Link
              href="/account"
              aria-label={`Customer profile: ${customerEmail}`}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white p-1 pr-3 text-slate-900 hover:border-blue-600"
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                <UserRound className="size-4" aria-hidden="true" />
              </span>
              <span className="max-w-28 truncate">
                {customerEmail.split("@")[0]}
              </span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-lg border border-slate-200 px-4 py-2.5 transition hover:border-blue-600 hover:text-blue-600"
            >
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

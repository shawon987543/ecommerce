"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { CART_UPDATED_EVENT, getCart, getCartItemCount } from "@/lib/cart";

export function StoreHeader() {
  const [cartCount, setCartCount] = useState(0);

  useEffect(() => {
    function updateCartCount() {
      setCartCount(getCartItemCount(getCart()));
    }

    updateCartCount();
    window.addEventListener(CART_UPDATED_EVENT, updateCartCount);

    return () => {
      window.removeEventListener(CART_UPDATED_EVENT, updateCartCount);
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

          <Link href="/account" className="transition hover:text-blue-600">
            Account
          </Link>

          <Link
            href="/login"
            className="rounded-lg border border-slate-200 px-4 py-2.5 transition hover:border-blue-600 hover:text-blue-600"
          >
            Sign in
          </Link>
        </nav>
      </div>
    </header>
  );
}

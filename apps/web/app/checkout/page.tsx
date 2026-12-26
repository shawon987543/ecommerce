"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserRole } from "@packages/shared";
import { apiFetch, clearAuthSession, getAuthSessionUser } from "@/lib/api";
import {
  getCart,
  getCartSubtotal,
  clearCart,
  clearCustomerCart,
  loadCartForCurrentUser,
  type CartItem,
} from "@/lib/cart";

type Address = {
  id: string;
  label: "HOME" | "OFFICE" | "OTHER";
  recipientName: string;
  phoneNumber: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  postalCode: string;
  country: string;
  isDefault: boolean;
};

type CreatedOrder = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  total: string;
};

type CouponValidation = {
  valid: boolean;
  code: string;
  type: "PERCENTAGE" | "FIXED_AMOUNT";
  value: string | number;
  subtotal: string | number;
  discountAmount: string | number;
  payableAmount: string | number;
};

const CHECKOUT_KEY_PREFIX = "voltique:checkout-idempotency:";
const SHIPPING_COST = 120;

async function readError(response: Response): Promise<string> {
  const body = await response.json().catch(() => null);
  const message = body?.message;

  if (Array.isArray(message)) return message.join(", ");
  return typeof message === "string" ? message : "Checkout failed.";
}

function formatPrice(value: string | number): string {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function getCheckoutKey(
  addressId: string,
  items: CartItem[],
  paymentMethod: "COD" | "ONLINE",
  couponCode: string,
): { storageKey: string; idempotencyKey: string } {
  const payload = {
    addressId,
    paymentMethod,
    couponCode: couponCode.trim().toUpperCase() || null,
    items: items
      .map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
      }))
      .sort((a, b) => a.variantId.localeCompare(b.variantId)),
  };

  const fingerprint = JSON.stringify(payload);
  const storageKey = `${CHECKOUT_KEY_PREFIX}${encodeURIComponent(fingerprint)}`;

  let idempotencyKey = localStorage.getItem(storageKey);

  if (!idempotencyKey) {
    idempotencyKey = crypto.randomUUID();
    localStorage.setItem(storageKey, idempotencyKey);
  }

  return { storageKey, idempotencyKey };
}

export default function CheckoutPage() {
  const router = useRouter();

  const [items, setItems] = useState<CartItem[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "ONLINE">("COD");
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidation | null>(
    null,
  );
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadCheckout = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const cartItems = await loadCartForCurrentUser();
      setItems(cartItems);

      if (cartItems.length === 0) {
        router.replace("/cart");
        return;
      }

      const response = await apiFetch("/users/me/addresses");

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      const data: Address[] = await response.json();
      setAddresses(data);

      const defaultAddress = data.find((address) => address.isDefault);

      setSelectedAddressId((current) => {
        if (current && data.some((address) => address.id === current)) {
          return current;
        }

        return defaultAddress?.id ?? data[0]?.id ?? "";
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to prepare checkout.",
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const user = getAuthSessionUser();

    if (!user) {
      router.replace("/login");
      return;
    }

    if (user.role !== UserRole.CUSTOMER) {
      router.replace(
        user.role === UserRole.ADMIN ? "/admin/orders" : "/account",
      );
      return;
    }

    void loadCheckout();
  }, [loadCheckout, router]);

  async function handleApplyCoupon() {
    const code = couponCode.trim().toUpperCase();

    if (!code) {
      setCouponError("Please enter a coupon code.");
      return;
    }

    setCouponLoading(true);
    setCouponError("");
    setAppliedCoupon(null);

    try {
      const currentItems = getCart();
      const currentSubtotal = getCartSubtotal(currentItems);

      const response = await apiFetch("/coupons/validate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          code,
          subtotal: currentSubtotal,
        }),
      });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      const result: CouponValidation = await response.json();

      if (!result.valid) {
        throw new Error("This coupon is not valid.");
      }

      setCouponCode(code);
      setAppliedCoupon(result);
    } catch (err) {
      setCouponError(
        err instanceof Error ? err.message : "Unable to validate coupon.",
      );
    } finally {
      setCouponLoading(false);
    }
  }

  async function handleCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) return;

    const currentItems = getCart();

    if (currentItems.length === 0) {
      setError("Your cart is empty.");
      router.replace("/cart");
      return;
    }

    if (!selectedAddressId) {
      setError("Please select a delivery address.");
      return;
    }

    if (
      currentItems.some(
        (item) =>
          !Number.isInteger(item.quantity) ||
          item.quantity < 1 ||
          !item.variantId,
      )
    ) {
      setError("Your cart contains invalid items. Please review your cart.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const normalizedCouponCode = appliedCoupon?.code ?? "";

      const { storageKey, idempotencyKey } = getCheckoutKey(
        selectedAddressId,
        currentItems,
        paymentMethod,
        normalizedCouponCode,
      );

      const response = await apiFetch("/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          idempotencyKey,
          addressId: selectedAddressId,
          paymentMethod,
          couponCode: normalizedCouponCode || undefined,
          items: currentItems.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
          })),
        }),
      });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      const order: CreatedOrder = await response.json();

      if (paymentMethod === "ONLINE") {
        const paymentResponse = await apiFetch(
          `/payments/sslcommerz/orders/${order.id}/session`,
          { method: "POST" },
        );

        if (!paymentResponse.ok) {
          throw new Error(await readError(paymentResponse));
        }

        const payment: { gatewayPageUrl?: string } =
          await paymentResponse.json();
        if (!payment.gatewayPageUrl) {
          throw new Error("The payment gateway did not return a checkout URL.");
        }

        try {
          await clearCustomerCart();
        } catch {
          // The order already exists even if cart cleanup fails.
          clearCart();
        }
        localStorage.removeItem(storageKey);
        window.location.assign(payment.gatewayPageUrl);
        return;
      }

      // Keep the idempotency key until the order response is received.
      // A network retry before success will reuse the same key.
      try {
        await clearCustomerCart();
      } catch {
        // The order already exists even if cart cleanup fails.
        clearCart();
      }
      localStorage.removeItem(storageKey);

      router.replace(
        `/account/orders?placed=${encodeURIComponent(order.orderNumber)}`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to place your order. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const subtotal = getCartSubtotal(items);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link href="/" className="text-2xl font-black tracking-tight">
            Voltique<span className="text-blue-600">.</span>
          </Link>

          <nav className="flex items-center gap-5 text-sm font-medium">
            <Link href="/cart" className="text-slate-600 hover:text-blue-600">
              Cart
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
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Checkout</h1>
          <p className="mt-2 text-sm text-slate-500">
            Select your delivery address and confirm your order.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-500">
            Preparing checkout...
          </div>
        ) : (
          <form
            onSubmit={handleCheckout}
            className="grid gap-8 lg:grid-cols-[1fr_380px]"
          >
            <section className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">Delivery address</h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Choose where your order should be delivered.
                    </p>
                  </div>

                  <Link
                    href="/account/addresses"
                    className="text-sm font-semibold text-blue-600 hover:underline"
                  >
                    Manage addresses
                  </Link>
                </div>

                {addresses.length === 0 ? (
                  <div className="mt-5 rounded-lg border border-dashed p-6 text-center">
                    <p className="font-medium">No saved address</p>
                    <p className="mt-2 text-sm text-slate-500">
                      Add a delivery address before placing your order.
                    </p>
                    <Link
                      href="/account/addresses"
                      className="mt-4 inline-flex rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      Add an address
                    </Link>
                  </div>
                ) : (
                  <div className="mt-5 space-y-3">
                    {addresses.map((address) => (
                      <label
                        key={address.id}
                        className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition ${
                          selectedAddressId === address.id
                            ? "border-blue-600 bg-blue-50/60"
                            : "border-slate-200 hover:border-slate-400"
                        }`}
                      >
                        <input
                          type="radio"
                          name="deliveryAddress"
                          value={address.id}
                          checked={selectedAddressId === address.id}
                          onChange={() => setSelectedAddressId(address.id)}
                          className="mt-1 size-4 accent-blue-600"
                        />

                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2 font-semibold">
                            {address.recipientName}
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              {address.label}
                            </span>
                            {address.isDefault && (
                              <span className="text-xs font-medium text-emerald-700">
                                Default
                              </span>
                            )}
                          </span>

                          <span className="mt-1 block text-sm text-slate-600">
                            {address.phoneNumber}
                          </span>

                          <span className="mt-1 block text-sm text-slate-600">
                            {address.addressLine1}
                            {address.addressLine2
                              ? `, ${address.addressLine2}`
                              : ""}
                          </span>

                          <span className="mt-1 block text-sm text-slate-600">
                            {[address.city, address.state, address.postalCode]
                              .filter(Boolean)
                              .join(", ")}
                            , {address.country}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-lg font-semibold">Payment method</h2>

                <div className="mt-4 space-y-3">
                  <label
                    className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${paymentMethod === "COD" ? "border-emerald-500 bg-emerald-50" : "border-slate-200"}`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="COD"
                      checked={paymentMethod === "COD"}
                      onChange={() => setPaymentMethod("COD")}
                      className="mt-1 size-4 accent-emerald-600"
                    />
                    <span>
                      <span className="block font-semibold">
                        Cash on Delivery (COD)
                      </span>
                      <span className="mt-1 block text-sm text-slate-600">
                        Pay when your order is delivered.
                      </span>
                    </span>
                  </label>

                  <label
                    className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${paymentMethod === "ONLINE" ? "border-blue-500 bg-blue-50" : "border-slate-200"}`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="ONLINE"
                      checked={paymentMethod === "ONLINE"}
                      onChange={() => setPaymentMethod("ONLINE")}
                      className="mt-1 size-4 accent-blue-600"
                    />
                    <span>
                      <span className="block font-semibold">
                        Online Payment
                      </span>
                      <span className="mt-1 block text-sm text-slate-600">
                        Pay securely through SSLCOMMERZ.
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-lg font-semibold">Items in your order</h2>

                <div className="mt-4 divide-y divide-slate-100">
                  {items.map((item) => (
                    <div
                      key={item.variantId}
                      className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {item.productName}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {item.variantName} · {item.sku}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Quantity: {item.quantity}
                        </p>
                      </div>

                      <p className="shrink-0 text-sm font-semibold">
                        {formatPrice(Number(item.unitPrice) * item.quantity)}
                      </p>
                    </div>
                  ))}
                </div>

                <Link
                  href="/cart"
                  className="mt-5 inline-flex text-sm font-semibold text-blue-600 hover:underline"
                >
                  Edit cart
                </Link>
              </div>
            </section>

            <aside className="h-fit rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-semibold">Order summary</h2>

              <div className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Items</span>
                  <span>
                    {items.reduce((total, item) => total + item.quantity, 0)}
                  </span>
                </div>

                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>

                <div className="flex justify-between text-slate-600">
                  <span>Shipping</span>
                  <span>{formatPrice(SHIPPING_COST)}</span>
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">Have a coupon?</h3>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponCode}
                      onChange={(event) => {
                        setCouponCode(event.target.value.toUpperCase());
                        setAppliedCoupon(null);
                        setCouponError("");
                      }}
                      placeholder="Enter coupon code"
                      disabled={couponLoading || submitting}
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-blue-500"
                    />

                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      disabled={
                        couponLoading || submitting || !couponCode.trim()
                      }
                      className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {couponLoading ? "Checking..." : "Apply"}
                    </button>
                  </div>

                  {couponError && (
                    <p role="alert" className="text-xs text-red-600">
                      {couponError}
                    </p>
                  )}

                  {appliedCoupon && (
                    <div className="flex items-center justify-between text-sm text-emerald-700">
                      <span>{appliedCoupon.code} applied</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedCoupon(null);
                          setCouponCode("");
                          setCouponError("");
                        }}
                        className="font-semibold underline"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="my-5 border-t border-slate-200" />

              {appliedCoupon && (
                <div className="mb-3 flex justify-between text-sm text-emerald-700">
                  <span>Discount ({appliedCoupon.code})</span>
                  <span>-{formatPrice(appliedCoupon.discountAmount)}</span>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="font-semibold">Total</span>
                <span className="text-xl font-bold">
                  {formatPrice(
                    Number(appliedCoupon?.payableAmount ?? subtotal) +
                      SHIPPING_COST,
                  )}
                </span>
              </div>

              <p className="mt-4 text-xs leading-5 text-slate-500">
                Final price and available stock will be verified by the server.
                Stock is reserved only after the order is created successfully.
              </p>

              <button
                type="submit"
                disabled={
                  submitting ||
                  loading ||
                  items.length === 0 ||
                  addresses.length === 0 ||
                  !selectedAddressId
                }
                className="mt-6 w-full rounded-lg bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting
                  ? "Processing..."
                  : paymentMethod === "ONLINE"
                    ? "Continue to Online Payment"
                    : "Place COD order"}
              </button>

              <p className="mt-3 text-center text-xs text-slate-500">
                Your checkout request is protected against duplicate retries.
              </p>
            </aside>
          </form>
        )}
      </section>
    </main>
  );
}

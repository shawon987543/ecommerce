"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, clearAuthSession } from "@/lib/api";

type OrderItem = {
  id: string;
  productId: string;
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  quantity: number;
  unitPrice: string;
  subtotal: string;
};

type Order = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  subtotal: string;
  shippingCost: string;
  total: string;
  createdAt: string;
  paidAt: string | null;
  cancelledAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  items: OrderItem[];
};

type ReturnRequest = {
  id: string;
  orderId: string;
  orderItemId: string;
  quantity: number;
  restockableQuantity: number;
  reason: string;
  status: string;
  inspectionNotes: string | null;
  createdAt: string;
  orderItem?: OrderItem;
};

type PaginatedResponse<T> = {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type SelectedReturnItem = OrderItem & {
  orderNumber: string;
};

async function readError(response: Response): Promise<string> {
  const body = await response.json().catch(() => null);
  const message = body?.message;

  if (Array.isArray(message)) {
    return message.join(", ");
  }

  return typeof message === "string" ? message : "Request failed.";
}

function formatPrice(value: string | number): string {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString("en-BD", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusClass(status: string): string {
  switch (status) {
    case "DELIVERED":
    case "PAID":
    case "RESTOCKED":
      return "bg-emerald-100 text-emerald-800";
    case "PROCESSING":
    case "SHIPPED":
    case "APPROVED":
    case "INSPECTED":
    case "REFUND_PENDING":
      return "bg-blue-100 text-blue-800";
    case "PENDING_PAYMENT":
    case "PENDING":
    case "REQUESTED":
      return "bg-amber-100 text-amber-800";
    case "CANCELLED":
    case "EXPIRED":
    case "FAILED":
    case "REJECTED":
    case "CLOSED":
      return "bg-red-100 text-red-800";
    default:
      return "bg-gray-100 text-gray-700";
  }
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusClass(status)}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

export default function CustomerOrdersPage() {
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [warning, setWarning] = useState("");

  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<SelectedReturnItem | null>(
    null,
  );
  const [returnQuantity, setReturnQuantity] = useState("1");
  const [returnReason, setReturnReason] = useState("");
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [ordersResponse, returnsResponse] = await Promise.all([
        apiFetch("/orders/mine?page=1&limit=50"),
        apiFetch("/orders/returns/mine?page=1&limit=50"),
      ]);

      if (ordersResponse.status === 401 || returnsResponse.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!ordersResponse.ok) {
        throw new Error(await readError(ordersResponse));
      }

      if (!returnsResponse.ok) {
        throw new Error(await readError(returnsResponse));
      }

      const ordersPayload: PaginatedResponse<Order> =
        await ordersResponse.json();
      const returnsPayload: PaginatedResponse<ReturnRequest> =
        await returnsResponse.json();

      setOrders(ordersPayload.data ?? []);
      setReturns(returnsPayload.data ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load your orders.",
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderNumber = params.get("placed");
    const payment = params.get("payment");

    if (!orderNumber) return;

    switch (payment) {
      case "success":
        setSuccess(
          `Payment for order ${orderNumber} was verified successfully.`,
        );
        break;
      case "failed":
        setError(
          `Payment for order ${orderNumber} failed. You can place a new order.`,
        );
        break;
      case "pending":
        setWarning(
          `Payment for order ${orderNumber} is still pending. Please wait for confirmation.`,
        );
        break;
      case "review":
        setWarning(
          `Payment for order ${orderNumber} requires manual verification. Please contact support before attempting another payment.`,
        );
        break;
      default:
        setSuccess(
          `Order ${orderNumber} placed successfully using Cash on Delivery.`,
        );
    }
  }, []);

  async function handleCancelOrder(order: Order) {
    const confirmed = window.confirm(
      `Are you sure you want to cancel order ${order.orderNumber}?`,
    );

    if (!confirmed) return;

    setBusyOrderId(order.id);
    setError("");
    setSuccess("");
    setWarning("");

    try {
      const response = await apiFetch(`/orders/${order.id}/cancel`, {
        method: "PATCH",
      });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setSuccess(`Order ${order.orderNumber} was cancelled.`);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to cancel this order.",
      );
    } finally {
      setBusyOrderId(null);
    }
  }

  function openReturnForm(order: Order, item: OrderItem) {
    setSelectedItem({
      ...item,
      orderNumber: order.orderNumber,
    });
    setReturnQuantity("1");
    setReturnReason("");
    setError("");
    setSuccess("");
    setWarning("");
  }

  async function handleReturnSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedItem) return;

    const quantity = Number(returnQuantity);
    const reason = returnReason.trim();

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > selectedItem.quantity
    ) {
      setError("Enter a valid return quantity.");
      return;
    }

    if (reason.length < 3) {
      setError("Return reason must contain at least 3 characters.");
      return;
    }

    setSubmittingReturn(true);
    setError("");
    setSuccess("");
    setWarning("");

    try {
      const response = await apiFetch("/orders/returns", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          orderItemId: selectedItem.id,
          quantity,
          reason,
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

      setSelectedItem(null);
      setSuccess(`Return request submitted for ${selectedItem.productName}.`);

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to submit your return request.",
      );
    } finally {
      setSubmittingReturn(false);
    }
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link href="/" className="text-2xl font-bold tracking-tight">
            voltique<span className="text-muted-foreground">.</span>
          </Link>

          <nav className="flex items-center gap-5 text-sm">
            <Link
              href="/"
              className="text-muted-foreground hover:text-foreground"
            >
              Home
            </Link>
            <Link
              href="/account"
              className="text-muted-foreground hover:text-foreground"
            >
              My Account
            </Link>
            <Link
              href="/account/addresses"
              className="text-muted-foreground hover:text-foreground"
            >
              Addresses
            </Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-10">
        <div className="mb-8">
          <p className="mb-2 text-sm font-medium uppercase tracking-widest text-muted-foreground">
            Customer account
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">My Orders</h1>
          <p className="mt-2 text-muted-foreground">
            Track orders, cancel eligible purchases and manage product returns.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {warning && (
          <div
            role="status"
            className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          >
            {warning}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {success}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border p-8 text-sm text-muted-foreground">
            Loading your orders...
          </div>
        ) : (
          <div className="space-y-6">
            {orders.length === 0 ? (
              <div className="rounded-xl border px-6 py-16 text-center">
                <h2 className="text-lg font-semibold">No orders yet</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Your purchases will appear here.
                </p>
                <Link
                  href="/products"
                  className="mt-5 inline-flex rounded-lg bg-foreground px-5 py-2.5 text-sm font-medium text-background"
                >
                  Browse products
                </Link>
              </div>
            ) : (
              orders.map((order) => (
                <article
                  key={order.id}
                  className="overflow-hidden rounded-xl border bg-card"
                >
                  <div className="flex flex-col gap-4 border-b p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-wider text-muted-foreground">
                        Order number
                      </p>
                      <h2 className="mt-1 font-semibold">
                        {order.orderNumber}
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Placed {formatDate(order.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <StatusBadge status={order.status} />
                      <StatusBadge status={order.paymentStatus} />
                    </div>
                  </div>

                  <div className="space-y-4 p-5">
                    {order.items?.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-3 border-b pb-4 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <h3 className="font-medium">{item.productName}</h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {item.variantName} · SKU: {item.sku}
                          </p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            Quantity: {item.quantity} ×{" "}
                            {formatPrice(item.unitPrice)}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-4 sm:justify-end">
                          <p className="font-semibold">
                            {formatPrice(item.subtotal)}
                          </p>

                          {order.status === "DELIVERED" && (
                            <button
                              type="button"
                              onClick={() => openReturnForm(order, item)}
                              className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted"
                            >
                              Request return
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col gap-4 border-t bg-muted/30 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1 text-sm text-muted-foreground">
                      <p>
                        Payment:{" "}
                        <span className="font-medium text-foreground">
                          {order.paymentMethod}
                        </span>
                      </p>
                      <p>
                        Total:{" "}
                        <span className="text-base font-semibold text-foreground">
                          {formatPrice(order.total)}
                        </span>
                      </p>
                      {order.shippedAt && (
                        <p>Shipped: {formatDate(order.shippedAt)}</p>
                      )}
                      {order.deliveredAt && (
                        <p>Delivered: {formatDate(order.deliveredAt)}</p>
                      )}
                    </div>

                    {["PENDING_PAYMENT", "CONFIRMED", "PROCESSING"].includes(
                      order.status,
                    ) && (
                      <button
                        type="button"
                        onClick={() => void handleCancelOrder(order)}
                        disabled={busyOrderId === order.id}
                        className="rounded-lg border border-red-300 px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        {busyOrderId === order.id
                          ? "Cancelling..."
                          : "Cancel order"}
                      </button>
                    )}
                  </div>
                </article>
              ))
            )}

            <section className="pt-8">
              <div className="mb-5">
                <h2 className="text-2xl font-semibold tracking-tight">
                  Return history
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Follow the status of your submitted return requests.
                </p>
              </div>

              {returns.length === 0 ? (
                <div className="rounded-xl border p-6 text-sm text-muted-foreground">
                  You have not submitted any return requests.
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border">
                  {returns.map((request) => (
                    <div
                      key={request.id}
                      className="flex flex-col gap-3 border-b p-5 last:border-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-medium">
                          {request.orderItem?.productName ?? "Returned product"}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Quantity: {request.quantity} ·{" "}
                          {formatDate(request.createdAt)}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Reason: {request.reason}
                        </p>
                        {request.inspectionNotes && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            Inspection: {request.inspectionNotes}
                          </p>
                        )}
                      </div>

                      <StatusBadge status={request.status} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </section>

      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submittingReturn) {
              setSelectedItem(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="return-dialog-title"
            className="w-full max-w-lg rounded-xl bg-background p-6 shadow-xl"
          >
            <h2 id="return-dialog-title" className="text-xl font-semibold">
              Request a return
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {selectedItem.productName} · Order {selectedItem.orderNumber}
            </p>

            <form onSubmit={handleReturnSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="returnQuantity"
                  className="mb-2 block text-sm font-medium"
                >
                  Return quantity
                </label>
                <input
                  id="returnQuantity"
                  type="number"
                  min={1}
                  max={selectedItem.quantity}
                  value={returnQuantity}
                  onChange={(event) => setReturnQuantity(event.target.value)}
                  required
                  className="w-full rounded-lg border bg-background px-3 py-2.5"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Purchased quantity: {selectedItem.quantity}
                </p>
              </div>

              <div>
                <label
                  htmlFor="returnReason"
                  className="mb-2 block text-sm font-medium"
                >
                  Reason for return
                </label>
                <textarea
                  id="returnReason"
                  value={returnReason}
                  onChange={(event) => setReturnReason(event.target.value)}
                  minLength={3}
                  maxLength={500}
                  rows={4}
                  required
                  placeholder="Explain why you want to return this product."
                  className="w-full resize-y rounded-lg border bg-background px-3 py-2.5"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  disabled={submittingReturn}
                  className="rounded-lg border px-4 py-2.5 text-sm font-medium"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submittingReturn}
                  className="rounded-lg bg-foreground px-4 py-2.5 text-sm font-medium text-background disabled:opacity-50"
                >
                  {submittingReturn ? "Submitting..." : "Submit request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

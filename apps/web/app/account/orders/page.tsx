"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, clearAuthSession } from "@/lib/api";
import { StoreHeader } from "@/components/storefront/store-header";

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
  discountAmount: string;
  couponCode: string | null;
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

type Refund = {
  id: string;
  orderId: string;
  returnRequestId: string | null;
  amount: string;
  reason: string;
  status: string;
  refundMethod: string | null;
  transactionReference: string | null;
  failureReason: string | null;
  processedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  order?: {
    id: string;
    orderNumber: string;
  };
};

type OrderStatusHistory = {
  id: string;
  previousStatus: string | null;
  newStatus: string;
  changedBy: string | null;
  note: string | null;
  createdAt: string;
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

async function fetchOrderHistory(path: string): Promise<Response> {
  try {
    return await apiFetch(path);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    // A development server may briefly be unavailable during a reload.
    await new Promise((resolve) => window.setTimeout(resolve, 500));
    try {
      return await apiFetch(path);
    } catch (retryError) {
      if (retryError instanceof TypeError) {
        throw new Error("Unable to connect to the store. Please try again.");
      }
      throw retryError;
    }
  }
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
    case "REFUNDED":
      return "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200";
    case "PROCESSING":
    case "SHIPPED":
    case "APPROVED":
    case "INSPECTED":
    case "REFUND_PENDING":
    case "PARTIALLY_REFUNDED":
      return "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200";
    case "PENDING_PAYMENT":
    case "PENDING":
    case "REQUESTED":
      return "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200";
    case "CANCELLED":
    case "EXPIRED":
    case "FAILED":
    case "REJECTED":
    case "CLOSED":
      return "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200";
    default:
      return "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200";
  }
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide ${statusClass(status)}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

export default function CustomerOrdersPage() {
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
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

  const [expandedTimelineOrderId, setExpandedTimelineOrderId] = useState<
    string | null
  >(null);
  const [statusHistoryByOrder, setStatusHistoryByOrder] = useState<
    Record<string, OrderStatusHistory[]>
  >({});
  const [timelineLoadingOrderId, setTimelineLoadingOrderId] = useState<
    string | null
  >(null);
  const [timelineErrorByOrder, setTimelineErrorByOrder] = useState<
    Record<string, string>
  >({});

  async function toggleOrderTimeline(orderId: string) {
    if (expandedTimelineOrderId === orderId) {
      setExpandedTimelineOrderId(null);
      return;
    }

    setExpandedTimelineOrderId(orderId);

    if (statusHistoryByOrder[orderId]) {
      return;
    }

    setTimelineLoadingOrderId(orderId);
    setTimelineErrorByOrder((current) => ({
      ...current,
      [orderId]: "",
    }));

    try {
      const response = await fetchOrderHistory(
        `/orders/${orderId}/status-history`,
      );

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      const history = (await response.json()) as OrderStatusHistory[];

      setStatusHistoryByOrder((current) => ({
        ...current,
        [orderId]: history,
      }));
    } catch (error) {
      setTimelineErrorByOrder((current) => ({
        ...current,
        [orderId]:
          error instanceof Error
            ? error.message
            : "Unable to load order timeline.",
      }));
    } finally {
      setTimelineLoadingOrderId(null);
    }
  }

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [ordersResult, returnsResult, refundsResult] =
        await Promise.allSettled([
          fetchOrderHistory("/orders/mine?page=1&limit=50"),
          fetchOrderHistory("/orders/returns/mine?page=1&limit=50"),
          fetchOrderHistory("/orders/refunds/mine?page=1&limit=50"),
        ]);

      if (ordersResult.status === "rejected") {
        throw ordersResult.reason;
      }

      const ordersResponse = ordersResult.value;
      const returnsResponse =
        returnsResult.status === "fulfilled" ? returnsResult.value : null;
      const refundsResponse =
        refundsResult.status === "fulfilled" ? refundsResult.value : null;

      if (
        ordersResponse.status === 401 ||
        returnsResponse?.status === 401 ||
        refundsResponse?.status === 401
      ) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!ordersResponse.ok) {
        throw new Error(await readError(ordersResponse));
      }

      const ordersPayload: PaginatedResponse<Order> =
        await ordersResponse.json();

      setOrders(ordersPayload.data ?? []);

      const warnings: string[] = [];

      if (returnsResponse?.ok) {
        const returnsPayload: PaginatedResponse<ReturnRequest> =
          await returnsResponse.json();

        setReturns(returnsPayload.data ?? []);
      } else {
        setReturns([]);
        warnings.push("Return history could not be loaded.");
      }

      if (refundsResponse?.ok) {
        const refundsPayload: PaginatedResponse<Refund> =
          await refundsResponse.json();

        setRefunds(refundsPayload.data ?? []);
      } else {
        setRefunds([]);
        warnings.push("Refund history could not be loaded.");
      }

      setWarning(
        warnings.length > 0
          ? `${warnings.join(" ")} Please refresh to try again.`
          : "",
      );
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
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <StoreHeader />

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-600">
            Customer account
          </p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            My Orders
          </h1>
          <p className="mt-2 text-slate-500">
            Track orders, cancel eligible purchases and manage product returns.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {warning && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          >
            {warning}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm text-emerald-800"
          >
            {success}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 shadow-sm">
            Loading your orders...
          </div>
        ) : (
          <div className="space-y-6">
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center shadow-sm">
                <h2 className="text-lg font-semibold">No orders yet</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Your purchases will appear here.
                </p>
                <Link
                  href="/products"
                  className="mt-5 inline-flex rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  Browse products
                </Link>
              </div>
            ) : (
              orders.map((order) => (
                <article
                  key={order.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="flex flex-col gap-4 border-b border-slate-100 bg-[#f8faff] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600">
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

                  <div className="space-y-4 p-5 sm:p-6">
                    {order.items?.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-3 border-b pb-4 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <h3 className="font-medium">{item.productName}</h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {item.variantName} Ã‚Â· SKU: {item.sku}
                          </p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            Quantity: {item.quantity} Ãƒâ€”{" "}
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

                  <div className="flex flex-col gap-5 border-t border-slate-100 bg-slate-50 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
                    <div className="space-y-1 text-sm text-slate-500">
                      <p>
                        Payment:{" "}
                        <span className="font-medium text-foreground">
                          {order.paymentMethod}
                        </span>
                      </p>
                      <p>Coupon: {order.couponCode || "No coupon applied"}</p>
                      {order.shippedAt && (
                        <p>Shipped: {formatDate(order.shippedAt)}</p>
                      )}
                      {order.deliveredAt && (
                        <p>Delivered: {formatDate(order.deliveredAt)}</p>
                      )}
                    </div>

                    <div className="flex w-full flex-col items-end gap-4 sm:w-80">
                      <dl className="w-full space-y-2 text-sm">
                        <div className="flex justify-between gap-4">
                          <dt className="text-slate-600">Subtotal</dt>
                          <dd>{formatPrice(order.subtotal)}</dd>
                        </div>
                        <div className="flex justify-between gap-4">
                          <dt className="text-slate-600">Discount</dt>
                          <dd className="text-emerald-700">
                            Ã¢Ë†â€™{formatPrice(order.discountAmount ?? 0)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-4">
                          <dt className="text-slate-600">Shipping charge</dt>
                          <dd>{formatPrice(order.shippingCost)}</dd>
                        </div>
                        <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 text-base font-semibold">
                          <dt>Total</dt>
                          <dd>{formatPrice(order.total)}</dd>
                        </div>
                      </dl>
                      <button
                        type="button"
                        onClick={() => void toggleOrderTimeline(order.id)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                      >
                        {expandedTimelineOrderId === order.id
                          ? "Hide timeline"
                          : "Track order"}
                      </button>
                      {["PENDING_PAYMENT", "CONFIRMED", "PROCESSING"].includes(
                        order.status,
                      ) && (
                        <button
                          type="button"
                          onClick={() => void handleCancelOrder(order)}
                          disabled={busyOrderId === order.id}
                          className="rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          {busyOrderId === order.id
                            ? "Cancelling..."
                            : "Cancel order"}
                        </button>
                      )}
                    </div>
                  </div>
                  {expandedTimelineOrderId === order.id && (
                    <section className="border-t border-slate-200 bg-white p-5 sm:p-6">
                      <h3 className="text-base font-bold text-slate-900">
                        Order status timeline
                      </h3>

                      <p className="mt-1 text-sm text-slate-500">
                        Track every recorded update for this order.
                      </p>

                      {timelineLoadingOrderId === order.id && (
                        <p className="mt-5 text-sm text-slate-500">
                          Loading order timeline...
                        </p>
                      )}

                      {timelineErrorByOrder[order.id] && (
                        <p className="mt-5 text-sm text-red-600">
                          {timelineErrorByOrder[order.id]}
                        </p>
                      )}

                      {!timelineLoadingOrderId &&
                        !timelineErrorByOrder[order.id] &&
                        statusHistoryByOrder[order.id]?.length === 0 && (
                          <p className="mt-5 text-sm text-slate-500">
                            No status history is available for this order.
                          </p>
                        )}

                      {(statusHistoryByOrder[order.id]?.length ?? 0) > 0 && (
                        <ol className="mt-6 space-y-5">
                          {statusHistoryByOrder[order.id]?.map(
                            (event, index) => (
                              <li
                                key={event.id}
                                className="relative flex gap-4"
                              >
                                <div className="flex flex-col items-center">
                                  <span className="mt-1 h-3 w-3 rounded-full bg-emerald-500 ring-4 ring-emerald-50" />
                                  {index !==
                                    (statusHistoryByOrder[order.id]?.length ??
                                      0) -
                                      1 && (
                                    <span className="mt-2 h-full min-h-8 w-px bg-slate-200" />
                                  )}
                                </div>

                                <div className="min-w-0 flex-1 pb-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <StatusBadge status={event.newStatus} />

                                    <span className="text-xs text-slate-500">
                                      {formatDate(event.createdAt)}
                                    </span>
                                  </div>

                                  {event.previousStatus && (
                                    <p className="mt-2 text-xs text-slate-500">
                                      Previous status:{" "}
                                      {event.previousStatus.replaceAll(
                                        "_",
                                        " ",
                                      )}
                                    </p>
                                  )}

                                  {event.note && (
                                    <p className="mt-2 text-sm text-slate-700">
                                      {event.note}
                                    </p>
                                  )}

                                  <p className="mt-1 text-xs text-slate-400">
                                    {event.changedBy
                                      ? "Account action"
                                      : "System update"}
                                  </p>
                                </div>
                              </li>
                            ),
                          )}
                        </ol>
                      )}
                    </section>
                  )}
                </article>
              ))
            )}

            <section className="pt-8">
              <div className="mb-5">
                <h2 className="text-2xl font-bold tracking-tight">
                  Return history
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Follow the status of your submitted return requests.
                </p>
              </div>

              {returns.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">
                  You have not submitted any return requests.
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  {returns.map((request) => (
                    <div
                      key={request.id}
                      className="flex flex-col gap-3 border-b border-slate-100 p-5 last:border-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-medium">
                          {request.orderItem?.productName ?? "Returned product"}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Quantity: {request.quantity} Ã‚Â·{" "}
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

            <section className="pt-8">
              <div className="mb-5">
                <h2 className="text-2xl font-bold tracking-tight">
                  Refund history
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Track refunds issued for your orders.
                </p>
              </div>

              {refunds.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">
                  You do not have any refund records.
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  {refunds.map((refund) => (
                    <div
                      key={refund.id}
                      className="flex flex-col gap-3 border-b border-slate-100 p-5 last:border-0"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="font-semibold">
                            Order {refund.order?.orderNumber ?? refund.orderId}
                          </p>

                          <p className="mt-1 text-lg font-bold">
                            {formatPrice(refund.amount)}
                          </p>

                          <p className="mt-1 text-sm text-muted-foreground">
                            Reason: {refund.reason}
                          </p>

                          <p className="mt-1 text-xs text-muted-foreground">
                            Requested {formatDate(refund.createdAt)}
                          </p>
                        </div>

                        <StatusBadge status={refund.status} />
                      </div>

                      {refund.refundMethod && (
                        <p className="text-sm text-muted-foreground">
                          Refund method: {refund.refundMethod}
                        </p>
                      )}

                      {refund.transactionReference && (
                        <p className="text-sm text-muted-foreground">
                          Transaction reference: {refund.transactionReference}
                        </p>
                      )}

                      {refund.failureReason && (
                        <p className="text-sm text-red-600">
                          Failure reason: {refund.failureReason}
                        </p>
                      )}

                      {refund.completedAt && (
                        <p className="text-xs text-emerald-700">
                          Completed {formatDate(refund.completedAt)}
                        </p>
                      )}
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
              {selectedItem.productName} Ã‚Â· Order {selectedItem.orderNumber}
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

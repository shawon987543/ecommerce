"use client";

import { AdminProfileMenu } from "@/components/admin/admin-profile-menu";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { UserRole } from "@packages/shared";
import { apiFetch, clearAuthSession, getAuthSessionUser } from "@/lib/api";

type OrderItem = {
  id: string;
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
  userId: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  subtotal: string;
  shippingCost: string;
  total: string;
  recipientName: string;
  phoneNumber: string;
  city: string;
  addressLine1: string;
  createdAt: string;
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
  order: {
    id: string;
    orderNumber: string;
    recipientName: string;
  };
  orderItem: {
    id: string;
    productName: string;
    variantName: string;
    sku: string;
  };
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
    recipientName: string;
  };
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

type Tab = "orders" | "returns" | "refunds";

async function readError(response: Response): Promise<string> {
  const body = await response.json().catch(() => null);
  const message = body?.message;

  if (Array.isArray(message)) return message.join(", ");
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
  if (
    ["DELIVERED", "PAID", "RESTOCKED", "REFUNDED", "COMPLETED"].includes(status)
  ) {
    return "bg-emerald-100 text-emerald-800";
  }

  if (
    [
      "PROCESSING",
      "SHIPPED",
      "APPROVED",
      "INSPECTED",
      "REFUND_PENDING",
      "PARTIALLY_REFUNDED",
    ].includes(status)
  ) {
    return "bg-blue-100 text-blue-800";
  }

  if (
    ["PENDING", "PENDING_PAYMENT", "CONFIRMED", "REQUESTED"].includes(status)
  ) {
    return "bg-amber-100 text-amber-800";
  }

  if (
    ["CANCELLED", "EXPIRED", "FAILED", "REJECTED", "CLOSED"].includes(status)
  ) {
    return "bg-red-100 text-red-800";
  }

  return "bg-gray-100 text-gray-700";
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(status)}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

export default function AdminOrdersPage() {
  const router = useRouter();

  const [authorized, setAuthorized] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [refundTarget, setRefundTarget] = useState<Order | null>(null);
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundMethod, setRefundMethod] = useState("BANK_TRANSFER");
  const [refundReference, setRefundReference] = useState("");
  const [refundFailureReason, setRefundFailureReason] = useState("");
  const [refundActionTarget, setRefundActionTarget] = useState<Refund | null>(
    null,
  );
  const [refundActionMode, setRefundActionMode] = useState<
    "complete" | "fail" | null
  >(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [inspectionTarget, setInspectionTarget] =
    useState<ReturnRequest | null>(null);
  const [restockableQuantity, setRestockableQuantity] = useState("0");
  const [inspectionNotes, setInspectionNotes] = useState("");

  useEffect(() => {
    const user = getAuthSessionUser();

    if (!user) {
      router.replace("/login");
      return;
    }

    if (user.role !== UserRole.ADMIN) {
      router.replace("/account");
      return;
    }

    setAuthorized(true);
  }, [router]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [ordersResult, returnsResult, refundsResult] =
        await Promise.allSettled([
          apiFetch("/orders/admin/all?page=1&limit=100"),
          apiFetch("/orders/returns/admin/all?page=1&limit=100"),
          apiFetch("/orders/refunds/admin/all?page=1&limit=100"),
        ]);

      if (ordersResult.status === "rejected") {
        throw ordersResult.reason;
      }

      if (returnsResult.status === "rejected") {
        throw returnsResult.reason;
      }

      const ordersResponse = ordersResult.value;
      const returnsResponse = returnsResult.value;
      const refundsResponse =
        refundsResult.status === "fulfilled" ? refundsResult.value : null;

      if (
        ordersResponse.status === 401 ||
        returnsResponse.status === 401 ||
        refundsResponse?.status === 401
      ) {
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

      const orderPayload: PaginatedResponse<Order> =
        await ordersResponse.json();
      const returnPayload: PaginatedResponse<ReturnRequest> =
        await returnsResponse.json();

      setOrders(orderPayload.data ?? []);
      setReturns(returnPayload.data ?? []);

      if (refundsResponse?.ok) {
        const refundPayload: PaginatedResponse<Refund> =
          await refundsResponse.json();
        setRefunds(refundPayload.data ?? []);
      } else {
        setRefunds([]);
        setError("Refund history could not be loaded.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load order data.",
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (authorized) void loadData();
  }, [authorized, loadData]);

  async function performAction(
    key: string,
    path: string,
    successMessage: string,
    body?: object,
  ) {
    setBusyKey(key);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(path, {
        method: "PATCH",
        ...(body
          ? {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {}),
      });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setSuccess(successMessage);
      setInspectionTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The operation failed.");
    } finally {
      setBusyKey(null);
    }
  }

  function handleOrderAction(
    order: Order,
    action: "process" | "ship" | "deliver" | "cancel",
  ) {
    const labels = {
      process: "start processing",
      ship: "mark as shipped",
      deliver: "mark as delivered",
      cancel: "cancel",
    };

    if (
      !window.confirm(
        `Are you sure you want to ${labels[action]} order ${order.orderNumber}?`,
      )
    ) {
      return;
    }

    const messages = {
      process: "Order moved to processing.",
      ship: "Order marked as shipped.",
      deliver: "Order marked as delivered.",
      cancel: "Order cancelled. Check payment status for refund follow-up.",
    };

    void performAction(
      `${order.id}:${action}`,
      `/orders/${order.id}/${action}`,
      messages[action],
    );
  }

  function handleReturnAction(
    request: ReturnRequest,
    action: "approve" | "reject" | "restock",
  ) {
    const labels = {
      approve: "approve",
      reject: "reject",
      restock: "restock",
    };

    if (
      !window.confirm(
        `Are you sure you want to ${labels[action]} return ${request.id}?`,
      )
    ) {
      return;
    }

    const messages = {
      approve: "Return request approved.",
      reject: "Return request rejected.",
      restock: "Inspected return quantity added to inventory.",
    };

    void performAction(
      `${request.id}:${action}`,
      `/orders/returns/${request.id}/${action}`,
      messages[action],
    );
  }

  function openInspection(request: ReturnRequest) {
    setInspectionTarget(request);
    setRestockableQuantity(String(request.quantity));
    setInspectionNotes("");
    setError("");
    setSuccess("");
  }

  async function submitInspection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!inspectionTarget) return;

    const quantity = Number(restockableQuantity);
    const notes = inspectionNotes.trim();

    if (
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      quantity > inspectionTarget.quantity
    ) {
      setError(
        "Restockable quantity must be between zero and requested quantity.",
      );
      return;
    }

    if (notes.length < 3) {
      setError("Inspection notes must contain at least 3 characters.");
      return;
    }

    await performAction(
      `${inspectionTarget.id}:inspect`,
      `/orders/returns/${inspectionTarget.id}/inspect`,
      quantity === 0
        ? "Inspection completed. Return closed without restocking."
        : "Inspection completed. Return is ready for restocking.",
      {
        restockableQuantity: quantity,
        inspectionNotes: notes,
      },
    );
  }

  function openRefundForm(order: Order) {
    setRefundTarget(order);
    setRefundAmount(order.total);
    setRefundReason("");
    setError("");
    setSuccess("");
  }

  async function submitRefund(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!refundTarget) return;

    const amount = Number(refundAmount);
    const reason = refundReason.trim();

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Refund amount must be greater than zero.");
      return;
    }

    if (reason.length < 3 || reason.length > 500) {
      setError("Refund reason must contain 3 to 500 characters.");
      return;
    }

    setRefundSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(
        `/orders/admin/${refundTarget.id}/refunds`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount, reason }),
        },
      );

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setSuccess("Refund request created successfully.");
      setRefundTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create refund.");
    } finally {
      setRefundSubmitting(false);
    }
  }

  function openRefundAction(refund: Refund, mode: "complete" | "fail") {
    setRefundActionTarget(refund);
    setRefundActionMode(mode);
    setRefundMethod("BANK_TRANSFER");
    setRefundReference("");
    setRefundFailureReason("");
    setError("");
    setSuccess("");
  }

  async function submitRefundAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!refundActionTarget || !refundActionMode) return;

    const isComplete = refundActionMode === "complete";
    const body = isComplete
      ? {
          refundMethod: refundMethod.trim(),
          transactionReference: refundReference.trim(),
        }
      : {
          failureReason: refundFailureReason.trim(),
        };

    setRefundSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(
        `/orders/refunds/${refundActionTarget.id}/${isComplete ? "complete" : "fail"}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setSuccess(
        isComplete ? "Refund marked as completed." : "Refund marked as failed.",
      );

      setRefundActionTarget(null);
      setRefundActionMode(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refund action failed.");
    } finally {
      setRefundSubmitting(false);
    }
  }

  function handleRefundProcessing(refund: Refund) {
    if (
      !window.confirm(
        `Start processing refund ${formatPrice(refund.amount)} for order ${refund.order?.orderNumber ?? refund.orderId}?`,
      )
    ) {
      return;
    }

    void performAction(
      `${refund.id}:process`,
      `/orders/refunds/${refund.id}/process`,
      "Refund moved to processing.",
    );
  }

  const pendingOrders = orders.filter(
    (order) =>
      order.status === "PENDING_PAYMENT" || order.status === "CONFIRMED",
  ).length;

  const activeReturns = returns.filter((request) =>
    ["REQUESTED", "APPROVED", "INSPECTED"].includes(request.status),
  ).length;

  if (!authorized) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f8fafb] text-sm text-muted-foreground">
        Checking administrator access...
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafb] text-foreground">
      <div className="flex min-h-screen">
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-white px-4 sm:px-6">
            <span className="text-sm text-muted-foreground">
              Dashboard / Commerce / Orders
            </span>
            <AdminProfileMenu />
          </header>

          <main className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">
                  Store operations
                </p>
                <h1 className="mt-1 text-3xl font-semibold tracking-tight">
                  Orders & Returns
                </h1>
                <p className="mt-2 text-sm text-slate-500">
                  Manage order fulfillment, customer cancellations and returned
                  products.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void loadData()}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-50"
              >
                <RefreshCw className="size-4" />
                Refresh
              </button>
            </header>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            {success && (
              <div
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
              >
                {success}
              </div>
            )}

            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border bg-white p-5">
                <p className="text-sm text-muted-foreground">
                  Total orders loaded
                </p>
                <p className="mt-2 text-3xl font-semibold">{orders.length}</p>
              </div>
              <div className="rounded-xl border bg-white p-5">
                <p className="text-sm text-muted-foreground">
                  Pending / confirmed
                </p>
                <p className="mt-2 text-3xl font-semibold">{pendingOrders}</p>
              </div>
              <div className="rounded-xl border bg-white p-5">
                <p className="text-sm text-muted-foreground">Returns loaded</p>
                <p className="mt-2 text-3xl font-semibold">{returns.length}</p>
              </div>
              <div className="rounded-xl border bg-white p-5">
                <p className="text-sm text-muted-foreground">Active returns</p>
                <p className="mt-2 text-3xl font-semibold">{activeReturns}</p>
              </div>
            </section>

            <div className="flex flex-wrap gap-2 border-b">
              <button
                type="button"
                onClick={() => setActiveTab("orders")}
                className={`border-b-2 px-4 py-3 text-sm font-medium ${
                  activeTab === "orders"
                    ? "border-emerald-500 text-emerald-700"
                    : "border-transparent text-muted-foreground"
                }`}
              >
                Orders ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("returns")}
                className={`border-b-2 px-4 py-3 text-sm font-medium ${
                  activeTab === "returns"
                    ? "border-emerald-500 text-emerald-700"
                    : "border-transparent text-muted-foreground"
                }`}
              >
                Returns ({returns.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("refunds")}
                className={`border-b-2 px-4 py-3 text-sm font-medium ${
                  activeTab === "refunds"
                    ? "border-emerald-500 text-emerald-700"
                    : "border-transparent text-muted-foreground"
                }`}
              >
                Refunds ({refunds.length})
              </button>
            </div>

            {loading ? (
              <div className="rounded-xl border bg-white p-10 text-center text-sm text-muted-foreground">
                Loading orders, returns and refunds...
              </div>
            ) : activeTab === "orders" ? (
              <section className="space-y-4">
                {orders.length === 0 ? (
                  <div className="rounded-xl border bg-white p-10 text-center text-sm text-muted-foreground">
                    No orders found.
                  </div>
                ) : (
                  orders.map((order) => (
                    <article
                      key={order.id}
                      className="overflow-hidden rounded-xl border bg-white"
                    >
                      <div className="flex flex-col gap-4 border-b p-5 md:flex-row md:items-center md:justify-between">
                        <div>
                          <p className="text-xs uppercase tracking-wider text-muted-foreground">
                            Order number
                          </p>
                          <h2 className="mt-1 font-semibold">
                            {order.orderNumber}
                          </h2>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {formatDate(order.createdAt)}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <StatusBadge status={order.status} />
                          <StatusBadge status={order.paymentStatus} />
                        </div>
                      </div>

                      <div className="grid gap-5 p-5 lg:grid-cols-[1fr_280px]">
                        <div className="space-y-4">
                          <div>
                            <h3 className="text-sm font-semibold">
                              Customer & delivery
                            </h3>
                            <p className="mt-2 text-sm">
                              {order.recipientName}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {order.phoneNumber}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {order.addressLine1}, {order.city}
                            </p>
                          </div>

                          <div>
                            <h3 className="mb-2 text-sm font-semibold">
                              Order items
                            </h3>
                            <div className="space-y-2">
                              {order.items?.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex flex-col gap-1 rounded-lg bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div>
                                    <p className="text-sm font-medium">
                                      {item.productName}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {item.variantName} · {item.sku} · Qty{" "}
                                      {item.quantity}
                                    </p>
                                  </div>
                                  <p className="text-sm font-semibold">
                                    {formatPrice(item.subtotal)}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col justify-between gap-4 rounded-lg bg-slate-50 p-4">
                          <div>
                            <p className="text-xs text-muted-foreground">
                              Payment method
                            </p>
                            <p className="mt-1 font-medium">
                              {order.paymentMethod}
                            </p>
                            <p className="mt-4 text-xs text-muted-foreground">
                              Order total
                            </p>
                            <p className="mt-1 text-xl font-semibold">
                              {formatPrice(order.total)}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {order.status === "CONFIRMED" && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  handleOrderAction(order, "process")
                                }
                                className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                Process
                              </button>
                            )}

                            {order.status === "PROCESSING" && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => handleOrderAction(order, "ship")}
                                className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                              >
                                Mark shipped
                              </button>
                            )}

                            {order.status === "SHIPPED" && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  handleOrderAction(order, "deliver")
                                }
                                className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                Mark delivered
                              </button>
                            )}

                            {[
                              "PENDING_PAYMENT",
                              "CONFIRMED",
                              "PROCESSING",
                            ].includes(order.status) && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  handleOrderAction(order, "cancel")
                                }
                                className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            )}
                            {["PAID", "PARTIALLY_REFUNDED"].includes(
                              order.paymentStatus,
                            ) && (
                              <button
                                type="button"
                                disabled={busyKey !== null || refundSubmitting}
                                onClick={() => openRefundForm(order)}
                                className="rounded-lg border border-purple-300 px-3 py-2 text-xs font-semibold text-purple-700 hover:bg-purple-50 disabled:opacity-50"
                              >
                                Create Refund
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  ))
                )}
              </section>
            ) : activeTab === "returns" ? (
              <section className="space-y-4">
                {returns.length === 0 ? (
                  <div className="rounded-xl border bg-white p-10 text-center text-sm text-muted-foreground">
                    No return requests found.
                  </div>
                ) : (
                  returns.map((request) => (
                    <article
                      key={request.id}
                      className="rounded-xl border bg-white p-5"
                    >
                      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-semibold">
                              {request.orderItem?.productName ??
                                "Returned product"}
                            </h2>
                            <StatusBadge status={request.status} />
                          </div>

                          <p className="text-sm text-muted-foreground">
                            Order:{" "}
                            {request.order?.orderNumber ?? request.orderId}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            Customer:{" "}
                            {request.order?.recipientName ?? "Customer"}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            Variant: {request.orderItem?.variantName} · SKU:{" "}
                            {request.orderItem?.sku}
                          </p>
                          <p className="text-sm">
                            Requested quantity:{" "}
                            <strong>{request.quantity}</strong>
                          </p>
                          <p className="text-sm">Reason: {request.reason}</p>
                          {request.inspectionNotes && (
                            <p className="text-sm text-muted-foreground">
                              Inspection: {request.inspectionNotes}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            Submitted {formatDate(request.createdAt)}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2 md:max-w-[300px] md:justify-end">
                          {request.status === "REQUESTED" && (
                            <>
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  handleReturnAction(request, "approve")
                                }
                                className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  handleReturnAction(request, "reject")
                                }
                                className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {request.status === "APPROVED" && (
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() => openInspection(request)}
                              className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              Inspect
                            </button>
                          )}

                          {request.status === "INSPECTED" && (
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() =>
                                handleReturnAction(request, "restock")
                              }
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Restock {request.restockableQuantity} units
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))
                )}
              </section>
            ) : (
              <section className="space-y-4">
                {refunds.length === 0 ? (
                  <div className="rounded-xl border bg-white p-10 text-center text-sm text-muted-foreground">
                    No refunds found.
                  </div>
                ) : (
                  refunds.map((refund) => (
                    <article
                      key={refund.id}
                      className="rounded-xl border bg-white p-5"
                    >
                      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-semibold">
                              {refund.order?.orderNumber ?? refund.orderId}
                            </h2>
                            <StatusBadge status={refund.status} />
                          </div>

                          <p className="text-lg font-semibold">
                            {formatPrice(refund.amount)}
                          </p>

                          <p className="text-sm text-muted-foreground">
                            Reason: {refund.reason}
                          </p>

                          {refund.refundMethod && (
                            <p className="text-sm text-muted-foreground">
                              Method: {refund.refundMethod}
                            </p>
                          )}

                          {refund.transactionReference && (
                            <p className="text-sm text-muted-foreground">
                              Reference: {refund.transactionReference}
                            </p>
                          )}

                          {refund.failureReason && (
                            <p className="text-sm text-red-600">
                              Failure: {refund.failureReason}
                            </p>
                          )}

                          <p className="text-xs text-muted-foreground">
                            Created {formatDate(refund.createdAt)}
                          </p>

                          {refund.completedAt && (
                            <p className="text-xs text-muted-foreground">
                              Completed {formatDate(refund.completedAt)}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {refund.status === "PENDING" && (
                            <button
                              type="button"
                              disabled={busyKey !== null || refundSubmitting}
                              onClick={() => handleRefundProcessing(refund)}
                              className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              Process
                            </button>
                          )}

                          {refund.status === "PROCESSING" && (
                            <>
                              <button
                                type="button"
                                disabled={busyKey !== null || refundSubmitting}
                                onClick={() =>
                                  openRefundAction(refund, "complete")
                                }
                                className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                Complete
                              </button>

                              <button
                                type="button"
                                disabled={busyKey !== null || refundSubmitting}
                                onClick={() => openRefundAction(refund, "fail")}
                                className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                              >
                                Mark Failed
                              </button>
                            </>
                          )}

                          {refund.status === "FAILED" && (
                            <button
                              type="button"
                              disabled={busyKey !== null || refundSubmitting}
                              onClick={() => handleRefundProcessing(refund)}
                              className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              Retry
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))
                )}
              </section>
            )}
          </main>
        </div>
      </div>
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-xl font-semibold">Create Refund</h2>

            <p className="mt-2 text-sm text-muted-foreground">
              Order: {refundTarget.orderNumber}
            </p>

            <form onSubmit={submitRefund} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="refundAmount"
                  className="mb-2 block text-sm font-medium"
                >
                  Refund amount (BDT)
                </label>
                <input
                  id="refundAmount"
                  type="number"
                  min="0.01"
                  max={refundTarget.total}
                  step="0.01"
                  required
                  value={refundAmount}
                  onChange={(event) => setRefundAmount(event.target.value)}
                  className="w-full rounded-lg border px-3 py-2.5"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Order total: {formatPrice(refundTarget.total)}
                </p>
              </div>

              <div>
                <label
                  htmlFor="refundReason"
                  className="mb-2 block text-sm font-medium"
                >
                  Refund reason
                </label>
                <textarea
                  id="refundReason"
                  value={refundReason}
                  onChange={(event) => setRefundReason(event.target.value)}
                  minLength={3}
                  maxLength={500}
                  required
                  rows={4}
                  className="w-full rounded-lg border px-3 py-2.5"
                />
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  disabled={refundSubmitting}
                  onClick={() => setRefundTarget(null)}
                  className="rounded-lg border px-4 py-2.5 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={refundSubmitting}
                  className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  {refundSubmitting ? "Creating..." : "Create Refund"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      Complete / Fail modal:
      {refundActionTarget && refundActionMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-xl font-semibold">
              {refundActionMode === "complete"
                ? "Complete Refund"
                : "Mark Refund Failed"}
            </h2>

            <p className="mt-2 text-sm text-muted-foreground">
              Amount: {formatPrice(refundActionTarget.amount)}
            </p>

            <form onSubmit={submitRefundAction} className="mt-6 space-y-4">
              {refundActionMode === "complete" ? (
                <>
                  <div>
                    <label
                      htmlFor="refundMethod"
                      className="mb-2 block text-sm font-medium"
                    >
                      Refund method
                    </label>
                    <input
                      id="refundMethod"
                      value={refundMethod}
                      onChange={(event) => setRefundMethod(event.target.value)}
                      minLength={2}
                      maxLength={30}
                      required
                      className="w-full rounded-lg border px-3 py-2.5"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="refundReference"
                      className="mb-2 block text-sm font-medium"
                    >
                      Transaction reference
                    </label>
                    <input
                      id="refundReference"
                      value={refundReference}
                      onChange={(event) =>
                        setRefundReference(event.target.value)
                      }
                      minLength={3}
                      maxLength={120}
                      required
                      className="w-full rounded-lg border px-3 py-2.5"
                    />
                  </div>

                  <p className="text-xs text-amber-700">
                    Only complete this after the money has actually been
                    refunded.
                  </p>
                </>
              ) : (
                <div>
                  <label
                    htmlFor="refundFailureReason"
                    className="mb-2 block text-sm font-medium"
                  >
                    Failure reason
                  </label>
                  <textarea
                    id="refundFailureReason"
                    value={refundFailureReason}
                    onChange={(event) =>
                      setRefundFailureReason(event.target.value)
                    }
                    minLength={3}
                    maxLength={500}
                    required
                    rows={4}
                    className="w-full rounded-lg border px-3 py-2.5"
                  />
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  disabled={refundSubmitting}
                  onClick={() => {
                    setRefundActionTarget(null);
                    setRefundActionMode(null);
                  }}
                  className="rounded-lg border px-4 py-2.5 text-sm"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={refundSubmitting}
                  className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  {refundSubmitting
                    ? "Saving..."
                    : refundActionMode === "complete"
                      ? "Confirm Refund"
                      : "Confirm Failure"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {inspectionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="inspection-title"
            className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl"
          >
            <h2 id="inspection-title" className="text-xl font-semibold">
              Inspect returned product
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {inspectionTarget.orderItem?.productName} · Requested quantity:{" "}
              {inspectionTarget.quantity}
            </p>

            <form onSubmit={submitInspection} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="restockableQuantity"
                  className="mb-2 block text-sm font-medium"
                >
                  Sellable / restockable quantity
                </label>
                <input
                  id="restockableQuantity"
                  type="number"
                  min={0}
                  max={inspectionTarget.quantity}
                  value={restockableQuantity}
                  onChange={(event) =>
                    setRestockableQuantity(event.target.value)
                  }
                  required
                  className="w-full rounded-lg border px-3 py-2.5"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Set zero when none of the returned units are suitable for
                  resale.
                </p>
              </div>

              <div>
                <label
                  htmlFor="inspectionNotes"
                  className="mb-2 block text-sm font-medium"
                >
                  Inspection notes
                </label>
                <textarea
                  id="inspectionNotes"
                  value={inspectionNotes}
                  onChange={(event) => setInspectionNotes(event.target.value)}
                  minLength={3}
                  maxLength={500}
                  rows={4}
                  required
                  className="w-full resize-y rounded-lg border px-3 py-2.5"
                  placeholder="Describe product condition and inspection result."
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => setInspectionTarget(null)}
                  className="rounded-lg border px-4 py-2.5 text-sm font-medium"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={busyKey !== null}
                  className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  {busyKey?.endsWith(":inspect")
                    ? "Saving..."
                    : "Complete inspection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

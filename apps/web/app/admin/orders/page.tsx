"use client";
import {
  useCallback,
  useEffect,
  useState,
  type ElementType,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingCart,
  Boxes,
  Package,
  Users,
  FileText,
  Store,
  RefreshCw,
} from "lucide-react";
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

type PaginatedResponse<T> = {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type Tab = "orders" | "returns";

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
  if (["DELIVERED", "PAID", "RESTOCKED"].includes(status)) {
    return "bg-emerald-100 text-emerald-800";
  }

  if (
    [
      "PROCESSING",
      "SHIPPED",
      "APPROVED",
      "INSPECTED",
      "REFUND_PENDING",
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

function SidebarItem({
  icon: Icon,
  children,
  href,
  active = false,
}: {
  icon: ElementType;
  children: React.ReactNode;
  href: string;
  active?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
        active
          ? "bg-[#171717] font-medium text-emerald-400"
          : "text-[#a1a1aa] hover:bg-[#171717] hover:text-white"
      }`}
    >
      <Icon className="size-4 shrink-0" />
      <span>{children}</span>
    </Link>
  );
}

export default function AdminOrdersPage() {
  const router = useRouter();

  const [authorized, setAuthorized] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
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
      const [ordersResponse, returnsResponse] = await Promise.all([
        apiFetch("/orders/admin/all?page=1&limit=100"),
        apiFetch("/orders/returns/admin/all?page=1&limit=100"),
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

      const orderPayload: PaginatedResponse<Order> =
        await ordersResponse.json();
      const returnPayload: PaginatedResponse<ReturnRequest> =
        await returnsResponse.json();

      setOrders(orderPayload.data ?? []);
      setReturns(returnPayload.data ?? []);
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
        <aside className="hidden w-64 shrink-0 flex-col bg-[#101113] text-white lg:flex">
          <div className="flex h-16 items-center gap-3 border-b border-[#202124] px-5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500 font-bold text-black">
              V
            </span>
            <div>
              <p className="text-sm font-semibold">Voltique</p>
              <p className="text-[10px] uppercase tracking-widest text-zinc-500">
                Dashboard
              </p>
            </div>
          </div>

          <nav className="flex-1 space-y-6 overflow-y-auto p-4">
            <section>
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Overview
              </p>
              <div className="space-y-1">
                <SidebarItem icon={LayoutDashboard} href="/admin">
                  Dashboard
                </SidebarItem>
              </div>
            </section>

            <section>
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Commerce
              </p>
              <div className="space-y-1">
                <SidebarItem icon={ShoppingCart} href="/admin/orders" active>
                  Orders
                </SidebarItem>
                <SidebarItem icon={Boxes} href="/admin/inventory">
                  Inventory
                </SidebarItem>
                <SidebarItem icon={Package} href="/admin/products">
                  Products
                </SidebarItem>
                <SidebarItem icon={Users} href="/admin/customers">
                  Customers
                </SidebarItem>
                <SidebarItem icon={FileText} href="/admin/reviews">
                  Reviews
                </SidebarItem>
              </div>
            </section>

            <section>
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Store
              </p>
              <div className="space-y-1">
                <SidebarItem icon={Store} href="/">
                  View storefront
                </SidebarItem>
              </div>
            </section>
          </nav>

          <div className="border-t border-[#202124] p-4 text-sm">
            Administrator
            <p className="text-xs text-zinc-500">Admin</p>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-white px-4 sm:px-6">
            <span className="text-sm text-muted-foreground">
              Dashboard / Commerce / Orders
            </span>
            <span className="flex size-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-800">
              AD
            </span>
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
            </div>

            {loading ? (
              <div className="rounded-xl border bg-white p-10 text-center text-sm text-muted-foreground">
                Loading orders and returns...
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
                          </div>
                        </div>
                      </div>
                    </article>
                  ))
                )}
              </section>
            ) : (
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
            )}
          </main>
        </div>
      </div>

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

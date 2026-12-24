"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Package,
  Boxes,
  Users,
  ShoppingCart,
  Store,
  Zap,
  LayoutDashboard,
  BarChart3,
  Folder,
  CreditCard,
  Mail,
  HelpCircle,
  ShieldCheck,
  FileText,
  MessageSquare,
  Calendar,
  Bell,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@repo/ui/components/button";
import { apiFetch } from "@/lib/api";

type Variant = {
  id: string;
  name: string;
  sku: string;
  stockQuantity: number;
  reservedStockQuantity: number;
  lowStockThreshold: number;
  isActive: boolean;
};

type Product = {
  id: string;
  name: string;
  sku: string;
  variants: Variant[];
};

type InventoryTransaction = {
  id: string;
  variantId: string;
  quantityBefore: number;
  quantityAfter: number;
  change: number;
  reason: string;
  type: "ADJUSTMENT" | "REPLENISHMENT";
  adjustedBy: string;
  createdAt: string;
  variant?: {
    name: string;
    sku: string;
    product?: {
      name: string;
    };
  };
};

type InventoryAlert = {
  id: string;
  variantId: string;
  severity: "LOW_STOCK" | "OUT_OF_STOCK";
  status: "ACTIVE" | "RESOLVED";
  availableStock: number;
  threshold: number;
  readAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  variant: {
    name: string;
    sku: string;
    product: { name: string };
  };
};

type InventoryAlertSummary = {
  total: number;
  lowStock: number;
  outOfStock: number;
  unread: number;
};

type InventoryRow = {
  product: Product;
  variant: Variant;
};

type ActionMode = "adjust" | "reserve" | "release" | "replenish";

async function readError(response: Response) {
  try {
    const body = await response.json();
    return body.message || "Request failed.";
  } catch {
    return "Request failed.";
  }
}

function SidebarItem({
  icon: Icon,
  children,
  href,
  active = false,
}: {
  icon: React.ElementType;
  children: React.ReactNode;
  href?: string;
  active?: boolean;
}) {
  const className = `flex items-center gap-3 rounded-lg px-3 py-2.5 ${
    active
      ? "bg-[#171717] font-medium text-emerald-400"
      : "text-[#a1a1aa] hover:bg-[#171717] hover:text-white"
  }`;

  const content = (
    <>
      <Icon className="size-4 shrink-0" />
      <span>{children}</span>
    </>
  );

  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

export default function InventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [history, setHistory] = useState<InventoryTransaction[]>([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<InventoryRow | null>(null);
  const [actionMode, setActionMode] = useState<ActionMode>("adjust");
  const [change, setChange] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [alerts, setAlerts] = useState<InventoryAlert[]>([]);
  const [alertSummary, setAlertSummary] = useState<InventoryAlertSummary>({
    total: 0,
    lowStock: 0,
    outOfStock: 0,
    unread: 0,
  });
  const [markingAlertId, setMarkingAlertId] = useState<string | null>(null);
  const [thresholdTarget, setThresholdTarget] = useState<InventoryRow | null>(
    null,
  );
  const [thresholdValue, setThresholdValue] = useState("");
  const [thresholdSaving, setThresholdSaving] = useState(false);
  const [thresholdError, setThresholdError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [
        productsResponse,
        historyResponse,
        alertsResponse,
        alertSummaryResponse,
      ] = await Promise.all([
        apiFetch("/products/admin/all?limit=100&page=1"),
        apiFetch("/products/inventory/transactions?limit=50"),
        apiFetch("/products/inventory/alerts?limit=100"),
        apiFetch("/products/inventory/alerts/summary"),
      ]);

      if (!productsResponse.ok) {
        throw new Error(await readError(productsResponse));
      }

      if (!historyResponse.ok) {
        throw new Error(await readError(historyResponse));
      }

      if (!alertsResponse.ok) throw new Error(await readError(alertsResponse));
      if (!alertSummaryResponse.ok)
        throw new Error(await readError(alertSummaryResponse));

      const productPayload = await productsResponse.json();
      const historyPayload = await historyResponse.json();
      const alertsPayload = await alertsResponse.json();
      const alertSummaryPayload = await alertSummaryResponse.json();

      setProducts(productPayload.data ?? []);
      setHistory(Array.isArray(historyPayload) ? historyPayload : []);
      setAlerts(Array.isArray(alertsPayload) ? alertsPayload : []);
      setAlertSummary(alertSummaryPayload);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load inventory.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function markAlertAsRead(alertId: string) {
    setMarkingAlertId(alertId);
    setError("");
    try {
      const response = await apiFetch(
        `/products/inventory/alerts/${alertId}/read`,
        {
          method: "PATCH",
        },
      );
      if (!response.ok) throw new Error(await readError(response));
      setAlerts((current) =>
        current.map((alert) =>
          alert.id === alertId
            ? { ...alert, readAt: new Date().toISOString() }
            : alert,
        ),
      );
      setAlertSummary((current) => ({
        ...current,
        unread: Math.max(0, current.unread - 1),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update alert.");
    } finally {
      setMarkingAlertId(null);
    }
  }

  const rows = useMemo<InventoryRow[]>(() => {
    const normalized = search.trim().toLowerCase();

    return products.flatMap((product) =>
      (product.variants ?? [])
        .filter((variant) => {
          if (!normalized) return true;

          return [product.name, product.sku, variant.name, variant.sku].some(
            (value) => value?.toLowerCase().includes(normalized),
          );
        })
        .map((variant) => ({ product, variant })),
    );
  }, [products, search]);

  const allRows = products.flatMap((product) =>
    (product.variants ?? []).map((variant) => ({ product, variant })),
  );

  const totalPhysical = allRows.reduce(
    (total, row) => total + row.variant.stockQuantity,
    0,
  );

  const totalReserved = allRows.reduce(
    (total, row) => total + row.variant.reservedStockQuantity,
    0,
  );

  const totalAvailable = totalPhysical - totalReserved;

  const lowStock = allRows.filter(({ variant }) => {
    const available = variant.stockQuantity - variant.reservedStockQuantity;

    return available > 0 && available <= variant.lowStockThreshold;
  }).length;

  const outOfStock = allRows.filter(
    ({ variant }) =>
      variant.stockQuantity - variant.reservedStockQuantity === 0,
  ).length;

  function openAction(row: InventoryRow, mode: ActionMode) {
    setSelected(row);
    setActionMode(mode);
    setChange("");
    setReason("");
    setError("");
    setSuccess("");
  }

  async function submitAction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selected) return;

    const quantity = Number(change);

    if (!Number.isInteger(quantity) || quantity === 0) {
      setError("Enter a valid non-zero whole number.");
      return;
    }

    if (
      (actionMode === "adjust" || actionMode === "replenish") &&
      reason.trim().length < 3
    ) {
      setError("Reason must contain at least 3 characters.");
      return;
    }

    if (actionMode !== "adjust" && quantity < 1) {
      setError("Quantity must be a positive whole number.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      let endpoint = "";
      let body: { change: number; reason: string } | { quantity: number };

      if (actionMode === "adjust") {
        endpoint = `/products/variants/${selected.variant.id}/stock-adjustments`;
        body = { change: quantity, reason: reason.trim() };
      } else if (actionMode === "replenish") {
        endpoint = `/products/variants/${selected.variant.id}/stock-replenishments`;
        body = { quantity, reason: reason.trim() };
      } else if (actionMode === "reserve") {
        endpoint = `/products/variants/${selected.variant.id}/reservations`;
        body = { quantity };
      } else {
        endpoint = `/products/variants/${selected.variant.id}/reservations/release`;
        body = { quantity };
      }

      const response = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      const messages: Record<ActionMode, string> = {
        adjust: "Physical stock adjustment saved successfully.",
        reserve: "Stock reserved successfully.",
        release: "Reserved stock released successfully.",
        replenish: "Stock replenished successfully.",
      };

      setSuccess(messages[actionMode]);
      setSelected(null);
      setChange("");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Inventory operation failed.",
      );
    } finally {
      setSaving(false);
    }
  }

  function openThresholdEditor(row: InventoryRow) {
    setThresholdTarget(row);
    setThresholdValue(String(row.variant.lowStockThreshold));
    setThresholdError("");
  }

  async function submitThreshold(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!thresholdTarget) return;

    const threshold = Number(thresholdValue);

    if (
      thresholdValue.trim() === "" ||
      !Number.isInteger(threshold) ||
      threshold < 0 ||
      threshold > 2147483647
    ) {
      setThresholdError("Enter a whole number between 0 and 2147483647.");
      return;
    }

    setThresholdSaving(true);
    setThresholdError("");

    try {
      const response = await apiFetch(
        `/products/variants/${thresholdTarget.variant.id}/low-stock-threshold`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ threshold }),
        },
      );

      if (!response.ok) throw new Error(await readError(response));

      setThresholdTarget(null);
      setSuccess("Low-stock threshold updated successfully.");
      await loadData();
    } catch (err) {
      setThresholdError(
        err instanceof Error
          ? err.message
          : "Unable to update low-stock threshold.",
      );
    } finally {
      setThresholdSaving(false);
    }
  }

  const actionTitles: Record<ActionMode, string> = {
    adjust: "Adjust physical stock",
    reserve: "Reserve stock",
    release: "Release reserved stock",
    replenish: "Replenish stock",
  };

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 flex-col border-r border-[#202124] bg-[#090a0b] text-white lg:flex">
          <div className="flex h-16 items-center gap-3 border-b border-[#202124] px-5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-600">
              <Zap className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold">Voltique</p>
              <p className="text-[10px] uppercase tracking-widest text-zinc-500">
                Dashboard
              </p>
            </div>
          </div>
          <nav className="flex-1 space-y-6 overflow-y-auto p-4 text-sm text-zinc-400">
            <section>
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Overview
              </p>
              <div className="space-y-1">
                <SidebarItem icon={LayoutDashboard}>Dashboard</SidebarItem>
                <SidebarItem icon={BarChart3}>Analytics</SidebarItem>
                <SidebarItem icon={Store}>eCommerce</SidebarItem>
                <SidebarItem icon={Users}>CRM</SidebarItem>
                <SidebarItem icon={Folder}>Project</SidebarItem>
                <SidebarItem icon={CreditCard}>Finance</SidebarItem>
                <SidebarItem icon={Users}>HR</SidebarItem>
                <SidebarItem icon={Mail}>Marketing</SidebarItem>
                <SidebarItem icon={HelpCircle}>Academy</SidebarItem>
                <SidebarItem icon={Package}>Logistics</SidebarItem>
                <SidebarItem icon={ShieldCheck}>SaaS</SidebarItem>
                <SidebarItem icon={BarChart3}>Charts</SidebarItem>
              </div>
            </section>
            <section>
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Commerce
              </p>
              <div className="space-y-1">
                <SidebarItem icon={ShoppingCart} href="/admin/orders">
                  Orders
                </SidebarItem>
                <SidebarItem icon={Boxes} href="/admin/inventory" active>
                  Inventory
                </SidebarItem>
                <SidebarItem icon={Package} href="/admin/products">
                  Products
                </SidebarItem>
                <SidebarItem icon={Users} href="/admin/customers">
                  Customers
                </SidebarItem>
                <SidebarItem icon={FileText}>Invoices</SidebarItem>
                <SidebarItem icon={Store}>Store operations</SidebarItem>
              </div>
            </section>
            <section>
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Apps
              </p>
              <div className="space-y-1">
                <SidebarItem icon={Mail}>Mail</SidebarItem>
                <SidebarItem icon={MessageSquare}>Chat</SidebarItem>
                <SidebarItem icon={Folder}>Files</SidebarItem>
                <SidebarItem icon={Calendar}>Calendar</SidebarItem>
              </div>
            </section>
          </nav>
          <div className="border-t border-[#202124] p-4 text-sm">
            Administrator<p className="text-xs text-zinc-500">Admin</p>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-[#f8fafb] px-4 sm:px-6">
            <span className="text-sm text-muted-foreground">
              Dashboard / Commerce / Inventory
            </span>
            <span className="flex size-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-800">
              AD
            </span>
          </header>
          <main className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-6">
            <header>
              <p className="text-sm font-medium text-muted-foreground">
                Store operations
              </p>
              <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">
                Inventory Management
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                Track physical, reserved and available stock across product
                variants.
              </p>
            </header>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {success && (
              <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                {success}
              </div>
            )}

            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: "Total physical stock", value: totalPhysical },
                { label: "Total reserved stock", value: totalReserved },
                { label: "Total available stock", value: totalAvailable },
                { label: "Low-stock variants", value: lowStock },
                { label: "Out-of-stock variants", value: outOfStock },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-border/80 bg-card p-5 shadow-sm"
                >
                  <p className="text-sm text-slate-500">{item.label}</p>
                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {loading ? "..." : item.value.toLocaleString()}
                  </p>
                </div>
              ))}
            </section>

            {/* Inventory Alert Summary */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  label: "Active alerts",
                  value: alertSummary.total,
                  icon: Bell,
                  color: "text-blue-700",
                  background: "bg-blue-50",
                },
                {
                  label: "Unread alerts",
                  value: alertSummary.unread,
                  icon: AlertTriangle,
                  color: "text-amber-700",
                  background: "bg-amber-50",
                },
                {
                  label: "Low-stock alerts",
                  value: alertSummary.lowStock,
                  icon: Package,
                  color: "text-orange-700",
                  background: "bg-orange-50",
                },
                {
                  label: "Out-of-stock alerts",
                  value: alertSummary.outOfStock,
                  icon: AlertTriangle,
                  color: "text-red-700",
                  background: "bg-red-50",
                },
              ].map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    key={item.label}
                    className="rounded-xl border border-border/80 bg-card p-5 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-slate-500">{item.label}</p>
                      <span
                        className={`flex size-9 items-center justify-center rounded-lg ${item.background} ${item.color}`}
                      >
                        <Icon className="size-4" />
                      </span>
                    </div>

                    <p className="mt-3 text-3xl font-bold text-slate-900">
                      {loading ? "..." : item.value.toLocaleString()}
                    </p>
                  </div>
                );
              })}
            </section>

            {/* Active Inventory Alerts */}
            <section className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-sm">
              <div className="flex flex-col gap-2 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                    <Bell className="size-5" />
                    Inventory Alerts
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Active stock warnings requiring administrator attention.
                  </p>
                </div>

                <span className="w-fit rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                  {alertSummary.unread} unread
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {alerts.map((alert) => {
                  const outOfStock = alert.severity === "OUT_OF_STOCK";

                  return (
                    <div
                      key={alert.id}
                      className={`flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between ${
                        !alert.readAt ? "bg-amber-50/40" : "bg-white"
                      }`}
                    >
                      <div className="flex min-w-0 gap-3">
                        <span
                          className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg ${
                            outOfStock
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {outOfStock ? (
                            <AlertTriangle className="size-5" />
                          ) : (
                            <Package className="size-5" />
                          )}
                        </span>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-slate-900">
                              {alert.variant?.product?.name ??
                                "Unknown product"}
                            </h3>

                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                outOfStock
                                  ? "bg-red-100 text-red-700"
                                  : "bg-amber-100 text-amber-700"
                              }`}
                            >
                              {outOfStock ? "Out of stock" : "Low stock"}
                            </span>

                            {!alert.readAt && (
                              <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-700">
                                New
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-sm text-slate-600">
                            {alert.variant?.name} · SKU: {alert.variant?.sku}
                          </p>

                          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                            <span>
                              Available:{" "}
                              <strong
                                className={
                                  outOfStock ? "text-red-700" : "text-amber-700"
                                }
                              >
                                {alert.availableStock}
                              </strong>
                            </span>

                            <span>
                              Threshold:{" "}
                              <strong className="text-slate-700">
                                {alert.threshold}
                              </strong>
                            </span>

                            <span>
                              {new Date(alert.createdAt).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {alert.readAt ? (
                          <span className="flex items-center gap-1.5 text-xs font-medium text-green-700">
                            <CheckCircle2 className="size-4" />
                            Read
                          </span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={markingAlertId === alert.id}
                            onClick={() => void markAlertAsRead(alert.id)}
                          >
                            {markingAlertId === alert.id
                              ? "Updating..."
                              : "Mark as read"}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {!loading && alerts.length === 0 && (
                  <div className="flex flex-col items-center justify-center px-5 py-12 text-center">
                    <CheckCircle2 className="size-10 text-green-600" />

                    <h3 className="mt-3 font-semibold text-slate-900">
                      No active inventory alerts
                    </h3>

                    <p className="mt-1 text-sm text-slate-500">
                      All active product variants are currently within their
                      configured stock thresholds.
                    </p>
                  </div>
                )}

                {loading && (
                  <div className="py-10 text-center text-sm text-slate-500">
                    Loading inventory alerts...
                  </div>
                )}
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-sm">
              <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-lg font-semibold text-slate-900">
                  Product variant stock
                </h2>

                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search product, variant or SKU..."
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 sm:max-w-xs"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Product</th>
                      <th className="px-5 py-3">Variant / SKU</th>
                      <th className="px-5 py-3">Physical</th>
                      <th className="px-5 py-3">Reserved</th>
                      <th className="px-5 py-3">Available</th>
                      <th className="px-5 py-3">Threshold</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {rows.map(({ product, variant }) => {
                      const available =
                        variant.stockQuantity - variant.reservedStockQuantity;

                      const status =
                        available === 0
                          ? "Out of stock"
                          : available <= variant.lowStockThreshold
                            ? "Low stock"
                            : "In stock";

                      return (
                        <tr key={variant.id}>
                          <td className="px-5 py-4 font-medium text-slate-900">
                            {product.name}
                            <p className="mt-1 text-xs text-slate-400">
                              {product.sku}
                            </p>
                          </td>

                          <td className="px-5 py-4 text-slate-600">
                            {variant.name}
                            <p className="mt-1 text-xs text-slate-400">
                              {variant.sku}
                            </p>
                          </td>

                          <td className="px-5 py-4 font-semibold text-slate-900">
                            {variant.stockQuantity}
                          </td>

                          <td className="px-5 py-4 font-semibold text-amber-700">
                            {variant.reservedStockQuantity}
                          </td>

                          <td className="px-5 py-4 font-semibold text-blue-700">
                            {available}
                          </td>

                          <td className="px-5 py-4 text-slate-600">
                            {variant.lowStockThreshold}
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                status === "In stock"
                                  ? "bg-green-100 text-green-700"
                                  : status === "Low stock"
                                    ? "bg-amber-100 text-amber-700"
                                    : "bg-red-100 text-red-700"
                              }`}
                            >
                              {status}
                            </span>
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex min-w-36 flex-wrap gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  openThresholdEditor({ product, variant })
                                }
                              >
                                Threshold
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  openAction({ product, variant }, "adjust")
                                }
                              >
                                Adjust
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                className="bg-emerald-700 text-white hover:bg-emerald-800"
                                onClick={() =>
                                  openAction({ product, variant }, "replenish")
                                }
                              >
                                Replenish
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  openAction({ product, variant }, "reserve")
                                }
                                disabled={available === 0}
                              >
                                Reserve
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  openAction({ product, variant }, "release")
                                }
                                disabled={variant.reservedStockQuantity === 0}
                              >
                                Release
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {!loading && rows.length === 0 && (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-5 py-10 text-center text-slate-500"
                        >
                          No inventory variants found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-sm">
              <div className="border-b border-slate-200 p-5">
                <h2 className="text-lg font-semibold text-slate-900">
                  Inventory transaction history
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Latest 50 physical stock adjustments and replenishments.
                  Reservation operations are not included in this history.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3">Product / Variant</th>
                      <th className="px-5 py-3">Change</th>
                      <th className="px-5 py-3">Before</th>
                      <th className="px-5 py-3">After</th>
                      <th className="px-5 py-3">Reason</th>
                      <th className="px-5 py-3">Date</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {history.map((item) => (
                      <tr key={item.id}>
                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              item.type === "REPLENISHMENT"
                                ? "bg-green-100 text-green-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {item.type === "REPLENISHMENT"
                              ? "Replenishment"
                              : "Adjustment"}
                          </span>
                        </td>
                        <td className="px-5 py-4 font-medium text-slate-900">
                          {item.variant?.product?.name ?? "Product"}
                          <p className="mt-1 text-xs text-slate-400">
                            {item.variant?.name ?? item.variantId}
                          </p>
                        </td>

                        <td
                          className={`px-5 py-4 font-semibold ${
                            item.change > 0 ? "text-green-600" : "text-red-600"
                          }`}
                        >
                          {item.change > 0 ? "+" : ""}
                          {item.change}
                        </td>

                        <td className="px-5 py-4">{item.quantityBefore}</td>
                        <td className="px-5 py-4">{item.quantityAfter}</td>
                        <td className="px-5 py-4">{item.reason}</td>

                        <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                          {new Date(item.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}

                    {!loading && history.length === 0 && (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-5 py-10 text-center text-slate-500"
                        >
                          No inventory transactions recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </main>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={submitAction}
            className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow-xl"
          >
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {actionTitles[actionMode]}
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {selected.product.name} — {selected.variant.name}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center text-xs">
                <div>
                  <p className="text-slate-500">Physical</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {selected.variant.stockQuantity}
                  </p>
                </div>

                <div>
                  <p className="text-slate-500">Reserved</p>
                  <p className="mt-1 font-bold text-amber-700">
                    {selected.variant.reservedStockQuantity}
                  </p>
                </div>

                <div>
                  <p className="text-slate-500">Available</p>
                  <p className="mt-1 font-bold text-blue-700">
                    {selected.variant.stockQuantity -
                      selected.variant.reservedStockQuantity}
                  </p>
                </div>
              </div>
            </div>

            <label className="block text-sm font-medium text-slate-700">
              {actionMode === "adjust"
                ? "Physical stock change"
                : actionMode === "replenish"
                  ? "Replenishment quantity"
                  : "Quantity"}
              <input
                type="number"
                step="1"
                min={actionMode === "adjust" ? undefined : 1}
                required
                value={change}
                onChange={(event) => setChange(event.target.value)}
                placeholder={
                  actionMode === "adjust"
                    ? "Example: 10 or -3"
                    : actionMode === "replenish"
                      ? "Enter received quantity"
                      : "Enter quantity"
                }
                className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-3"
              />

              <span className="mt-1 block text-xs text-slate-500">
                {actionMode === "adjust"
                  ? "Positive increases physical stock; negative decreases it."
                  : actionMode === "replenish"
                    ? "Adds received units to physical stock. Reserved stock remains unchanged."
                    : actionMode === "reserve"
                      ? "Moves units from available stock to reserved stock."
                      : "Moves units from reserved stock back to available stock."}
              </span>
            </label>

            {(actionMode === "adjust" || actionMode === "replenish") && (
              <label className="block text-sm font-medium text-slate-700">
                {actionMode === "replenish"
                  ? "Replenishment reason"
                  : "Adjustment reason"}
                <textarea
                  required
                  minLength={3}
                  maxLength={250}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder={
                    actionMode === "replenish"
                      ? "e.g. Received supplier shipment"
                      : "e.g. Stock correction after physical count"
                  }
                  rows={3}
                  className="mt-2 w-full rounded-lg border border-slate-300 p-3"
                />
              </label>
            )}

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelected(null)}
                disabled={saving}
              >
                Cancel
              </Button>

              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Saving..." : "Confirm"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {thresholdTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={submitThreshold}
            className="w-full max-w-md space-y-5 rounded-xl bg-white p-6 shadow-xl"
          >
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Configure low-stock threshold
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {thresholdTarget.product.name} — {thresholdTarget.variant.name}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Current threshold</span>
                <span className="font-semibold text-slate-900">
                  {thresholdTarget.variant.lowStockThreshold}
                </span>
              </div>
              <div className="mt-2 flex justify-between">
                <span className="text-slate-500">Available stock</span>
                <span className="font-semibold text-blue-700">
                  {thresholdTarget.variant.stockQuantity -
                    thresholdTarget.variant.reservedStockQuantity}
                </span>
              </div>
            </div>

            <label className="block text-sm font-medium text-slate-700">
              New low-stock threshold
              <input
                type="number"
                min={0}
                max={2147483647}
                step={1}
                required
                value={thresholdValue}
                onChange={(event) => setThresholdValue(event.target.value)}
                className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-3"
                placeholder="Enter threshold"
              />
              <span className="mt-1 block text-xs text-slate-500">
                A warning appears when available stock reaches this value or
                below. Set to 0 to disable the low-stock warning.
              </span>
            </label>

            {thresholdError && (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {thresholdError}
              </p>
            )}

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setThresholdTarget(null)}
                disabled={thresholdSaving}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={thresholdSaving}>
                {thresholdSaving ? "Saving..." : "Save threshold"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

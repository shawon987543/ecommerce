"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [productsResponse, historyResponse] = await Promise.all([
        apiFetch("/products/admin/all?limit=100&page=1"),
        apiFetch("/products/inventory/transactions?limit=50"),
      ]);

      if (!productsResponse.ok) {
        throw new Error(await readError(productsResponse));
      }

      if (!historyResponse.ok) {
        throw new Error(await readError(historyResponse));
      }

      const productPayload = await productsResponse.json();
      const historyPayload = await historyResponse.json();

      setProducts(productPayload.data ?? []);
      setHistory(Array.isArray(historyPayload) ? historyPayload : []);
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

  const actionTitles: Record<ActionMode, string> = {
    adjust: "Adjust physical stock",
    reserve: "Reserve stock",
    release: "Release reserved stock",
    replenish: "Replenish stock",
  };

  return (
    <main className="min-h-screen bg-slate-50 p-5 md:p-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header>
          <p className="text-sm font-medium text-blue-600">Store operations</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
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
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <p className="text-sm text-slate-500">{item.label}</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {loading ? "..." : item.value.toLocaleString()}
              </p>
            </div>
          ))}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white">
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
                          <button
                            onClick={() =>
                              openAction({ product, variant }, "adjust")
                            }
                            className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-700"
                          >
                            Adjust
                          </button>
                          <button
                            onClick={() =>
                              openAction({ product, variant }, "replenish")
                            }
                            className="rounded-lg bg-green-600 px-3 py-2 text-xs font-medium text-white hover:bg-green-700"
                          >
                            Replenish
                          </button>

                          <button
                            onClick={() =>
                              openAction({ product, variant }, "reserve")
                            }
                            disabled={available === 0}
                            className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-medium text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Reserve
                          </button>

                          <button
                            onClick={() =>
                              openAction({ product, variant }, "release")
                            }
                            disabled={variant.reservedStockQuantity === 0}
                            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Release
                          </button>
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

        <section className="rounded-xl border border-slate-200 bg-white">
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
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : "Confirm"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

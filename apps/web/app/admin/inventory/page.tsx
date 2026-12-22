"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api";

type Variant = {
  id: string;
  name: string;
  sku: string;
  stockQuantity: number;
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

  const totalUnits = allRows.reduce(
    (total, row) => total + row.variant.stockQuantity,
    0,
  );

  const lowStock = allRows.filter(
    ({ variant }) =>
      variant.stockQuantity > 0 &&
      variant.stockQuantity <= variant.lowStockThreshold,
  ).length;

  const outOfStock = allRows.filter(
    ({ variant }) => variant.stockQuantity === 0,
  ).length;

  async function submitAdjustment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selected) return;

    const quantity = Number(change);

    if (!Number.isInteger(quantity) || quantity === 0) {
      setError("Enter a non-zero whole number.");
      return;
    }

    if (reason.trim().length < 3) {
      setError("Adjustment reason must contain at least 3 characters.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(
        `/products/variants/${selected.variant.id}/stock-adjustments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            change: quantity,
            reason: reason.trim(),
          }),
        },
      );

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setSuccess("Stock adjustment saved successfully.");
      setSelected(null);
      setChange("");
      setReason("");

      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Stock adjustment failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-5 md:p-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header>
          <p className="text-sm font-medium text-blue-600">Store operations</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Inventory Management
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Monitor product variants and manage stock adjustments.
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

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { label: "Total stock units", value: totalUnits },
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
                  <th className="px-5 py-3">Available stock</th>
                  <th className="px-5 py-3">Threshold</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ product, variant }) => {
                  const status =
                    variant.stockQuantity === 0
                      ? "Out of stock"
                      : variant.stockQuantity <= variant.lowStockThreshold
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
                      <td className="px-5 py-4 text-slate-600">
                        {variant.lowStockThreshold}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            status === "In stock"
                              ? "bg-green-100 text-green-700"
                              : status === "Low stock"
                                ? "bg-amber-100 text-700"
                                : "bg-red-100 text-red-700"
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <button
                          onClick={() => {
                            setSelected({ product, variant });
                            setError("");
                            setSuccess("");
                          }}
                          className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-700"
                        >
                          Adjust stock
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {!loading && rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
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
              Stock adjustment history
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Latest 50 inventory transactions.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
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
                      colSpan={6}
                      className="px-5 py-10 text-center text-slate-500"
                    >
                      No stock adjustments recorded yet.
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
            onSubmit={submitAdjustment}
            className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow-xl"
          >
            <div>
              <h2 className="text-xl font-bold text-slate-900">Adjust stock</h2>
              <p className="mt-1 text-sm text-slate-500">
                {selected.product.name} — {selected.variant.name}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Current stock: {selected.variant.stockQuantity}
              </p>
            </div>

            <label className="block text-sm font-medium text-slate-700">
              Quantity change
              <input
                type="number"
                step="1"
                required
                value={change}
                onChange={(event) => setChange(event.target.value)}
                placeholder="Example: 10 or -3"
                className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-3"
              />
              <span className="mt-1 block text-xs text-slate-500">
                Positive number increases stock; negative decreases it.
              </span>
            </label>

            <label className="block text-sm font-medium text-slate-700">
              Adjustment reason
              <textarea
                required
                minLength={3}
                maxLength={250}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="e.g. Received new shipment"
                rows={3}
                className="mt-2 w-full rounded-lg border border-slate-300 p-3"
              />
            </label>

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
                {saving ? "Saving..." : "Save adjustment"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

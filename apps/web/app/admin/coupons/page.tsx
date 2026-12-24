"use client";

import { AdminProfileMenu } from "@/components/admin/admin-profile-menu";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Search,
  Tag,
  Ticket,
  X,
  XCircle,
} from "lucide-react";
import { UserRole } from "@packages/shared";

import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";

import {
  apiFetch,
  clearAuthSession,
  getAuthSessionUser,
} from "../../../lib/api";

type Coupon = {
  id: string;
  code: string;
  type: "PERCENTAGE" | "FIXED_AMOUNT";
  value: string | number;
  minimumOrderAmount: string | number;
  usageLimit: number | null;
  perCustomerUsageLimit: number | null;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type CouponForm = {
  code: string;
  type: "PERCENTAGE" | "FIXED_AMOUNT";
  value: string;
  minimumOrderAmount: string;
  usageLimit: string;
  perCustomerUsageLimit: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
};

type Filter = "ALL" | "ACTIVE" | "INACTIVE";

const EMPTY_FORM: CouponForm = {
  code: "",
  type: "PERCENTAGE",
  value: "",
  minimumOrderAmount: "0",
  usageLimit: "",
  perCustomerUsageLimit: "",
  startsAt: "",
  expiresAt: "",
  isActive: true,
};

const inputClass =
  "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

const labelClass = "mb-1.5 block text-sm font-medium";

async function getErrorMessage(response: Response, fallback: string) {
  const data = await response.json().catch(() => null);
  const message = data?.message;

  if (Array.isArray(message)) return message.join(", ");
  return typeof message === "string" ? message : fallback;
}

function formatDate(value: string | null) {
  if (!value) return "No limit";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toDateTimeLocal(value: string | null) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const offset = date.getTimezoneOffset() * 60000;

  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function toIsoDate(value: string) {
  return value ? new Date(value).toISOString() : null;
}

function formatDiscount(coupon: Coupon) {
  const value = Number(coupon.value);

  return coupon.type === "PERCENTAGE"
    ? `${value}%`
    : `৳${value.toLocaleString("en-BD")}`;
}

function isExpired(coupon: Coupon) {
  return (
    !!coupon.expiresAt && new Date(coupon.expiresAt).getTime() <= Date.now()
  );
}

function isScheduled(coupon: Coupon) {
  return !!coupon.startsAt && new Date(coupon.startsAt).getTime() > Date.now();
}

export default function AdminCouponsPage() {
  const router = useRouter();

  const [authorized, setAuthorized] = useState(false);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeAction, setActiveAction] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [form, setForm] = useState<CouponForm>(EMPTY_FORM);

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

  const loadCoupons = useCallback(async () => {
    const response = await apiFetch("/coupons");

    if (response.status === 401) {
      clearAuthSession();
      router.replace("/login");
      return;
    }

    if (!response.ok) {
      throw new Error(
        await getErrorMessage(response, "Unable to load coupons."),
      );
    }

    const data: Coupon[] = await response.json();
    setCoupons(data);
  }, [router]);

  useEffect(() => {
    if (!authorized) return;

    let active = true;

    async function load() {
      try {
        await loadCoupons();
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load coupons.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [authorized, loadCoupons]);

  const activeCount = coupons.filter((coupon) => coupon.isActive).length;
  const inactiveCount = coupons.length - activeCount;

  const filteredCoupons = useMemo(() => {
    const query = search.trim().toLowerCase();

    return coupons.filter((coupon) => {
      const matchesFilter =
        filter === "ALL" ||
        (filter === "ACTIVE" && coupon.isActive) ||
        (filter === "INACTIVE" && !coupon.isActive);

      const matchesSearch =
        !query ||
        coupon.code.toLowerCase().includes(query) ||
        coupon.type.toLowerCase().includes(query);

      return matchesFilter && matchesSearch;
    });
  }, [coupons, filter, search]);

  function openCreateForm() {
    setEditingCoupon(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
    setError("");
    setSuccess("");
  }

  function openEditForm(coupon: Coupon) {
    setEditingCoupon(coupon);

    setForm({
      code: coupon.code,
      type: coupon.type,
      value: String(coupon.value),
      minimumOrderAmount: String(coupon.minimumOrderAmount),
      usageLimit: coupon.usageLimit?.toString() ?? "",
      perCustomerUsageLimit: coupon.perCustomerUsageLimit?.toString() ?? "",
      startsAt: toDateTimeLocal(coupon.startsAt),
      expiresAt: toDateTimeLocal(coupon.expiresAt),
      isActive: coupon.isActive,
    });

    setFormOpen(true);
    setError("");
    setSuccess("");
  }

  function closeForm() {
    if (saving) return;

    setFormOpen(false);
    setEditingCoupon(null);
    setForm(EMPTY_FORM);
  }

  function updateForm<K extends keyof CouponForm>(
    key: K,
    value: CouponForm[K],
  ) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    const code = form.code.trim().toUpperCase();
    const value = Number(form.value);
    const minimumOrderAmount = Number(form.minimumOrderAmount);

    if (!/^[A-Z0-9_-]{3,50}$/.test(code)) {
      setError(
        "Coupon code must be 3–50 characters and contain only letters, numbers, hyphens or underscores.",
      );
      return;
    }

    if (!Number.isFinite(value) || value <= 0) {
      setError("Discount value must be greater than zero.");
      return;
    }

    if (form.type === "PERCENTAGE" && value > 100) {
      setError("Percentage discount cannot exceed 100%.");
      return;
    }

    if (!Number.isFinite(minimumOrderAmount) || minimumOrderAmount < 0) {
      setError("Minimum order amount cannot be negative.");
      return;
    }

    if (
      form.usageLimit &&
      (!Number.isInteger(Number(form.usageLimit)) ||
        Number(form.usageLimit) < 1)
    ) {
      setError("Usage limit must be a positive whole number.");
      return;
    }

    if (
      form.perCustomerUsageLimit &&
      (!Number.isInteger(Number(form.perCustomerUsageLimit)) ||
        Number(form.perCustomerUsageLimit) < 1)
    ) {
      setError("Per-customer usage limit must be a positive whole number.");
      return;
    }

    if (
      form.startsAt &&
      form.expiresAt &&
      new Date(form.startsAt).getTime() >= new Date(form.expiresAt).getTime()
    ) {
      setError("Expiry date must be later than the start date.");
      return;
    }

    const payload = {
      code,
      type: form.type,
      value,
      minimumOrderAmount,
      usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
      perCustomerUsageLimit: form.perCustomerUsageLimit
        ? Number(form.perCustomerUsageLimit)
        : null,
      startsAt: toIsoDate(form.startsAt),
      expiresAt: toIsoDate(form.expiresAt),
      isActive: form.isActive,
    };

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(
        editingCoupon ? `/coupons/${editingCoupon.id}` : "/coupons",
        {
          method: editingCoupon ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(
            response,
            editingCoupon
              ? "Unable to update coupon."
              : "Unable to create coupon.",
          ),
        );
      }

      const savedCoupon: Coupon = await response.json();

      setCoupons((previous) => {
        if (editingCoupon) {
          return previous.map((coupon) =>
            coupon.id === savedCoupon.id ? savedCoupon : coupon,
          );
        }

        return [savedCoupon, ...previous];
      });

      setSuccess(
        editingCoupon
          ? `${savedCoupon.code} updated successfully.`
          : `${savedCoupon.code} created successfully.`,
      );

      setFormOpen(false);
      setEditingCoupon(null);
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save coupon.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(coupon: Coupon) {
    if (activeAction) return;

    const action = coupon.isActive ? "deactivate" : "activate";

    if (
      coupon.isActive &&
      !window.confirm(`Deactivate coupon ${coupon.code}?`)
    ) {
      return;
    }

    setActiveAction(true);
    setError("");
    setSuccess("");

    try {
      const response = coupon.isActive
        ? await apiFetch(`/coupons/${coupon.id}/deactivate`, {
            method: "PATCH",
          })
        : await apiFetch(`/coupons/${coupon.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isActive: true }),
          });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, `Unable to ${action} coupon.`),
        );
      }

      const updatedCoupon: Coupon = await response.json();

      setCoupons((previous) =>
        previous.map((item) =>
          item.id === updatedCoupon.id ? updatedCoupon : item,
        ),
      );

      setSuccess(
        `${updatedCoupon.code} ${
          updatedCoupon.isActive ? "activated" : "deactivated"
        } successfully.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Unable to ${action} coupon.`,
      );
    } finally {
      setActiveAction(false);
    }
  }

  async function refreshCoupons() {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await loadCoupons();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to refresh coupons.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (!authorized) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">
          Checking administrator access...
        </p>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      <div className="flex min-h-screen">
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-[#f8fafb] px-4 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="relative hidden w-full max-w-xs sm:block">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  aria-label="Search coupons"
                  placeholder="Search coupons..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="h-9 w-full rounded-lg border bg-[#fbfcfd] pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" aria-label="Notifications">
                <Bell className="size-4" />
              </Button>
              <AdminProfileMenu />
            </div>
          </header>

          <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
            <div>
              <p className="mb-3 text-sm text-muted-foreground">
                Dashboard <span className="mx-2">/</span> Marketing
                <span className="mx-2">/</span> Coupons
              </p>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-3xl font-semibold tracking-tight">
                    Coupons
                  </h1>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Create and manage discount coupons for your store.
                  </p>
                </div>

                <div className="flex items-center gap-2">

                  <Button onClick={openCreateForm}>
                    <Plus className="mr-2 size-4" />
                    Create coupon
                  </Button>
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                <span>{error}</span>
                <button
                  type="button"
                  aria-label="Dismiss error"
                  onClick={() => setError("")}
                >
                  <X className="size-4" />
                </button>
              </div>
            )}

            {success && (
              <div
                role="status"
                className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
              >
                <span>{success}</span>
                <button
                  type="button"
                  aria-label="Dismiss success message"
                  onClick={() => setSuccess("")}
                >
                  <X className="size-4" />
                </button>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <p className="text-sm text-muted-foreground">Total coupons</p>
                </CardHeader>
                <CardContent>
                  <CardTitle className="text-2xl">
                    {loading ? "—" : coupons.length}
                  </CardTitle>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <p className="text-sm text-muted-foreground">
                    Active coupons
                  </p>
                </CardHeader>
                <CardContent>
                  <CardTitle className="text-2xl text-emerald-600">
                    {loading ? "—" : activeCount}
                  </CardTitle>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <p className="text-sm text-muted-foreground">
                    Inactive coupons
                  </p>
                </CardHeader>
                <CardContent>
                  <CardTitle className="text-2xl">
                    {loading ? "—" : inactiveCount}
                  </CardTitle>
                </CardContent>
              </Card>
            </div>

            {formOpen && (
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                    <CardTitle>
                      {editingCoupon ? "Edit coupon" : "Create coupon"}
                    </CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {editingCoupon
                        ? "Update the coupon configuration."
                        : "Configure a new discount coupon."}
                    </p>
                  </div>

                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={closeForm}
                    disabled={saving}
                    aria-label="Close form"
                  >
                    <X className="size-4" />
                  </Button>
                </CardHeader>

                <CardContent>
                  <form onSubmit={handleSave} className="space-y-5">
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <label htmlFor="coupon-code" className={labelClass}>
                          Coupon code *
                        </label>
                        <input
                          id="coupon-code"
                          required
                          maxLength={50}
                          value={form.code}
                          onChange={(event) =>
                            updateForm("code", event.target.value.toUpperCase())
                          }
                          placeholder="e.g. WELCOME10"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="coupon-type" className={labelClass}>
                          Discount type *
                        </label>
                        <select
                          id="coupon-type"
                          value={form.type}
                          onChange={(event) =>
                            updateForm(
                              "type",
                              event.target.value as CouponForm["type"],
                            )
                          }
                          className={inputClass}
                        >
                          <option value="PERCENTAGE">Percentage (%)</option>
                          <option value="FIXED_AMOUNT">
                            Fixed amount (BDT)
                          </option>
                        </select>
                      </div>

                      <div>
                        <label htmlFor="coupon-value" className={labelClass}>
                          Discount value *
                        </label>
                        <input
                          id="coupon-value"
                          type="number"
                          required
                          min="0.01"
                          max={form.type === "PERCENTAGE" ? 100 : undefined}
                          step="0.01"
                          value={form.value}
                          onChange={(event) =>
                            updateForm("value", event.target.value)
                          }
                          placeholder={
                            form.type === "PERCENTAGE" ? "10" : "200"
                          }
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="coupon-minimum" className={labelClass}>
                          Minimum order amount (BDT)
                        </label>
                        <input
                          id="coupon-minimum"
                          type="number"
                          min="0"
                          step="0.01"
                          value={form.minimumOrderAmount}
                          onChange={(event) =>
                            updateForm("minimumOrderAmount", event.target.value)
                          }
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="coupon-limit" className={labelClass}>
                          Total usage limit
                        </label>
                        <input
                          id="coupon-limit"
                          type="number"
                          min="1"
                          step="1"
                          value={form.usageLimit}
                          onChange={(event) =>
                            updateForm("usageLimit", event.target.value)
                          }
                          placeholder="Unlimited"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="coupon-customer-limit"
                          className={labelClass}
                        >
                          Per-customer usage limit
                        </label>
                        <input
                          id="coupon-customer-limit"
                          type="number"
                          min="1"
                          step="1"
                          value={form.perCustomerUsageLimit}
                          onChange={(event) =>
                            updateForm(
                              "perCustomerUsageLimit",
                              event.target.value,
                            )
                          }
                          placeholder="Unlimited"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="coupon-starts" className={labelClass}>
                          Start date
                        </label>
                        <input
                          id="coupon-starts"
                          type="datetime-local"
                          value={form.startsAt}
                          onChange={(event) =>
                            updateForm("startsAt", event.target.value)
                          }
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="coupon-expires" className={labelClass}>
                          Expiry date
                        </label>
                        <input
                          id="coupon-expires"
                          type="datetime-local"
                          value={form.expiresAt}
                          onChange={(event) =>
                            updateForm("expiresAt", event.target.value)
                          }
                          className={inputClass}
                        />
                      </div>

                      <div className="flex items-center gap-3 pt-6">
                        <input
                          id="coupon-active"
                          type="checkbox"
                          checked={form.isActive}
                          onChange={(event) =>
                            updateForm("isActive", event.target.checked)
                          }
                          className="size-4 rounded border-input accent-emerald-600"
                        />
                        <label
                          htmlFor="coupon-active"
                          className="text-sm font-medium"
                        >
                          Coupon is active
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={closeForm}
                        disabled={saving}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={saving}>
                        {saving
                          ? "Saving..."
                          : editingCoupon
                            ? "Save changes"
                            : "Create coupon"}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>All coupons</CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {filteredCoupons.length} coupon
                      {filteredCoupons.length === 1 ? "" : "s"} found
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(["ALL", "ACTIVE", "INACTIVE"] as Filter[]).map((item) => (
                      <Button
                        key={item}
                        type="button"
                        size="sm"
                        variant={filter === item ? "default" : "outline"}
                        onClick={() => setFilter(item)}
                      >
                        {item === "ALL"
                          ? "All"
                          : item === "ACTIVE"
                            ? "Active"
                            : "Inactive"}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="relative sm:hidden">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    aria-label="Search coupons"
                    placeholder="Search by coupon code..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="h-10 w-full rounded-lg border bg-background pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
              </CardHeader>

              <CardContent>
                {loading ? (
                  <div className="py-12 text-center text-sm text-muted-foreground">
                    Loading coupons...
                  </div>
                ) : filteredCoupons.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <Ticket className="mb-3 size-10 text-muted-foreground/50" />
                    <p className="font-medium">No coupons found</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {search || filter !== "ALL"
                        ? "Try changing your search or filter."
                        : "Create your first coupon to get started."}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px] text-left text-sm">
                      <thead>
                        <tr className="border-b text-xs uppercase tracking-wide text-muted-foreground">
                          <th className="px-3 py-3 font-medium">Coupon</th>
                          <th className="px-3 py-3 font-medium">Discount</th>
                          <th className="px-3 py-3 font-medium">
                            Minimum order
                          </th>
                          <th className="px-3 py-3 font-medium">
                            Usage limits
                          </th>
                          <th className="px-3 py-3 font-medium">Validity</th>
                          <th className="px-3 py-3 font-medium">Status</th>
                          <th className="px-3 py-3 text-right font-medium">
                            Actions
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y">
                        {filteredCoupons.map((coupon) => {
                          const expired = isExpired(coupon);
                          const scheduled = isScheduled(coupon);

                          return (
                            <tr key={coupon.id} className="hover:bg-muted/40">
                              <td className="px-3 py-4">
                                <div className="flex items-center gap-2">
                                  <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                                    <Tag className="size-4" />
                                  </span>
                                  <div>
                                    <p className="font-semibold">
                                      {coupon.code}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      Created {formatDate(coupon.createdAt)}
                                    </p>
                                  </div>
                                </div>
                              </td>

                              <td className="px-3 py-4">
                                <p className="font-semibold">
                                  {formatDiscount(coupon)}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {coupon.type === "PERCENTAGE"
                                    ? "Percentage"
                                    : "Fixed amount"}
                                </p>
                              </td>

                              <td className="px-3 py-4 tabular-nums">
                                ৳
                                {Number(
                                  coupon.minimumOrderAmount,
                                ).toLocaleString("en-BD")}
                              </td>

                              <td className="px-3 py-4">
                                <p>Total: {coupon.usageLimit ?? "Unlimited"}</p>
                                <p className="text-xs text-muted-foreground">
                                  Per customer:{" "}
                                  {coupon.perCustomerUsageLimit ?? "Unlimited"}
                                </p>
                              </td>

                              <td className="px-3 py-4">
                                <div className="flex items-center gap-1.5 text-xs">
                                  <Calendar className="size-3.5 text-muted-foreground" />
                                  {coupon.startsAt
                                    ? formatDate(coupon.startsAt)
                                    : "Immediately"}
                                </div>
                                <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <Clock className="size-3.5" />
                                  {coupon.expiresAt
                                    ? formatDate(coupon.expiresAt)
                                    : "No expiry"}
                                </div>
                              </td>

                              <td className="px-3 py-4">
                                {expired ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
                                    <Clock className="size-3" />
                                    Expired
                                  </span>
                                ) : scheduled ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 text-xs font-medium text-blue-800">
                                    <Clock className="size-3" />
                                    Scheduled
                                  </span>
                                ) : coupon.isActive ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800">
                                    <CheckCircle2 className="size-3" />
                                    Active
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                                    <XCircle className="size-3" />
                                    Inactive
                                  </span>
                                )}
                              </td>

                              <td className="px-3 py-4">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => openEditForm(coupon)}
                                    aria-label={`Edit ${coupon.code}`}
                                  >
                                    <Pencil className="size-4" />
                                  </Button>

                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={activeAction}
                                    onClick={() =>
                                      void handleStatusChange(coupon)
                                    }
                                  >
                                    {coupon.isActive
                                      ? "Deactivate"
                                      : "Activate"}
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </main>
        </div>
      </div>
    </div>
  );
}

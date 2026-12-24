"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BarChart3,
  ShoppingCart,
  Package,
  Users,
  FileText,
  Store,
  Mail,
  MessageSquare,
  Folder,
  Calendar,
  CreditCard,
  HelpCircle,
  Search,
  Columns3,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Plus,
  Zap,
} from "lucide-react";

import { UserRole } from "@packages/shared";
import { Button } from "@repo/ui/components/button";
import { Badge } from "@repo/ui/components/badge";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { Skeleton } from "@repo/ui/components/skeleton";
import { SelectField } from "@repo/ui/components/select";
import {
  apiFetch,
  clearAuthSession,
  getAuthSessionUser,
} from "../../../lib/api";

type ProductStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

type ProductVariant = {
  id: string;
  name: string;
  sku: string;
  regularPrice: string;
  discountPrice: string | null;
  isDefault: boolean;
  isActive: boolean;
  stockQuantity: number;
  lowStockThreshold: number;
};

type Category = {
  id: string;
  name: string;
  isActive: boolean;
};

type Brand = {
  id: string;
  name: string;
  isActive: boolean;
};

type ProductImage = {
  id: string;
  secureUrl: string;
  publicId: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
};

type Product = {
  id: string;
  sku: string;
  name: string;
  slug: string;
  description: string | null;
  categoryId: string;
  category: Category;
  brandId: string | null;
  brand: Brand | null;
  status: ProductStatus;
  isFeatured: boolean;
  variants: ProductVariant[];
  images: ProductImage[];
  createdAt: string;
  updatedAt: string;
};

type PaginationMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type ProductListResponse = {
  data: Product[];
  meta: PaginationMeta;
};

type StatusFilter = "ALL" | ProductStatus;

const PAGE_SIZE = 20;

async function getErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  const data = await response.json().catch(() => null);
  const message = data?.message;

  if (Array.isArray(message)) return message.join(", ");

  return typeof message === "string" ? message : fallback;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatPrice(value: string | number) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return "â€”";

  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 2,
  }).format(amount);
}

function getProductPrice(product: Product) {
  const activeVariants = (product.variants ?? []).filter(
    (variant) => variant.isActive,
  );

  if (activeVariants.length === 0) return null;

  const prices = activeVariants.map((variant) =>
    Number(variant.discountPrice ?? variant.regularPrice),
  );

  const validPrices = prices.filter(Number.isFinite);

  if (validPrices.length === 0) return null;

  return Math.min(...validPrices);
}

function StatusBadge({ status }: { status: ProductStatus }) {
  const styles: Record<ProductStatus, string> = {
    PUBLISHED:
      "border border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-100",
    DRAFT:
      "border border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-100",
    ARCHIVED:
      "border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-100",
  };

  const labels: Record<ProductStatus, string> = {
    PUBLISHED: "Published",
    DRAFT: "Draft",
    ARCHIVED: "Archived",
  };

  return <Badge className={styles[status]}>{labels[status]}</Badge>;
}

function SidebarLink({
  icon: Icon,
  children,
  active = false,
  href,
}: {
  icon: React.ElementType;
  children: React.ReactNode;
  active?: boolean;
  href?: string;
}) {
  const className = `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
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

  if (href) {
    return (
      <Link
        href={href}
        className={className}
        style={active ? { color: "#FFFFFF" } : undefined}
      >
        {content}
      </Link>
    );
  }

  return (
    <div
      className={className}
      style={active ? { color: "#FFFFFF" } : undefined}
    >
      {content}
    </div>
  );
}

export default function AdminProductsPage() {
  const router = useRouter();

  const [authorized, setAuthorized] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionProductId, setActionProductId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [sortBy, setSortBy] = useState<"createdAt" | "name">("createdAt");
  const [sortOrder, setSortOrder] = useState<"ASC" | "DESC">("DESC");
  const [showBrand, setShowBrand] = useState(true);

  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });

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

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [search]);

  const handleUnauthorized = useCallback(() => {
    clearAuthSession();
    router.replace("/login");
  }, [router]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();

    params.set("page", String(page));
    params.set("limit", String(PAGE_SIZE));
    params.set("sortBy", sortBy);
    params.set("sortOrder", sortOrder);

    if (debouncedSearch) params.set("search", debouncedSearch);
    if (status !== "ALL") params.set("status", status);
    if (categoryId) params.set("categoryId", categoryId);
    if (brandId) params.set("brandId", brandId);

    return params.toString();
  }, [page, sortBy, sortOrder, debouncedSearch, status, categoryId, brandId]);

  const loadProducts = useCallback(
    async (signal?: AbortSignal) => {
      const response = await apiFetch(`/products/admin/all?${queryString}`, {
        signal,
      });

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to load products."),
        );
      }

      const result: ProductListResponse = await response.json();

      setProducts(result.data);
      setMeta(result.meta);
    },
    [queryString, handleUnauthorized],
  );

  useEffect(() => {
    if (!authorized) return;

    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError("");

      try {
        await loadProducts(controller.signal);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error ? err.message : "Unable to load products.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => controller.abort();
  }, [authorized, loadProducts]);

  useEffect(() => {
    if (!authorized) return;

    const controller = new AbortController();

    async function loadFilters() {
      try {
        const [categoryResponse, brandResponse] = await Promise.all([
          apiFetch("/categories/admin/all", { signal: controller.signal }),
          apiFetch("/brands/admin/all", { signal: controller.signal }),
        ]);

        if (categoryResponse.status === 401 || brandResponse.status === 401) {
          handleUnauthorized();
          return;
        }

        if (!categoryResponse.ok || !brandResponse.ok) {
          throw new Error("Unable to load category and brand filters.");
        }

        const [categoryData, brandData]: [Category[], Brand[]] =
          await Promise.all([categoryResponse.json(), brandResponse.json()]);

        if (controller.signal.aborted) return;

        setCategories(categoryData);
        setBrands(brandData);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load product filters.",
        );
      }
    }

    void loadFilters();

    return () => controller.abort();
  }, [authorized, handleUnauthorized]);

  function refreshProducts() {
    setError("");
    setLoading(true);

    void loadProducts()
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "Unable to refresh products.",
        );
      })
      .finally(() => setLoading(false));
  }

  async function handleProductAction(
    product: Product,
    action: "archive" | "restore",
  ) {
    const confirmed = window.confirm(
      action === "archive"
        ? `Are you sure you want to archive "${product.name}"?`
        : `Restore "${product.name}" as a draft?`,
    );

    if (!confirmed) return;

    setActionProductId(product.id);
    setError("");
    setLoading(true);

    try {
      const response = await apiFetch(
        action === "archive"
          ? `/products/${product.id}`
          : `/products/${product.id}/restore`,
        {
          method: action === "archive" ? "DELETE" : "PATCH",
        },
      );

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(
            response,
            action === "archive"
              ? "Unable to archive product."
              : "Unable to restore product.",
          ),
        );
      }

      await loadProducts();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to complete product action.",
      );
    } finally {
      setActionProductId(null);
      setLoading(false);
    }
  }

  function clearFilters() {
    setSearch("");
    setDebouncedSearch("");
    setStatus("ALL");
    setCategoryId("");
    setBrandId("");
    setSortBy("createdAt");
    setSortOrder("DESC");
    setPage(1);
  }

  function exportProducts() {
    const rows = [
      [
        "Name",
        "SKU",
        "Category",
        "Brand",
        "Status",
        "Variants",
        "Price",
        "Created",
      ],
      ...products.map((product) => [
        product.name,
        product.sku,
        product.category?.name ?? "",
        product.brand?.name ?? "",
        product.status,
        String((product.variants ?? []).length),
        String(getProductPrice(product) ?? ""),
        formatDate(product.createdAt),
      ]),
    ];
    const csv = rows
      .map((row) =>
        row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "products.csv";
    link.click();
    URL.revokeObjectURL(url);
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
        {sidebarOpen && (
          <button
            aria-label="Close navigation"
            className="fixed inset-0 z-30 bg-black/40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#202124] bg-[#090a0b] text-white transition-transform lg:static lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-16 items-center gap-3 border-b border-[#202124] px-5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Zap className="size-5" />
            </div>
            <Link href="/" className="leading-tight">
              <span className="block text-sm font-semibold">Voltique</span>
              <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-500">
                Dashboard
              </span>
            </Link>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto p-4">
            <div>
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Overview
              </p>
              <div className="space-y-1">
                <SidebarLink icon={LayoutDashboard}>Dashboard</SidebarLink>
                <SidebarLink icon={BarChart3}>Analytics</SidebarLink>
                <SidebarLink icon={Store}>eCommerce</SidebarLink>
                <SidebarLink icon={Users}>CRM</SidebarLink>
                <SidebarLink icon={Folder}>Project</SidebarLink>
                <SidebarLink icon={CreditCard}>Finance</SidebarLink>
                <SidebarLink icon={Users}>HR</SidebarLink>
                <SidebarLink icon={Mail}>Marketing</SidebarLink>
                <SidebarLink icon={HelpCircle}>Academy</SidebarLink>
                <SidebarLink icon={Package}>Logistics</SidebarLink>
                <SidebarLink icon={ShieldCheck}>SaaS</SidebarLink>
                <SidebarLink icon={BarChart3}>Charts</SidebarLink>
              </div>
            </div>

            <div>
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Commerce
              </p>
              <div className="space-y-1">
                <SidebarLink icon={ShoppingCart}>Orders</SidebarLink>
                <SidebarLink icon={Package} href="/admin/inventory">
                  Inventory
                </SidebarLink>
                <SidebarLink icon={Package} active href="/admin/products">
                  Products
                </SidebarLink>
                <SidebarLink icon={Users} href="/admin/customers">
                  Customers
                </SidebarLink>
                <SidebarLink icon={FileText}>Invoices</SidebarLink>
                <SidebarLink icon={Store}>Store operations</SidebarLink>
              </div>
            </div>

            <div>
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Apps
              </p>
              <div className="space-y-1">
                <SidebarLink icon={Mail}>Mail</SidebarLink>
                <SidebarLink icon={MessageSquare}>Chat</SidebarLink>
                <SidebarLink icon={Folder}>Files</SidebarLink>
                <SidebarLink icon={Calendar}>Calendar</SidebarLink>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-[#202124] p-4">
            <div className="flex size-9 items-center justify-center rounded-full bg-emerald-700 text-xs font-semibold">
              AD
            </div>
            <div>
              <p className="text-sm font-medium">Administrator</p>
              <p className="text-xs text-zinc-500">Admin</p>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-[#f8fafb] px-4 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setSidebarOpen(true)}
              >
                <Menu className="size-5" />
              </Button>

              <div className="relative hidden w-full max-w-xs sm:block">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  aria-label="Search anything"
                  placeholder="Search anything..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="h-9 w-full rounded-lg border bg-[#fbfcfd] pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <Button variant="ghost" size="icon" aria-label="Notifications">
                <Bell className="size-4" />
              </Button>

              <div className="flex items-center gap-2 border-l pl-3">
                <div className="flex size-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-800">
                  AD
                </div>
                <div className="hidden sm:block">
                  <p className="text-sm font-medium">Administrator</p>
                  <p className="text-xs text-muted-foreground">Admin</p>
                </div>
                <ChevronDown className="hidden size-4 text-muted-foreground sm:block" />
              </div>
            </div>
          </header>

          <main className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-6">
            <div>
              <p className="mb-3 text-sm text-muted-foreground">
                Dashboard <span className="mx-2">/</span> Commerce
                <span className="mx-2">/</span> Products
              </p>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-3xl font-semibold tracking-tight">
                    Products
                  </h1>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Browse and manage your product catalog.
                  </p>
                </div>

                <Link
                  href="/admin/products/new"
                  className="inline-flex h-10 items-center justify-center rounded-md bg-emerald-700 px-4 text-sm font-medium text-white hover:bg-emerald-800"
                  style={{ color: "#fff" }}
                >
                  <Plus className="mr-2 size-4" />
                  Add product
                </Link>
              </div>
            </div>

            <section className="space-y-4">
              <div
                className="inline-flex rounded-lg bg-muted p-1"
                role="tablist"
                aria-label="Filter products by status"
              >
                {(["ALL", "PUBLISHED", "DRAFT", "ARCHIVED"] as const).map(
                  (value) => {
                    const label =
                      value === "ALL"
                        ? "All products"
                        : value.charAt(0) + value.slice(1).toLowerCase();
                    return (
                      <button
                        key={value}
                        type="button"
                        role="tab"
                        aria-selected={status === value}
                        onClick={() => {
                          setStatus(value);
                          setPage(1);
                        }}
                        className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors ${status === value ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                      >
                        {label}
                      </button>
                    );
                  },
                )}
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <div className="relative min-w-0 w-full sm:max-w-sm">
                    <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      aria-label="Search products"
                      placeholder="Search products..."
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      className="h-9 w-full rounded-md border bg-background pl-9 pr-3 text-sm outline-none transition-shadow placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                  <SelectField
                    aria-label="Category"
                    value={categoryId}
                    onValueChange={(value) => {
                      setCategoryId(value);
                      setPage(1);
                    }}
                    placeholder="All categories"
                    triggerClassName="w-auto min-w-[140px]"
                    items={[
                      { value: null, label: "All categories" },
                      ...categories.map((category) => ({
                        value: category.id,
                        label: `${category.name}${category.isActive ? "" : " (Inactive)"}`,
                      })),
                    ]}
                  />

                  <SelectField
                    aria-label="Brand"
                    value={brandId}
                    onValueChange={(value) => {
                      setBrandId(value);
                      setPage(1);
                    }}
                    placeholder="All brands"
                    triggerClassName="w-auto min-w-[140px]"
                    items={[
                      { value: null, label: "All brands" },
                      ...brands.map((brand) => ({
                        value: brand.id,
                        label: `${brand.name}${brand.isActive ? "" : " (Inactive)"}`,
                      })),
                    ]}
                  />

                  <SelectField
                    aria-label="Sort products"
                    value={`${sortBy}:${sortOrder}`}
                    onValueChange={(value) => {
                      const [field, order] = value.split(":");
                      setSortBy(field as "createdAt" | "name");
                      setSortOrder(order as "ASC" | "DESC");
                      setPage(1);
                    }}
                    triggerClassName="w-auto min-w-[140px]"
                    items={[
                      { value: "createdAt:DESC", label: "Newest first" },
                      { value: "createdAt:ASC", label: "Oldest first" },
                      { value: "name:ASC", label: "Name Aâ€“Z" },
                      { value: "name:DESC", label: "Name Zâ€“A" },
                    ]}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearFilters}
                    className="h-9"
                  >
                    <SlidersHorizontal className="mr-2 size-4" /> Reset
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2 self-start sm:self-auto">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9"
                    aria-pressed={showBrand}
                    onClick={() => setShowBrand((visible) => !visible)}
                  >
                    <Columns3 className="mr-2 size-4" /> Columns
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9"
                    onClick={exportProducts}
                    disabled={products.length === 0}
                  >
                    Export
                  </Button>
                </div>
              </div>

              <Card className="overflow-hidden rounded-xl border-border/80 bg-card shadow-sm">
                <CardContent className="p-0">
                  {error && (
                    <div
                      role="alert"
                      className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                    >
                      {error}
                    </div>
                  )}

                  {loading ? (
                    <div className="space-y-3 p-4">
                      <Skeleton className="h-10 w-full" />
                      <Skeleton className="h-16 w-full" />
                      <Skeleton className="h-16 w-full" />
                      <Skeleton className="h-16 w-full" />
                      <Skeleton className="h-16 w-full" />
                    </div>
                  ) : products.length === 0 ? (
                    <div className="py-12 text-center">
                      <Package className="mx-auto mb-3 size-10 text-muted-foreground" />
                      <p className="font-medium">No products found</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Try changing your search or filters.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-4"
                        onClick={clearFilters}
                      >
                        Clear filters
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader className="bg-muted/30">
                            <TableRow>
                              <TableHead>Product</TableHead>
                              <TableHead>Category</TableHead>
                              <TableHead>Variants</TableHead>
                              <TableHead>Price</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Created</TableHead>
                              <TableHead className="text-right">
                                Actions
                              </TableHead>
                            </TableRow>
                          </TableHeader>

                          <TableBody>
                            {products.map((product) => {
                              const variants = product.variants ?? [];
                              const activeVariants = variants.filter(
                                (variant) => variant.isActive,
                              );
                              const totalStock = variants.reduce(
                                (total, variant) =>
                                  total + (variant.stockQuantity ?? 0),
                                0,
                              );
                              const lowStockVariants = variants.filter(
                                (variant) =>
                                  variant.stockQuantity > 0 &&
                                  variant.stockQuantity <=
                                    variant.lowStockThreshold,
                              ).length;
                              const outOfStockVariants = variants.filter(
                                (variant) => variant.stockQuantity === 0,
                              ).length;
                              const lowestPrice = getProductPrice(product);

                              return (
                                <TableRow key={product.id}>
                                  <TableCell>
                                    <div className="flex min-w-[260px] items-center gap-3">
                                      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/50">
                                        {product.images?.[0]?.secureUrl ? (
                                          <img
                                            src={product.images[0].secureUrl}
                                            alt={
                                              product.images[0].altText ||
                                              product.name
                                            }
                                            className="size-full object-cover"
                                          />
                                        ) : (
                                          <Package className="size-5 text-muted-foreground" />
                                        )}
                                      </div>

                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                          <p className="truncate font-semibold">
                                            {product.name}
                                          </p>
                                          {product.isFeatured && (
                                            <Star
                                              className="size-3.5 shrink-0 fill-amber-400 text-amber-500"
                                              aria-label="Featured product"
                                            />
                                          )}
                                        </div>

                                        <p className="mt-1 truncate text-xs text-muted-foreground">
                                          SKU {product.sku}{" "}
                                          <span className="px-1">Â·</span>{" "}
                                          {product.slug}
                                        </p>
                                      </div>
                                    </div>
                                  </TableCell>

                                  <TableCell>
                                    <div className="min-w-28">
                                      <p className="text-sm">
                                        {product.category?.name ?? "â€”"}
                                      </p>
                                      {showBrand && (
                                        <p className="mt-1 text-xs text-muted-foreground">
                                          {product.brand?.name ?? "No brand"}
                                        </p>
                                      )}
                                    </div>
                                  </TableCell>

                                  <TableCell>
                                    <div className="min-w-24">
                                      <p className="font-medium">
                                        {activeVariants.length} active
                                      </p>
                                      <p className="text-xs text-muted-foreground">
                                        {variants.length}{" "}
                                        {variants.length === 1
                                          ? "variant"
                                          : "variants"}
                                      </p>
                                      <p className="mt-1 text-xs text-muted-foreground">
                                        Stock: {totalStock} Â· Low:{" "}
                                        {lowStockVariants} Â· Out:{" "}
                                        {outOfStockVariants}
                                      </p>
                                    </div>
                                  </TableCell>

                                  <TableCell>
                                    <span className="whitespace-nowrap font-medium">
                                      {lowestPrice === null
                                        ? "â€”"
                                        : formatPrice(lowestPrice)}
                                    </span>
                                  </TableCell>

                                  <TableCell>
                                    <StatusBadge status={product.status} />
                                  </TableCell>

                                  <TableCell>
                                    <span className="whitespace-nowrap text-sm text-muted-foreground">
                                      {formatDate(product.createdAt)}
                                    </span>
                                  </TableCell>

                                  <TableCell>
                                    <div className="flex items-center justify-end gap-2">
                                      {product.status === "ARCHIVED" ? (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          disabled={
                                            loading ||
                                            actionProductId === product.id
                                          }
                                          onClick={() =>
                                            handleProductAction(
                                              product,
                                              "restore",
                                            )
                                          }
                                        >
                                          {actionProductId === product.id
                                            ? "Restoring..."
                                            : "Restore"}
                                        </Button>
                                      ) : (
                                        <>
                                          <Link
                                            href={`/admin/products/${product.id}/edit`}
                                            className="inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium transition-colors hover:bg-muted"
                                          >
                                            Edit
                                          </Link>

                                          <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={
                                              loading ||
                                              actionProductId === product.id
                                            }
                                            onClick={() =>
                                              handleProductAction(
                                                product,
                                                "archive",
                                              )
                                            }
                                          >
                                            {actionProductId === product.id
                                              ? "Archiving..."
                                              : "Archive"}
                                          </Button>
                                        </>
                                      )}
                                    </div>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>

                      <div className="flex flex-col gap-3 border-t px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-sm text-muted-foreground">
                          Showing{" "}
                          {meta.total === 0
                            ? 0
                            : (meta.page - 1) * meta.limit + 1}{" "}
                          to {Math.min(meta.page * meta.limit, meta.total)} of{" "}
                          {meta.total} products
                        </p>

                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={page <= 1 || loading}
                            onClick={() => setPage((current) => current - 1)}
                          >
                            <ChevronLeft className="mr-1 size-4" />
                            Previous
                          </Button>

                          <span className="min-w-20 text-center text-sm text-muted-foreground">
                            Page {meta.page} of {Math.max(meta.totalPages, 1)}
                          </span>

                          <Button
                            variant="outline"
                            size="sm"
                            disabled={page >= meta.totalPages || loading}
                            onClick={() => setPage((current) => current + 1)}
                          >
                            Next
                            <ChevronRight className="ml-1 size-4" />
                          </Button>
                        </div>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}

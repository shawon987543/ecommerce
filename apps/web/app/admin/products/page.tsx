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
  Settings,
  HelpCircle,
  Search,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Tag,
  Plus,
} from "lucide-react";

import { UserRole } from "@packages/shared";
import { Button } from "@repo/ui/components/button";
import { Badge } from "@repo/ui/components/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { Skeleton } from "@repo/ui/components/skeleton";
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

  if (!Number.isFinite(amount)) return "—";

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
      ? "bg-[#171717] font-medium"
      : "text-[#71717a] hover:bg-[#f0f0f0] hover:text-[#18181b]"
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

  const activeVariantCount = products.reduce(
    (total, product) =>
      total +
      (product.variants ?? []).filter((variant) => variant.isActive).length,
    0,
  );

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
          className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#e5e7eb] bg-[#fafafa] transition-transform lg:static lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-16 items-center border-b px-6">
            <Link href="/" className="text-2xl font-bold tracking-tight">
              voltique<span className="text-primary">.</span>
            </Link>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto p-4">
            <div>
              <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Overview
              </p>
              <div className="space-y-1">
                <SidebarLink icon={LayoutDashboard}>Dashboard</SidebarLink>
                <SidebarLink icon={BarChart3}>Analytics</SidebarLink>
              </div>
            </div>

            <div>
              <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Commerce
              </p>
              <div className="space-y-1">
                <SidebarLink icon={ShoppingCart}>Orders</SidebarLink>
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
              <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Apps
              </p>
              <div className="space-y-1">
                <SidebarLink icon={Mail}>Mail</SidebarLink>
                <SidebarLink icon={MessageSquare}>Chat</SidebarLink>
                <SidebarLink icon={Folder}>Files</SidebarLink>
                <SidebarLink icon={Calendar}>Calendar</SidebarLink>
              </div>
            </div>

            <div>
              <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Finance
              </p>
              <div className="space-y-1">
                <SidebarLink icon={CreditCard}>Billing</SidebarLink>
              </div>
            </div>

            <div>
              <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                System
              </p>
              <div className="space-y-1">
                <SidebarLink icon={ShieldCheck}>Roles</SidebarLink>
                <SidebarLink icon={Settings}>Settings</SidebarLink>
                <SidebarLink icon={HelpCircle}>Help & Support</SidebarLink>
              </div>
            </div>
          </div>

          <div className="border-t p-4">
            <p className="text-xs text-muted-foreground">Voltique Admin</p>
            <p className="mt-1 text-sm font-medium">Administrator panel</p>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-background px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setSidebarOpen(true)}
              >
                <Menu className="size-5" />
              </Button>

              <span className="hidden text-sm text-muted-foreground sm:block">
                Admin / Commerce / Products
              </span>
              <span className="text-sm font-medium sm:hidden">Products</span>
            </div>

            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" aria-label="Notifications">
                <Bell className="size-4" />
              </Button>

              <div className="flex items-center gap-2 border-l pl-3">
                <div className="flex size-9 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                  A
                </div>
                <div className="hidden sm:block">
                  <p className="text-sm font-medium">Administrator</p>
                  <p className="text-xs text-muted-foreground">Admin</p>
                </div>
                <ChevronDown className="hidden size-4 text-muted-foreground sm:block" />
              </div>
            </div>
          </header>

          <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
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
                    Manage your product catalog, variants and publishing status.
                  </p>
                </div>

                <Link
                  href="/admin/products/new"
                  className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium hover:bg-primary/90"
                  style={{ color: "#FFFFFF" }}
                >
                  <Plus className="mr-2 size-4" />
                  Add product
                </Link>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <p className="text-sm text-muted-foreground">
                    Matching products
                  </p>
                </CardHeader>
                <CardContent>
                  <CardTitle className="text-2xl">
                    {loading ? "—" : meta.total}
                  </CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Based on current filters
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <p className="text-sm text-muted-foreground">
                    Products on this page
                  </p>
                </CardHeader>
                <CardContent>
                  <CardTitle className="text-2xl">
                    {loading ? "—" : products.length}
                  </CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Maximum {PAGE_SIZE} per page
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <p className="text-sm text-muted-foreground">
                    Active variants on this page
                  </p>
                </CardHeader>
                <CardContent>
                  <CardTitle className="text-2xl">
                    {loading ? "—" : activeVariantCount}
                  </CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Across current page products
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="gap-4">
                <div>
                  <CardTitle>Product catalog</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Search, filter and review your products.
                  </p>
                </div>

                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        aria-label="Search products"
                        placeholder="Search by product name, SKU or slug..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        className="h-10 w-full rounded-lg border bg-background pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>

                    <Button
                      variant="outline"
                      onClick={clearFilters}
                      className="shrink-0"
                    >
                      <SlidersHorizontal className="mr-2 size-4" />
                      Clear filters
                    </Button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <select
                      aria-label="Filter by status"
                      value={status}
                      onChange={(event) => {
                        setStatus(event.target.value as StatusFilter);
                        setPage(1);
                      }}
                      className="h-10 rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="ALL">All statuses</option>
                      <option value="DRAFT">Draft</option>
                      <option value="PUBLISHED">Published</option>
                      <option value="ARCHIVED">Archived</option>
                    </select>

                    <select
                      aria-label="Filter by category"
                      value={categoryId}
                      onChange={(event) => {
                        setCategoryId(event.target.value);
                        setPage(1);
                      }}
                      className="h-10 rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="">All categories</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                          {!category.isActive ? " (Inactive)" : ""}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter by brand"
                      value={brandId}
                      onChange={(event) => {
                        setBrandId(event.target.value);
                        setPage(1);
                      }}
                      className="h-10 rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="">All brands</option>
                      {brands.map((brand) => (
                        <option key={brand.id} value={brand.id}>
                          {brand.name}
                          {!brand.isActive ? " (Inactive)" : ""}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Sort products"
                      value={`${sortBy}:${sortOrder}`}
                      onChange={(event) => {
                        const [field, order] = event.target.value.split(":");
                        setSortBy(field as "createdAt" | "name");
                        setSortOrder(order as "ASC" | "DESC");
                        setPage(1);
                      }}
                      className="h-10 rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="createdAt:DESC">Newest first</option>
                      <option value="createdAt:ASC">Oldest first</option>
                      <option value="name:ASC">Name A–Z</option>
                      <option value="name:DESC">Name Z–A</option>
                    </select>
                  </div>
                </div>
              </CardHeader>

              <CardContent>
                {error && (
                  <div
                    role="alert"
                    className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                  >
                    {error}
                  </div>
                )}

                {loading ? (
                  <div className="space-y-3">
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
                        <TableHeader>
                          <TableRow>
                            <TableHead>Product</TableHead>
                            <TableHead>Category / Brand</TableHead>
                            <TableHead>Variants</TableHead>
                            <TableHead>Price from</TableHead>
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
                            const lowestPrice = getProductPrice(product);

                            return (
                              <TableRow key={product.id}>
                                <TableCell>
                                  <div className="flex min-w-[230px] items-center gap-3">
                                    <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/50">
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

                                      <p className="mt-1 text-xs text-muted-foreground">
                                        SKU: {product.sku}
                                      </p>
                                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                        {product.slug}
                                      </p>
                                    </div>
                                  </div>
                                </TableCell>

                                <TableCell>
                                  <div className="min-w-[130px] space-y-1">
                                    <p className="flex items-center gap-1.5 text-sm">
                                      <Folder className="size-3.5 text-muted-foreground" />
                                      {product.category?.name ?? "—"}
                                    </p>
                                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                      <Tag className="size-3.5" />
                                      {product.brand?.name ?? "No brand"}
                                    </p>
                                  </div>
                                </TableCell>

                                <TableCell>
                                  <div className="min-w-[90px]">
                                    <p className="font-medium">
                                      {variants.length}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {activeVariants.length} active
                                    </p>
                                  </div>
                                </TableCell>

                                <TableCell>
                                  <span className="whitespace-nowrap font-medium">
                                    {lowestPrice === null
                                      ? "—"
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

                    <div className="mt-5 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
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
          </main>
        </div>
      </div>
    </div>
  );
}

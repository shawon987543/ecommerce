"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  ChevronDown,
  HelpCircle,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Store,
  Tag,
  Trash2,
  Users,
  X,
  Zap,
  Check,
  XCircle,
} from "lucide-react";

import { UserRole } from "@packages/shared";
import { clearAuthSession, getAuthSessionUser } from "../../../lib/api";
import {
  deleteAdminProductReview,
  getAdminProductReviews,
  updateAdminReviewStatus,
  type AdminProductReview,
  type AdminProductReviewsResponse,
  type ProductReviewStatus,
} from "../../../lib/reviews";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";

type ReviewFilter = "ALL" | ProductReviewStatus;

const PAGE_SIZE = 10;

function SidebarLink({
  href,
  icon: Icon,
  children,
  active = false,
}: {
  href: string;
  icon: React.ElementType;
  children: React.ReactNode;
  active?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
        active
          ? "bg-white/10 text-white"
          : "text-slate-400 hover:bg-white/5 hover:text-white"
      }`}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span>{children}</span>
    </Link>
  );
}

function RatingStars({ rating }: { rating: number }) {
  return (
    <span className="whitespace-nowrap text-amber-500">
      {"\u2605".repeat(rating)}
      <span className="text-slate-300">
        {"\u2605".repeat(Math.max(0, 5 - rating))}
      </span>
      <span className="ml-1 text-xs text-slate-500">{rating}/5</span>
    </span>
  );
}

function StatusBadge({ status }: { status: ProductReviewStatus }) {
  const styles: Record<ProductReviewStatus, string> = {
    PENDING: "border-amber-200 bg-amber-50 text-amber-700",
    APPROVED: "border-green-200 bg-green-50 text-green-700",
    REJECTED: "border-red-200 bg-red-50 text-red-700",
  };

  return (
    <Badge variant="outline" className={styles[status]}>
      {status}
    </Badge>
  );
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-BD", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

export default function AdminReviewsPage() {
  const router = useRouter();

  const [reviews, setReviews] = useState<AdminProductReview[]>([]);
  const [filter, setFilter] = useState<ReviewFilter>("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<AdminProductReview | null>(
    null,
  );

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await getAdminProductReviews({
        page,
        limit: PAGE_SIZE,
        status: filter === "ALL" ? undefined : filter,
      });

      if (!response.ok) {
        throw new Error("Failed to load reviews.");
      }

      const result = (await response.json()) as AdminProductReviewsResponse;

      setReviews(result.data);
      setTotal(result.meta.total);
      setTotalPages(Math.max(1, result.meta.totalPages));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [page, filter]);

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

    void loadReviews();
  }, [router, loadReviews]);

  const filteredReviews = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return reviews;

    return reviews.filter((review) => {
      return (
        review.title.toLowerCase().includes(query) ||
        review.comment.toLowerCase().includes(query) ||
        review.productName.toLowerCase().includes(query) ||
        review.reviewerName.toLowerCase().includes(query)
      );
    });
  }, [reviews, search]);

  async function handleStatusChange(
    reviewId: string,
    status: ProductReviewStatus,
  ) {
    setProcessingId(reviewId);
    setError("");

    try {
      const response = await updateAdminReviewStatus(reviewId, status);

      if (!response.ok) {
        throw new Error("Could not update review status.");
      }

      await loadReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setProcessingId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;

    setProcessingId(deleteTarget.id);
    setError("");

    try {
      const response = await deleteAdminProductReview(deleteTarget.id);

      if (!response.ok) {
        throw new Error("Could not delete review.");
      }

      setDeleteTarget(null);

      if (reviews.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        await loadReviews();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setProcessingId(null);
    }
  }

  function handleFilterChange(nextFilter: ReviewFilter) {
    setFilter(nextFilter);
    setPage(1);
    setSearch("");
  }

  function handleLogout() {
    clearAuthSession();
    router.replace("/login");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-slate-950 lg:flex">
        <div className="flex h-16 items-center gap-2 border-b border-white/10 px-6">
          <Zap className="h-6 w-6 text-amber-400" />
          <span className="text-xl font-bold text-white">Voltique</span>
          <Badge className="ml-auto bg-white/10 text-slate-300">Admin</Badge>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Overview
          </p>

          <SidebarLink href="/admin" icon={LayoutDashboard}>
            Dashboard
          </SidebarLink>
          <SidebarLink href="/admin/analytics" icon={BarChart3}>
            Analytics
          </SidebarLink>

          <p className="mb-3 mt-7 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Commerce
          </p>

          <SidebarLink href="/admin/orders" icon={ShoppingCart}>
            Orders
          </SidebarLink>
          <SidebarLink href="/admin/products" icon={Package}>
            Products
          </SidebarLink>
          <SidebarLink href="/admin/categories" icon={Tag}>
            Categories
          </SidebarLink>
          <SidebarLink href="/admin/brands" icon={Store}>
            Brands
          </SidebarLink>
          <SidebarLink href="/admin/reviews" icon={MessageSquare} active>
            Reviews
          </SidebarLink>

          <p className="mb-3 mt-7 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Management
          </p>

          <SidebarLink href="/admin/users" icon={Users}>
            Users
          </SidebarLink>
          <SidebarLink href="/admin/settings" icon={Settings}>
            Settings
          </SidebarLink>
          <SidebarLink href="/admin/help" icon={HelpCircle}>
            Help & Support
          </SidebarLink>
        </nav>

        <div className="border-t border-white/10 p-4">
          <Button
            variant="ghost"
            className="w-full justify-start text-slate-400 hover:text-white"
            onClick={handleLogout}
          >
            <X className="mr-2 h-4 w-4" />
            Sign out
          </Button>
        </div>
      </aside>

      <main className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="lg:hidden">
              <Menu className="h-5 w-5" />
            </Button>

            <div>
              <h1 className="text-lg font-semibold text-slate-900">
                Reviews & Ratings
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Manage customer product reviews
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadReviews()}
              disabled={loading}
            >
              <RefreshCw
                className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>

            <Button variant="ghost" size="icon">
              <Bell className="h-5 w-5" />
            </Button>

            <div className="hidden items-center gap-2 sm:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                A
              </div>
              <span className="text-sm font-medium">Admin</span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </div>
          </div>
        </header>

        <div className="space-y-6 p-4 sm:p-6 lg:p-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">
                Product Reviews
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Review customer feedback and manage moderation.
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">
                  Total Reviews
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-slate-900">{total}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Reviews matching current filter
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">
                  Reviews on This Page
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-slate-900">
                  {reviews.length}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Currently loaded reviews
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="gap-4">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <CardTitle>Customer Feedback</CardTitle>

                <div className="relative w-full md:max-w-xs">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search loaded reviews..."
                    className="h-10 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {(["ALL", "PENDING", "APPROVED", "REJECTED"] as const).map(
                  (item) => (
                    <Button
                      key={item}
                      size="sm"
                      variant={filter === item ? "default" : "outline"}
                      onClick={() => handleFilterChange(item)}
                    >
                      {item === "ALL" ? "All Reviews" : item}
                    </Button>
                  ),
                )}
              </div>
            </CardHeader>

            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Review</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Rating</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="h-32 text-center text-slate-500"
                        >
                          Loading reviews...
                        </TableCell>
                      </TableRow>
                    ) : filteredReviews.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="h-32 text-center text-slate-500"
                        >
                          No reviews found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredReviews.map((review) => (
                        <TableRow key={review.id}>
                          <TableCell className="max-w-xs">
                            <p className="font-medium text-slate-900">
                              {review.title}
                            </p>
                            <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                              {review.comment}
                            </p>
                            <p className="mt-1 text-xs font-medium text-slate-600">
                              Product: {review.productName}
                            </p>
                          </TableCell>

                          <TableCell className="whitespace-nowrap">
                            {review.reviewerName}
                          </TableCell>

                          <TableCell>
                            <RatingStars rating={review.rating} />
                          </TableCell>

                          <TableCell>
                            <StatusBadge status={review.status} />
                          </TableCell>

                          <TableCell className="whitespace-nowrap text-sm text-slate-500">
                            {formatDate(review.createdAt)}
                          </TableCell>

                          <TableCell>
                            <div className="flex justify-end gap-1">
                              {review.status !== "APPROVED" && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Approve review"
                                  disabled={processingId === review.id}
                                  onClick={() =>
                                    void handleStatusChange(
                                      review.id,
                                      "APPROVED",
                                    )
                                  }
                                  className="text-green-600 hover:bg-green-50"
                                >
                                  <Check className="h-4 w-4" />
                                </Button>
                              )}

                              {review.status !== "REJECTED" && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Reject review"
                                  disabled={processingId === review.id}
                                  onClick={() =>
                                    void handleStatusChange(
                                      review.id,
                                      "REJECTED",
                                    )
                                  }
                                  className="text-amber-600 hover:bg-amber-50"
                                >
                                  <XCircle className="h-4 w-4" />
                                </Button>
                              )}

                              <Button
                                size="icon"
                                variant="ghost"
                                title="Delete review"
                                disabled={processingId === review.id}
                                onClick={() => setDeleteTarget(review)}
                                className="text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="mt-5 flex flex-col justify-between gap-3 border-t pt-4 sm:flex-row sm:items-center">
                <p className="text-sm text-slate-500">
                  Page {page} of {totalPages} · {total} reviews
                </p>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((current) => current - 1)}
                  >
                    Previous
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages || loading}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !processingId) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this review?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The selected customer review will be
              permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(processingId)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
              disabled={Boolean(processingId)}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {processingId ? "Deleting..." : "Delete Review"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

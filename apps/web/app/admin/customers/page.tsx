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
  ChevronLeft,
  ChevronRight,
  Bell,
  ChevronDown,
  Menu,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { UserRole, UserStatus } from "@packages/shared";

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
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  apiFetch,
  clearAuthSession,
  getAuthSessionUser,
} from "../../../lib/api";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/ui/components/avatar";

type Customer = {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  profile: {
    firstName: string | null;
    lastName: string | null;
    profileImageUrl: string | null;
  } | null;
};

type Filter = "ALL" | "ACTIVE" | "INACTIVE";

type TargetStatus = UserStatus.ACTIVE | UserStatus.SUSPENDED;

const PAGE_SIZE = 10;

async function getErrorMessage(response: Response, fallback: string) {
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

function getCustomerName(customer: Customer) {
  const name = [customer.profile?.firstName, customer.profile?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  return name || customer.email.split("@")[0] || customer.email;
}

function getCustomerInitials(customer: Customer) {
  const name = getCustomerName(customer);

  const initials = name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  return initials || "CU";
}

function StatusBadge({ status }: { status: UserStatus }) {
  if (status === UserStatus.ACTIVE) {
    return (
      <Badge className="border border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
        Active
      </Badge>
    );
  }

  if (status === UserStatus.SUSPENDED) {
    return (
      <Badge className="border border-rose-300 bg-rose-100 text-rose-800 hover:bg-rose-100">
        Inactive
      </Badge>
    );
  }

  return (
    <Badge className="border border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-100">
      Pending verification
    </Badge>
  );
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
  const className = `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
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
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }

  return <div className={className}>{content}</div>;
}

export default function AdminCustomersPage() {
  const router = useRouter();

  const [authorized, setAuthorized] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showVerification, setShowVerification] = useState(true);
  const [activeAction, setActiveAction] = useState(false);

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null,
  );
  const [targetStatus, setTargetStatus] = useState<TargetStatus | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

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

  const loadCustomers = useCallback(async () => {
    const response = await apiFetch("/users");

    if (response.status === 401) {
      clearAuthSession();
      router.replace("/login");
      return;
    }

    if (!response.ok) {
      throw new Error(
        await getErrorMessage(response, "Unable to load customers."),
      );
    }

    const data: Customer[] = await response.json();

    setCustomers(data.filter((user) => user.role === UserRole.CUSTOMER));
  }, [router]);

  useEffect(() => {
    if (!authorized) return;

    let active = true;

    async function load() {
      try {
        await loadCustomers();
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load customers.",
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
  }, [authorized, loadCustomers]);

  const filteredCustomers = useMemo(() => {
    return customers.filter((customer) => {
      const matchesFilter =
        filter === "ALL" ||
        (filter === "ACTIVE" && customer.status === UserStatus.ACTIVE) ||
        (filter === "INACTIVE" && customer.status === UserStatus.SUSPENDED);

      const query = search.trim().toLowerCase();
      const matchesSearch = `${getCustomerName(customer)} ${customer.email}`
        .toLowerCase()
        .includes(query);

      return matchesFilter && matchesSearch;
    });
  }, [customers, filter, search]);

  const pageCount = Math.max(
    1,
    Math.ceil(filteredCustomers.length / PAGE_SIZE),
  );
  const currentPage = Math.min(page, pageCount);
  const visibleCustomers = filteredCustomers.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function exportCustomers() {
    const rows = [
      ["Name", "Email", "Status", "Email verified", "Joined"],
      ...filteredCustomers.map((customer) => [
        getCustomerName(customer),
        customer.email,
        customer.status,
        customer.emailVerifiedAt ? "Yes" : "No",
        formatDate(customer.createdAt),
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
    link.download = "customers.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function openStatusDialog(customer: Customer, status: TargetStatus) {
    setSelectedCustomer(customer);
    setTargetStatus(status);
    setDialogOpen(true);
    setError("");
    setSuccess("");
  }

  async function handleStatusChange() {
    if (!selectedCustomer || !targetStatus || activeAction) return;

    setActiveAction(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(`/users/${selectedCustomer.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: targetStatus }),
      });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to update customer."),
        );
      }

      const updatedCustomer: Customer = await response.json();

      setCustomers((previous) =>
        previous.map((customer) =>
          customer.id === updatedCustomer.id
            ? { ...customer, ...updatedCustomer, profile: customer.profile }
            : customer,
        ),
      );

      setSuccess(
        `${updatedCustomer.email} ${
          targetStatus === UserStatus.SUSPENDED
            ? "has been suspended."
            : "has been activated."
        }`,
      );

      setDialogOpen(false);
      setSelectedCustomer(null);
      setTargetStatus(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update customer.",
      );
    } finally {
      setActiveAction(false);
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
                <SidebarLink icon={Package} href="/admin/products">
                  Products
                </SidebarLink>
                <SidebarLink icon={Users} active>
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

            <div className="flex items-center gap-3">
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
                <span className="mx-2">/</span> Customers
              </p>
              <h1 className="text-3xl font-semibold tracking-tight">
                Customers
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                View and manage your customer base.
              </p>
            </div>

            <section className="space-y-4">
              <div
                className="inline-flex rounded-lg bg-muted p-1"
                role="tablist"
                aria-label="Filter customers by status"
              >
                {(["ALL", "ACTIVE", "INACTIVE"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={filter === item}
                    onClick={() => {
                      setFilter(item);
                      setPage(1);
                    }}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors ${filter === item ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {item === "ALL"
                      ? "All"
                      : item === "ACTIVE"
                        ? "Active"
                        : "Inactive"}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative min-w-0 w-full sm:max-w-sm">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    aria-label="Search customers"
                    placeholder="Search customers..."
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(1);
                    }}
                    className="h-9 w-full rounded-md border bg-background pl-9 pr-3 text-sm outline-none transition-shadow placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
                <div className="flex gap-2 self-start sm:self-auto">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9"
                    aria-pressed={showVerification}
                    onClick={() => setShowVerification((visible) => !visible)}
                  >
                    <Columns3 className="mr-2 size-4" /> Columns
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9"
                    onClick={exportCustomers}
                    disabled={filteredCustomers.length === 0}
                  >
                    Export
                  </Button>
                </div>
              </div>

              <Card className="overflow-hidden rounded-xl border-border/80 bg-card shadow-sm">
                <CardContent className="p-0">
                  {error && (
                    <p role="alert" className="m-4 text-sm text-destructive">
                      {error}
                    </p>
                  )}

                  {success && (
                    <p role="status" className="m-4 text-sm text-green-600">
                      {success}
                    </p>
                  )}

                  {loading ? (
                    <div className="space-y-3 p-4">
                      <Skeleton className="h-10 w-full" />
                      <Skeleton className="h-12 w-full" />
                      <Skeleton className="h-12 w-full" />
                      <Skeleton className="h-12 w-full" />
                    </div>
                  ) : filteredCustomers.length === 0 ? (
                    <div className="py-12 text-center">
                      <Users className="mx-auto mb-3 size-9 text-muted-foreground" />
                      <p className="font-medium">No customers found</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Try changing the filter or search term.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader className="bg-muted/30">
                          <TableRow className="border-b border-[#e4e4e7]">
                            <TableHead>Customer</TableHead>
                            {showVerification && (
                              <TableHead>Verification</TableHead>
                            )}
                            <TableHead>Status</TableHead>
                            <TableHead>Joined</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                          </TableRow>
                        </TableHeader>

                        <TableBody className="[&_tr:last-child]:border-b">
                          {visibleCustomers.map((customer) => (
                            <TableRow
                              key={customer.id}
                              className="border-b border-[#e4e4e7]"
                            >
                              <TableCell>
                                <div className="flex min-w-[220px] items-center gap-3">
                                  <Avatar
                                    size="lg"
                                    className="ring-1 ring-border"
                                  >
                                    <AvatarImage
                                      src={
                                        customer.profile?.profileImageUrl ??
                                        undefined
                                      }
                                      alt={getCustomerName(customer)}
                                    />
                                    <AvatarFallback className="bg-blue-100 font-semibold text-blue-700">
                                      {getCustomerInitials(customer)}
                                    </AvatarFallback>
                                  </Avatar>

                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-foreground">
                                      {getCustomerName(customer)}
                                    </p>
                                    <p className="mt-1 truncate text-xs text-muted-foreground">
                                      {customer.email}
                                    </p>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                      Customer
                                    </p>
                                  </div>
                                </div>
                              </TableCell>

                              {showVerification && (
                                <TableCell>
                                  {customer.emailVerifiedAt ? (
                                    <Badge className="border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50">
                                      Verified
                                    </Badge>
                                  ) : (
                                    <Badge className="border border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-100">
                                      Not verified
                                    </Badge>
                                  )}
                                </TableCell>
                              )}

                              <TableCell>
                                <StatusBadge status={customer.status} />
                              </TableCell>

                              <TableCell>
                                {formatDate(customer.createdAt)}
                              </TableCell>

                              <TableCell className="text-right">
                                {customer.status === UserStatus.ACTIVE ? (
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    disabled={activeAction}
                                    onClick={() =>
                                      openStatusDialog(
                                        customer,
                                        UserStatus.SUSPENDED,
                                      )
                                    }
                                  >
                                    Suspend
                                  </Button>
                                ) : customer.status === UserStatus.SUSPENDED ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={activeAction}
                                    onClick={() =>
                                      openStatusDialog(
                                        customer,
                                        UserStatus.ACTIVE,
                                      )
                                    }
                                  >
                                    Activate
                                  </Button>
                                ) : (
                                  <span className="text-xs text-muted-foreground">
                                    Verification required
                                  </span>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                  {!loading && filteredCustomers.length > 0 && (
                    <div className="flex flex-col gap-3 border-t px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-sm text-muted-foreground">
                        Showing {(currentPage - 1) * PAGE_SIZE + 1}–
                        {Math.min(
                          currentPage * PAGE_SIZE,
                          filteredCustomers.length,
                        )}{" "}
                        of {filteredCustomers.length} customers
                      </p>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={currentPage <= 1}
                          onClick={() => setPage((current) => current - 1)}
                        >
                          <ChevronLeft className="mr-1 size-4" />
                          Previous
                        </Button>
                        <span className="min-w-20 text-center text-sm text-muted-foreground">
                          Page {currentPage} of {pageCount}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={currentPage >= pageCount}
                          onClick={() => setPage((current) => current + 1)}
                        >
                          Next
                          <ChevronRight className="ml-1 size-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>
          </main>
        </div>
      </div>

      <AlertDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open && !activeAction) {
            setDialogOpen(false);
            setSelectedCustomer(null);
            setTargetStatus(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {targetStatus === UserStatus.SUSPENDED
                ? "Suspend customer?"
                : "Activate customer?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {targetStatus === UserStatus.SUSPENDED
                ? `${selectedCustomer?.email} will lose access to protected account features. Their active sessions will be invalidated.`
                : `${selectedCustomer?.email} will regain access to protected account features. Previous access tokens will remain invalid.`}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={activeAction}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant={
                targetStatus === UserStatus.SUSPENDED
                  ? "destructive"
                  : "default"
              }
              disabled={activeAction}
              onClick={() => void handleStatusChange()}
            >
              {activeAction
                ? "Processing..."
                : targetStatus === UserStatus.SUSPENDED
                  ? "Suspend customer"
                  : "Activate customer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

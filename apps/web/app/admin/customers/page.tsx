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
  Menu,
  ShieldCheck,
} from "lucide-react";
import { UserRole, UserStatus } from "@packages/shared";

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
import { apiFetch, clearAuthSession } from "../../../lib/api";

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
}: {
  icon: React.ElementType;
  children: React.ReactNode;
  active?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
        active
          ? "bg-[#171717] font-medium text-white"
          : "text-[#71717a] hover:bg-[#f0f0f0] hover:text-[#18181b]"
      }`}
    >
      <Icon className="size-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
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
  const [activeAction, setActiveAction] = useState(false);

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null,
  );
  const [targetStatus, setTargetStatus] = useState<TargetStatus | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    const storage = localStorage.getItem("accessToken")
      ? localStorage
      : sessionStorage.getItem("accessToken")
        ? sessionStorage
        : null;

    if (!storage) {
      clearAuthSession();
      router.replace("/login");
      return;
    }

    try {
      const rawUser = storage.getItem("user");
      if (!rawUser) throw new Error("Missing user session");

      const user = JSON.parse(rawUser) as { role?: string };

      if (user.role !== UserRole.ADMIN) {
        router.replace("/account");
        return;
      }

      setAuthorized(true);
    } catch {
      clearAuthSession();
      router.replace("/login");
    }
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

  const activeCount = customers.filter(
    (customer) => customer.status === UserStatus.ACTIVE,
  ).length;

  const inactiveCount = customers.filter(
    (customer) => customer.status === UserStatus.SUSPENDED,
  ).length;

  const filteredCustomers = useMemo(() => {
    return customers.filter((customer) => {
      const matchesFilter =
        filter === "ALL" ||
        (filter === "ACTIVE" && customer.status === UserStatus.ACTIVE) ||
        (filter === "INACTIVE" && customer.status === UserStatus.SUSPENDED);

      const matchesSearch = customer.email
        .toLowerCase()
        .includes(search.trim().toLowerCase());

      return matchesFilter && matchesSearch;
    });
  }, [customers, filter, search]);

  async function refreshCustomers() {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await loadCustomers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to refresh customers.",
      );
    } finally {
      setLoading(false);
    }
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
                <SidebarLink icon={Package}>Products</SidebarLink>
                <SidebarLink icon={Users} active>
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
                Admin / Commerce / Customers
              </span>
              <span className="text-sm font-medium sm:hidden">Customers</span>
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
                <span className="mx-2">/</span> Customers
              </p>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-3xl font-semibold tracking-tight">
                    Customers
                  </h1>
                  <p className="mt-2 text-sm text-muted-foreground">
                    View and manage your customer base.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <p className="text-sm text-muted-foreground">
                    Total customers
                  </p>
                </CardHeader>
                <CardContent>
                  <CardTitle className="text-2xl">
                    {loading ? "—" : customers.length}
                  </CardTitle>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <p className="text-sm text-muted-foreground">
                    Active customers
                  </p>
                </CardHeader>
                <CardContent>
                  <CardTitle className="text-2xl">
                    {loading ? "—" : activeCount}
                  </CardTitle>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <p className="text-sm text-muted-foreground">
                    Inactive customers
                  </p>
                </CardHeader>
                <CardContent>
                  <CardTitle className="text-2xl">
                    {loading ? "—" : inactiveCount}
                  </CardTitle>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="gap-4">
                <div>
                  <CardTitle>Customers</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Manage customer accounts and account access.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    {(["ALL", "ACTIVE", "INACTIVE"] as const).map((item) => (
                      <Button
                        key={item}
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

                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      aria-label="Search customers"
                      placeholder="Search by email..."
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      className="h-9 w-full rounded-lg border bg-background pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                </div>
              </CardHeader>

              <CardContent>
                {error && (
                  <p role="alert" className="mb-4 text-sm text-destructive">
                    {error}
                  </p>
                )}

                {success && (
                  <p role="status" className="mb-4 text-sm text-green-600">
                    {success}
                  </p>
                )}

                {loading ? (
                  <div className="space-y-3">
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
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Customer</TableHead>
                        <TableHead>Verification</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Joined</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {filteredCustomers.map((customer) => (
                        <TableRow key={customer.id}>
                          <TableCell>
                            <div className="flex min-w-[220px] items-center gap-3">
                              <Avatar size="lg" className="ring-1 ring-border">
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

                          <TableCell>
                            {customer.emailVerifiedAt ? (
                              <Badge className="border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50">
                                Verified
                              </Badge>
                            ) : (
                              <Badge className="border border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                                Verified
                              </Badge>
                            )}
                          </TableCell>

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
                                  openStatusDialog(customer, UserStatus.ACTIVE)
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
                )}
              </CardContent>
            </Card>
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

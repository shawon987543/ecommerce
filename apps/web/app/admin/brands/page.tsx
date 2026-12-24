"use client";

import { AdminProfileMenu } from "@/components/admin/admin-profile-menu";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Bell,
  Plus,
  Pencil,
  Trash2,
  Tag,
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

type Brand = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type BrandForm = {
  name: string;
  slug: string;
  description: string;
  logoUrl: string;
  isActive: boolean;
};

type Filter = "ALL" | "ACTIVE" | "INACTIVE";

const EMPTY_FORM: BrandForm = {
  name: "",
  slug: "",
  description: "",
  logoUrl: "",
  isActive: true,
};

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

export default function AdminBrandsPage() {
  const router = useRouter();

  const [authorized, setAuthorized] = useState(false);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [form, setForm] = useState<BrandForm>(EMPTY_FORM);

  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [activeAction, setActiveAction] = useState(false);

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

  const loadBrands = useCallback(async () => {
    const response = await apiFetch("/brands/admin/all");

    if (response.status === 401) {
      clearAuthSession();
      router.replace("/login");
      return;
    }

    if (!response.ok) {
      throw new Error(
        await getErrorMessage(response, "Unable to load brands."),
      );
    }

    const data: Brand[] = await response.json();
    setBrands(data);
  }, [router]);

  useEffect(() => {
    if (!authorized) return;

    let active = true;

    async function load() {
      try {
        await loadBrands();
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load brands.",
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
  }, [authorized, loadBrands]);

  const activeCount = brands.filter((brand) => brand.isActive).length;
  const inactiveCount = brands.length - activeCount;

  const filteredBrands = useMemo(() => {
    const query = search.trim().toLowerCase();

    return brands.filter((brand) => {
      const matchesFilter =
        filter === "ALL" ||
        (filter === "ACTIVE" && brand.isActive) ||
        (filter === "INACTIVE" && !brand.isActive);

      const matchesSearch =
        !query ||
        brand.name.toLowerCase().includes(query) ||
        brand.slug.toLowerCase().includes(query);

      return matchesFilter && matchesSearch;
    });
  }, [brands, filter, search]);

  function openCreateForm() {
    setEditingBrand(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
    setError("");
    setSuccess("");
  }

  function openEditForm(brand: Brand) {
    setEditingBrand(brand);
    setForm({
      name: brand.name,
      slug: brand.slug,
      description: brand.description ?? "",
      logoUrl: brand.logoUrl ?? "",
      isActive: brand.isActive,
    });
    setFormOpen(true);
    setError("");
    setSuccess("");
  }

  function closeForm() {
    if (saving) return;

    setFormOpen(false);
    setEditingBrand(null);
    setForm(EMPTY_FORM);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    const name = form.name.trim();

    if (!name) {
      setError("Brand name is required.");
      return;
    }

    const payload = {
      name,
      ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
      description: form.description.trim() || null,
      logoUrl: form.logoUrl.trim() || null,
      isActive: form.isActive,
    };

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(
        editingBrand ? `/brands/${editingBrand.id}` : "/brands",
        {
          method: editingBrand ? "PATCH" : "POST",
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
            editingBrand
              ? "Unable to update brand."
              : "Unable to create brand.",
          ),
        );
      }

      const savedBrand: Brand = await response.json();

      setBrands((previous) => {
        if (editingBrand) {
          return previous.map((brand) =>
            brand.id === savedBrand.id ? savedBrand : brand,
          );
        }

        return [...previous, savedBrand].sort((a, b) =>
          a.name.localeCompare(b.name),
        );
      });

      setSuccess(
        editingBrand
          ? `${savedBrand.name} updated successfully.`
          : `${savedBrand.name} created successfully.`,
      );

      setFormOpen(false);
      setEditingBrand(null);
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save brand.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(brand: Brand) {
    if (activeAction) return;

    setActiveAction(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(`/brands/${brand.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !brand.isActive }),
      });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to update brand status."),
        );
      }

      const updatedBrand: Brand = await response.json();

      setBrands((previous) =>
        previous.map((item) =>
          item.id === updatedBrand.id ? updatedBrand : item,
        ),
      );

      setSuccess(
        `${updatedBrand.name} ${
          updatedBrand.isActive ? "activated" : "deactivated"
        } successfully.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update brand status.",
      );
    } finally {
      setActiveAction(false);
    }
  }

  async function handleDelete() {
    if (!selectedBrand || activeAction) return;

    setActiveAction(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(`/brands/${selectedBrand.id}`, {
        method: "DELETE",
      });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to delete brand."),
        );
      }

      setBrands((previous) =>
        previous.filter((brand) => brand.id !== selectedBrand.id),
      );

      setSuccess(`${selectedBrand.name} deleted successfully.`);
      setDeleteOpen(false);
      setSelectedBrand(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete brand.");
    } finally {
      setActiveAction(false);
    }
  }

  async function refreshBrands() {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await loadBrands();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to refresh brands.",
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
              <AdminProfileMenu />
            </div>
          </header>

          <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
            <div>
              <p className="mb-3 text-sm text-muted-foreground">
                Dashboard <span className="mx-2">/</span> Commerce
                <span className="mx-2">/</span> Brands
              </p>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-3xl font-semibold tracking-tight">
                    Brands
                  </h1>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Create and manage the brands available in your store.
                  </p>
                </div>

                <Button onClick={openCreateForm}>
                  <Plus className="mr-2 size-4" />
                  Add brand
                </Button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <p className="text-sm text-muted-foreground">Total brands</p>
                </CardHeader>
                <CardContent>
                  <CardTitle className="text-2xl">
                    {loading ? "—" : brands.length}
                  </CardTitle>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <p className="text-sm text-muted-foreground">Active brands</p>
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
                    Inactive brands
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
                <CardHeader>
                  <CardTitle>
                    {editingBrand ? "Edit brand" : "Create brand"}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {editingBrand
                      ? "Update the brand information below."
                      : "Add a new brand to your store catalog."}
                  </p>
                </CardHeader>

                <CardContent>
                  <form onSubmit={handleSave} className="space-y-5">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <label
                          htmlFor="brand-name"
                          className="text-sm font-medium"
                        >
                          Brand name <span className="text-destructive">*</span>
                        </label>
                        <input
                          id="brand-name"
                          required
                          maxLength={120}
                          value={form.name}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              name: event.target.value,
                            }))
                          }
                          placeholder="e.g. Samsung"
                          className="h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </div>

                      <div className="space-y-2">
                        <label
                          htmlFor="brand-slug"
                          className="text-sm font-medium"
                        >
                          Slug
                        </label>
                        <input
                          id="brand-slug"
                          maxLength={160}
                          value={form.slug}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              slug: event.target.value,
                            }))
                          }
                          placeholder="Auto-generated if empty"
                          className="h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                        <p className="text-xs text-muted-foreground">
                          Use lowercase letters, numbers and hyphens.
                        </p>
                      </div>

                      <div className="space-y-2 md:col-span-2">
                        <label
                          htmlFor="brand-description"
                          className="text-sm font-medium"
                        >
                          Description
                        </label>
                        <textarea
                          id="brand-description"
                          rows={3}
                          value={form.description}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              description: event.target.value,
                            }))
                          }
                          placeholder="Short description about this brand..."
                          className="w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </div>

                      <div className="space-y-2">
                        <label
                          htmlFor="brand-logo"
                          className="text-sm font-medium"
                        >
                          Logo URL
                        </label>
                        <input
                          id="brand-logo"
                          type="url"
                          maxLength={500}
                          value={form.logoUrl}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              logoUrl: event.target.value,
                            }))
                          }
                          placeholder="https://example.com/logo.png"
                          className="h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                        <p className="text-xs text-muted-foreground">
                          HTTPS URL only. Image upload will be added with the
                          media module.
                        </p>
                      </div>

                      <div className="flex items-center gap-3 self-start pt-8">
                        <input
                          id="brand-active"
                          type="checkbox"
                          checked={form.isActive}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              isActive: event.target.checked,
                            }))
                          }
                          className="size-4 accent-primary"
                        />
                        <label
                          htmlFor="brand-active"
                          className="text-sm font-medium"
                        >
                          Active brand
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" disabled={saving}>
                        {saving
                          ? "Saving..."
                          : editingBrand
                            ? "Save changes"
                            : "Create brand"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={saving}
                        onClick={closeForm}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="gap-4">
                <div>
                  <CardTitle>Brand directory</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Search, edit, activate or deactivate your brands.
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

                  <div className="flex w-full gap-2 sm:w-auto">
                    <div className="relative min-w-0 flex-1 sm:w-64">
                      <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        aria-label="Search brands"
                        placeholder="Search by name or slug..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        className="h-9 w-full rounded-lg border bg-background pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </div>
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
                ) : filteredBrands.length === 0 ? (
                  <div className="py-12 text-center">
                    <Tag className="mx-auto mb-3 size-9 text-muted-foreground" />
                    <p className="font-medium">No brands found</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {brands.length === 0
                        ? "Create your first brand to get started."
                        : "Try changing the filter or search term."}
                    </p>
                    {brands.length === 0 && (
                      <Button className="mt-4" onClick={openCreateForm}>
                        <Plus className="mr-2 size-4" />
                        Add brand
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Brand</TableHead>
                          <TableHead>Slug</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Created</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>

                      <TableBody>
                        {filteredBrands.map((brand) => (
                          <TableRow key={brand.id}>
                            <TableCell>
                              <div className="flex min-w-[200px] items-center gap-3">
                                <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
                                  {brand.logoUrl ? (
                                    <img
                                      src={brand.logoUrl}
                                      alt={`${brand.name} logo`}
                                      className="size-full object-contain"
                                    />
                                  ) : (
                                    <Tag className="size-4 text-muted-foreground" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate font-semibold">
                                    {brand.name}
                                  </p>
                                  <p className="mt-1 max-w-[260px] truncate text-xs text-muted-foreground">
                                    {brand.description || "No description"}
                                  </p>
                                </div>
                              </div>
                            </TableCell>

                            <TableCell>
                              <span className="text-sm text-muted-foreground">
                                {brand.slug}
                              </span>
                            </TableCell>

                            <TableCell>
                              {brand.isActive ? (
                                <Badge className="border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50">
                                  Active
                                </Badge>
                              ) : (
                                <Badge className="border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-50">
                                  Inactive
                                </Badge>
                              )}
                            </TableCell>

                            <TableCell>{formatDate(brand.createdAt)}</TableCell>

                            <TableCell>
                              <div className="flex justify-end gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={activeAction}
                                  onClick={() => openEditForm(brand)}
                                >
                                  <Pencil className="mr-1 size-3.5" />
                                  Edit
                                </Button>

                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={activeAction}
                                  onClick={() => void handleStatusChange(brand)}
                                >
                                  {brand.isActive ? "Deactivate" : "Activate"}
                                </Button>

                                <Button
                                  size="icon"
                                  variant="ghost"
                                  aria-label={`Delete ${brand.name}`}
                                  disabled={activeAction}
                                  onClick={() => {
                                    setSelectedBrand(brand);
                                    setDeleteOpen(true);
                                    setError("");
                                    setSuccess("");
                                  }}
                                >
                                  <Trash2 className="size-4 text-destructive" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </main>
        </div>
      </div>

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open && !activeAction) {
            setDeleteOpen(false);
            setSelectedBrand(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this brand?</AlertDialogTitle>
            <AlertDialogDescription>
              {selectedBrand?.name} will be permanently deleted. This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={activeAction}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={activeAction}
              onClick={() => void handleDelete()}
            >
              {activeAction ? "Deleting..." : "Delete brand"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

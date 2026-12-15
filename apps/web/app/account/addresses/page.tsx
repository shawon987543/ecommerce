"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Skeleton } from "@repo/ui/components/skeleton";

import { apiFetch, clearAuthSession } from "../../../lib/api";

type Address = {
  id: string;
  label: "HOME" | "OFFICE" | "OTHER";
  recipientName: string;
  phoneNumber: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  postalCode: string;
  country: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

type AddressForm = {
  label: Address["label"];
  recipientName: string;
  phoneNumber: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
};

const initialForm: AddressForm = {
  label: "HOME",
  recipientName: "",
  phoneNumber: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  postalCode: "",
  country: "Bangladesh",
  isDefault: false,
};

async function getErrorMessage(response: Response, fallback: string) {
  const data = await response.json().catch(() => null);
  const message = data?.message;

  if (Array.isArray(message)) return message.join(", ");

  return typeof message === "string" ? message : fallback;
}

function getAddressForm(address: Address): AddressForm {
  return {
    label: address.label,
    recipientName: address.recipientName,
    phoneNumber: address.phoneNumber,
    addressLine1: address.addressLine1,
    addressLine2: address.addressLine2 ?? "",
    city: address.city,
    state: address.state ?? "",
    postalCode: address.postalCode,
    country: address.country,
    isDefault: address.isDefault,
  };
}

export default function AddressesPage() {
  const router = useRouter();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [form, setForm] = useState<AddressForm>(initialForm);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeAction, setActiveAction] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAddresses = useCallback(async () => {
    const response = await apiFetch("/users/me/addresses");

    if (response.status === 401) {
      clearAuthSession();
      router.replace("/login");
      return;
    }

    if (!response.ok) {
      throw new Error(
        await getErrorMessage(response, "Unable to load your addresses."),
      );
    }

    const data: Address[] = await response.json();
    setAddresses(data);
  }, [router]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        await loadAddresses();
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load your addresses.",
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
  }, [loadAddresses]);

  function updateField<K extends keyof AddressForm>(
    field: K,
    value: AddressForm[K],
  ) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setError("");
    setSuccess("");
  }

  function openCreateForm() {
    setForm({
      ...initialForm,
      isDefault: addresses.length === 0,
    });
    setEditingId(null);
    setFormOpen(true);
    setError("");
    setSuccess("");
  }

  function openEditForm(address: Address) {
    setForm(getAddressForm(address));
    setEditingId(address.id);
    setFormOpen(true);
    setError("");
    setSuccess("");
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm(initialForm);
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setError("");
    setSuccess("");

    const payload = {
      label: form.label,
      recipientName: form.recipientName.trim(),
      phoneNumber: form.phoneNumber.trim(),
      addressLine1: form.addressLine1.trim(),
      addressLine2: form.addressLine2.trim() || null,
      city: form.city.trim(),
      state: form.state.trim() || null,
      postalCode: form.postalCode.trim(),
      country: form.country.trim(),
      ...(!editingId ? { isDefault: form.isDefault } : {}),
    };

    try {
      const response = await apiFetch(
        editingId ? `/users/me/addresses/${editingId}` : "/users/me/addresses",
        {
          method: editingId ? "PATCH" : "POST",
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
          await getErrorMessage(response, "Unable to save this address."),
        );
      }

      await loadAddresses();
      closeForm();
      setSuccess(
        editingId
          ? "Address updated successfully."
          : "Address added successfully.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save this address.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSetDefault(addressId: string) {
    if (activeAction) return;

    setActiveAction(addressId);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(
        `/users/me/addresses/${addressId}/default`,
        { method: "PATCH" },
      );

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to change default address."),
        );
      }

      await loadAddresses();
      setSuccess("Default address updated.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to change default address.",
      );
    } finally {
      setActiveAction(null);
    }
  }

  async function handleDelete(address: Address) {
    if (activeAction) return;

    const confirmed = window.confirm(
      `Delete the address for ${address.recipientName}?`,
    );

    if (!confirmed) return;

    setActiveAction(address.id);
    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(`/users/me/addresses/${address.id}`, {
        method: "DELETE",
      });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to delete this address."),
        );
      }

      await loadAddresses();
      setSuccess("Address deleted successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete this address.",
      );
    } finally {
      setActiveAction(null);
    }
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link href="/" className="text-2xl font-bold tracking-tight">
            voltique<span className="text-muted-foreground">.</span>
          </Link>

          <nav className="flex items-center gap-5 text-sm">
            <Link
              href="/"
              className="text-muted-foreground hover:text-foreground"
            >
              Home
            </Link>
            <Link
              href="/account"
              className="text-muted-foreground hover:text-foreground"
            >
              My Account
            </Link>
            <span className="font-medium">Addresses</span>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-12">
        <Link
          href="/account"
          className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to account
        </Link>

        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-medium uppercase tracking-widest text-muted-foreground">
              Customer account
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">
              Shipping Addresses
            </h1>
            <p className="mt-2 text-muted-foreground">
              Manage your delivery addresses.
            </p>
          </div>

          {!formOpen && (
            <Button onClick={openCreateForm}>
              <Plus className="mr-2 size-4" />
              Add address
            </Button>
          )}
        </div>

        {error && (
          <p role="alert" className="mb-5 text-sm text-destructive">
            {error}
          </p>
        )}

        {success && (
          <p role="status" className="mb-5 text-sm text-green-600">
            {success}
          </p>
        )}

        {formOpen && (
          <Card className="mb-8">
            <CardHeader>
              <CardTitle>
                {editingId ? "Edit address" : "Add a new address"}
              </CardTitle>
              <CardDescription>
                Enter the details for your delivery address.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="label">Address type</Label>
                    <select
                      id="label"
                      value={form.label}
                      onChange={(event) =>
                        updateField(
                          "label",
                          event.target.value as Address["label"],
                        )
                      }
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="HOME">Home</option>
                      <option value="OFFICE">Office</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="recipientName">Recipient name</Label>
                    <Input
                      id="recipientName"
                      value={form.recipientName}
                      onChange={(event) =>
                        updateField("recipientName", event.target.value)
                      }
                      maxLength={150}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phoneNumber">Phone number</Label>
                    <Input
                      id="phoneNumber"
                      type="tel"
                      value={form.phoneNumber}
                      onChange={(event) =>
                        updateField("phoneNumber", event.target.value)
                      }
                      maxLength={20}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="country">Country</Label>
                    <Input
                      id="country"
                      value={form.country}
                      onChange={(event) =>
                        updateField("country", event.target.value)
                      }
                      maxLength={100}
                      required
                    />
                  </div>

                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="addressLine1">Address line 1</Label>
                    <Input
                      id="addressLine1"
                      value={form.addressLine1}
                      onChange={(event) =>
                        updateField("addressLine1", event.target.value)
                      }
                      maxLength={255}
                      required
                    />
                  </div>

                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="addressLine2">
                      Address line 2 (optional)
                    </Label>
                    <Input
                      id="addressLine2"
                      value={form.addressLine2}
                      onChange={(event) =>
                        updateField("addressLine2", event.target.value)
                      }
                      maxLength={255}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="city">City</Label>
                    <Input
                      id="city"
                      value={form.city}
                      onChange={(event) =>
                        updateField("city", event.target.value)
                      }
                      maxLength={100}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="state">State / Division</Label>
                    <Input
                      id="state"
                      value={form.state}
                      onChange={(event) =>
                        updateField("state", event.target.value)
                      }
                      maxLength={100}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="postalCode">Postal code</Label>
                    <Input
                      id="postalCode"
                      value={form.postalCode}
                      onChange={(event) =>
                        updateField("postalCode", event.target.value)
                      }
                      maxLength={20}
                      required
                    />
                  </div>
                </div>

                {!editingId && (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.isDefault}
                      onChange={(event) =>
                        updateField("isDefault", event.target.checked)
                      }
                    />
                    Set as default address
                  </label>
                )}

                <div className="flex flex-wrap justify-end gap-3 border-t pt-5">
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
                      : editingId
                        ? "Save changes"
                        : "Add address"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {loading ? (
          <div className="grid gap-5 md:grid-cols-2">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : addresses.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center py-14 text-center">
              <MapPin className="mb-4 size-10 text-muted-foreground" />
              <h2 className="font-semibold">No shipping addresses yet</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Add an address to make checkout faster.
              </p>
              {!formOpen && (
                <Button className="mt-5" onClick={openCreateForm}>
                  <Plus className="mr-2 size-4" />
                  Add your first address
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {addresses.map((address) => (
              <Card key={address.id} className="h-full">
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="size-5 text-muted-foreground" />
                    <CardTitle className="text-lg">
                      {address.label.charAt(0) +
                        address.label.slice(1).toLowerCase()}
                    </CardTitle>
                  </div>

                  {address.isDefault && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                      <Star className="size-3" />
                      Default
                    </span>
                  )}
                </CardHeader>

                <CardContent>
                  <p className="font-medium">{address.recipientName}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {address.phoneNumber}
                  </p>

                  <address className="mt-4 space-y-1 text-sm not-italic text-muted-foreground">
                    <p>{address.addressLine1}</p>
                    {address.addressLine2 && <p>{address.addressLine2}</p>}
                    <p>
                      {[address.city, address.state, address.postalCode]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    <p>{address.country}</p>
                  </address>

                  <div className="mt-6 flex flex-wrap gap-2 border-t pt-4">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEditForm(address)}
                    >
                      <Pencil className="mr-2 size-3.5" />
                      Edit
                    </Button>

                    {!address.isDefault && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={activeAction !== null}
                        onClick={() => void handleSetDefault(address.id)}
                      >
                        Set as default
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive hover:text-destructive"
                      disabled={activeAction !== null}
                      onClick={() => void handleDelete(address)}
                    >
                      <Trash2 className="mr-2 size-3.5" />
                      Delete
                    </Button>

                    {activeAction === address.id && (
                      <span className="self-center text-xs text-muted-foreground">
                        Processing...
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

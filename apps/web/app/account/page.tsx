"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Pencil, X } from "lucide-react";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/ui/components/avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";

import { apiFetch, clearAuthSession } from "../../lib/api";

type CustomerProfile = {
  id: string;
  email: string;
  role: string;
  status: string;
  emailVerifiedAt: string | null;
  createdAt: string;
  profile: {
    firstName: string | null;
    lastName: string | null;
    phoneNumber: string | null;
    profileImageUrl: string | null;
    createdAt: string;
    updatedAt: string;
  };
};

type ProfileFormData = {
  firstName: string;
  lastName: string;
  phoneNumber: string;
};

const initialFormData: ProfileFormData = {
  firstName: "",
  lastName: "",
  phoneNumber: "",
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function getProfileForm(profile: CustomerProfile): ProfileFormData {
  return {
    firstName: profile.profile.firstName ?? "",
    lastName: profile.profile.lastName ?? "",
    phoneNumber: profile.profile.phoneNumber ?? "",
  };
}

async function getErrorMessage(response: Response, fallback: string) {
  const data = await response.json().catch(() => null);
  const message = data?.message;

  if (Array.isArray(message)) {
    return message.join(", ");
  }

  return typeof message === "string" ? message : fallback;
}

export default function AccountPage() {
  const router = useRouter();

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [form, setForm] = useState<ProfileFormData>(initialFormData);

  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const response = await apiFetch("/users/me/profile");

        if (response.status === 401) {
          clearAuthSession();
          router.replace("/login");
          return;
        }

        if (!response.ok) {
          throw new Error(
            await getErrorMessage(
              response,
              "Unable to load your account information.",
            ),
          );
        }

        const data: CustomerProfile = await response.json();

        if (active) {
          setProfile(data);
          setForm(getProfileForm(data));
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong. Please try again.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!previewUrl) return;

    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const fullName = [form.firstName.trim(), form.lastName.trim()]
    .filter(Boolean)
    .join(" ");

  const initials = fullName
    ? fullName
        .split(" ")
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "V";

  const displayedImage =
    previewUrl ?? profile?.profile.profileImageUrl ?? undefined;

  function handleInputChange(field: keyof ProfileFormData, value: string) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setError("");
    setSuccess("");
  }

  function handleEdit() {
    if (!profile) return;

    setForm(getProfileForm(profile));
    setSelectedFile(null);
    setPreviewUrl(null);
    setEditing(true);
    setError("");
    setSuccess("");
  }

  function handleCancel() {
    if (profile) {
      setForm(getProfileForm(profile));
    }

    setSelectedFile(null);
    setPreviewUrl(null);
    setEditing(false);
    setError("");
    setSuccess("");
  }

  function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) return;

    event.target.value = "";

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError("Only JPEG, PNG, and WebP images are allowed.");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setError("Image size must not exceed 5 MB.");
      return;
    }

    const newPreviewUrl = URL.createObjectURL(file);

    setPreviewUrl(newPreviewUrl);
    setSelectedFile(file);
    setError("");
    setSuccess("");
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!profile || saving) return;

    setSaving(true);
    setError("");
    setSuccess("");

    let uploadedProfile: CustomerProfile | null = null;

    try {
      if (selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);

        const uploadResponse = await apiFetch("/users/me/profile/image", {
          method: "POST",
          body: formData,
        });

        if (uploadResponse.status === 401) {
          clearAuthSession();
          router.replace("/login");
          return;
        }

        if (!uploadResponse.ok) {
          throw new Error(
            await getErrorMessage(
              uploadResponse,
              "Unable to upload your profile picture.",
            ),
          );
        }

        uploadedProfile = await uploadResponse.json();

        setProfile(uploadedProfile);
        setSelectedFile(null);
        setPreviewUrl(null);
      }

      const response = await apiFetch("/users/me/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          firstName: form.firstName.trim() || null,
          lastName: form.lastName.trim() || null,
          phoneNumber: form.phoneNumber.trim() || null,
        }),
      });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to update your profile."),
        );
      }

      const updatedProfile: CustomerProfile = await response.json();

      setProfile(updatedProfile);
      setForm(getProfileForm(updatedProfile));
      setSelectedFile(null);
      setPreviewUrl(null);
      setEditing(false);
      setSuccess("Your profile has been updated successfully.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.";

      if (uploadedProfile) {
        setProfile(uploadedProfile);
        setError(
          `Your profile picture was updated, but your personal information could not be saved. ${message}`,
        );
      } else {
        setError(message);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await apiFetch(
        "/auth/logout",
        { method: "POST" },
        { auth: false, retry: false },
      );
    } catch {
      // Clear the local session even if the API is unavailable.
    } finally {
      clearAuthSession();
      router.replace("/login");
    }
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link href="/" className="text-2xl font-bold tracking-tight">
            voltique<span className="text-muted-foreground">.</span>
          </Link>

          <nav className="flex items-center gap-6 text-sm">
            <Link
              href="/"
              className="text-muted-foreground hover:text-foreground"
            >
              Home
            </Link>

            <Link href="/account" className="font-medium hover:text-foreground">
              My Account
            </Link>

            <Link
              href="/account/orders"
              className="text-muted-foreground hover:text-foreground"
            >
              My Orders
            </Link>

            <Link
              href="/account/addresses"
              className="text-muted-foreground hover:text-foreground"
            >
              Addresses
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              {loggingOut ? "Signing out..." : "Sign out"}
            </button>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-12">
        <div className="mb-8">
          <p className="mb-2 text-sm font-medium uppercase tracking-widest text-muted-foreground">
            Customer account
          </p>

          <h1 className="text-3xl font-semibold tracking-tight">My Account</h1>

          <p className="mt-2 text-muted-foreground">
            Manage your personal information and account details.
          </p>
        </div>

        {loading ? (
          <Card className="max-w-3xl">
            <CardHeader>
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-64" />
            </CardHeader>

            <CardContent className="space-y-5">
              <Skeleton className="h-16 w-16 rounded-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        ) : error && !profile ? (
          <Card className="max-w-3xl">
            <CardContent className="py-8">
              <p className="font-medium text-destructive">{error}</p>

              <Button
                variant="outline"
                className="mt-4"
                onClick={() => window.location.reload()}
              >
                Try again
              </Button>
            </CardContent>
          </Card>
        ) : profile ? (
          <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
            <Card className="h-fit">
              <CardContent className="flex flex-col items-center py-8 text-center">
                {editing ? (
                  <label
                    htmlFor="profileImage"
                    className="group mb-4 flex cursor-pointer flex-col items-center"
                  >
                    <span className="relative mb-2 block size-24 overflow-hidden rounded-full">
                      <Avatar className="size-24">
                        <AvatarImage
                          src={displayedImage}
                          alt={fullName || "Customer"}
                        />
                        <AvatarFallback className="text-xl">
                          {initials}
                        </AvatarFallback>
                      </Avatar>

                      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100">
                        <Camera className="size-6" />
                      </span>
                    </span>

                    <input
                      id="profileImage"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={handleImageChange}
                      disabled={saving}
                    />

                    <span className="text-xs text-muted-foreground">
                      Change profile picture
                    </span>
                  </label>
                ) : (
                  <Avatar className="mb-4 size-24">
                    <AvatarImage
                      src={profile.profile.profileImageUrl ?? undefined}
                      alt={fullName || "Customer"}
                    />
                    <AvatarFallback className="text-xl">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                )}

                <h2 className="font-semibold">{fullName || "Your profile"}</h2>

                <p className="mt-1 break-all text-sm text-muted-foreground">
                  {profile.email}
                </p>

                <div className="mt-6 w-full border-t pt-5 text-left">
                  <p className="text-sm font-medium">Account status</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {profile.status.replaceAll("_", " ")}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle>Personal information</CardTitle>
                  <CardDescription className="mt-2">
                    {editing
                      ? "Update your personal information below."
                      : "Your personal account information."}{" "}
                    Your email address cannot be changed here.
                  </CardDescription>
                </div>

                {!editing && (
                  <Button type="button" variant="outline" onClick={handleEdit}>
                    <Pencil className="mr-2 size-4" />
                    Edit profile
                  </Button>
                )}
              </CardHeader>

              <CardContent>
                <form onSubmit={handleSave} className="space-y-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="firstName">First name</Label>

                      {editing ? (
                        <Input
                          id="firstName"
                          name="firstName"
                          value={form.firstName}
                          onChange={(event) =>
                            handleInputChange("firstName", event.target.value)
                          }
                          maxLength={100}
                          placeholder="Enter your first name"
                        />
                      ) : (
                        <p className="min-h-10 rounded-md border bg-muted/30 px-3 py-2 text-sm">
                          {profile.profile.firstName || "Not provided"}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="lastName">Last name</Label>

                      {editing ? (
                        <Input
                          id="lastName"
                          name="lastName"
                          value={form.lastName}
                          onChange={(event) =>
                            handleInputChange("lastName", event.target.value)
                          }
                          maxLength={100}
                          placeholder="Enter your last name"
                        />
                      ) : (
                        <p className="min-h-10 rounded-md border bg-muted/30 px-3 py-2 text-sm">
                          {profile.profile.lastName || "Not provided"}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email address</Label>

                    <p className="min-h-10 rounded-md border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
                      {profile.email}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      Email address is read-only.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phoneNumber">Phone number</Label>

                    {editing ? (
                      <Input
                        id="phoneNumber"
                        name="phoneNumber"
                        type="tel"
                        value={form.phoneNumber}
                        onChange={(event) =>
                          handleInputChange("phoneNumber", event.target.value)
                        }
                        maxLength={20}
                        placeholder="Enter your phone number"
                      />
                    ) : (
                      <p className="min-h-10 rounded-md border bg-muted/30 px-3 py-2 text-sm">
                        {profile.profile.phoneNumber || "Not provided"}
                      </p>
                    )}
                  </div>

                  {error && (
                    <p role="alert" className="text-sm text-destructive">
                      {error}
                    </p>
                  )}

                  {success && (
                    <p role="status" className="text-sm text-green-600">
                      {success}
                    </p>
                  )}

                  {editing && (
                    <div className="flex flex-wrap justify-end gap-3 border-t pt-5">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleCancel}
                        disabled={saving}
                      >
                        <X className="mr-2 size-4" />
                        Cancel
                      </Button>

                      <Button type="submit" disabled={saving}>
                        {saving ? "Saving changes..." : "Save changes"}
                      </Button>
                    </div>
                  )}
                </form>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </section>
    </main>
  );
}

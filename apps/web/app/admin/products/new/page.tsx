"use client";

import { AdminProfileMenu } from "@/components/admin/admin-profile-menu";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";

import { UserRole } from "@packages/shared";
import { Button } from "@repo/ui/components/button";
import { SelectField } from "@repo/ui/components/select";
import {
  apiFetch,
  clearAuthSession,
  getAuthSessionUser,
} from "../../../../lib/api";

type ProductStatus = "DRAFT" | "PUBLISHED";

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

type OptionDraft = {
  id: string;
  name: string;
  valuesText: string;
};

type SpecificationDraft = {
  id: string;
  name: string;
  value: string;
};

type VariantDraft = {
  id: string;
  name: string;
  sku: string;
  regularPrice: string;
  discountPrice: string;
  isActive: boolean;
  stockQuantity: string;
  lowStockThreshold: string;
  selections: Record<string, string>;
};

type CreateProductPayload = {
  sku: string;
  name: string;
  slug?: string;
  description?: string;
  categoryId: string;
  brandId?: string;
  status: ProductStatus;
  isFeatured: boolean;
  options: {
    name: string;
    slug: string;
    values: string[];
  }[];
  specifications: {
    name: string;
    value: string;
  }[];
  variants: {
    name: string;
    sku: string;
    regularPrice: string;
    discountPrice?: string;
    isDefault: boolean;
    isActive: boolean;
    stockQuantity: number;
    lowStockThreshold: number;
    optionSelections: {
      optionSlug: string;
      value: string;
    }[];
  }[];
};

function createId() {
  return crypto.randomUUID();
}

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function getErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  const data = await response.json().catch(() => null);
  const message = data?.message;

  if (Array.isArray(message)) return message.join(", ");

  return typeof message === "string" ? message : fallback;
}

const inputClass =
  "mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

const textareaClass =
  "mt-1 min-h-24 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

const labelClass = "text-sm font-medium";

const initialVariant = (): VariantDraft => ({
  id: createId(),
  name: "",
  sku: "",
  regularPrice: "",
  discountPrice: "",
  isActive: true,
  stockQuantity: "0",
  lowStockThreshold: "5",
  selections: {},
});

export default function CreateProductPage() {
  const router = useRouter();

  const [authorized, setAuthorized] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [pendingImages, setPendingImages] = useState<File[]>([]);
  const [createdProductId, setCreatedProductId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);

  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [status, setStatus] = useState<ProductStatus>("DRAFT");
  const [isFeatured, setIsFeatured] = useState(false);

  const [options, setOptions] = useState<OptionDraft[]>([]);
  const [specifications, setSpecifications] = useState<SpecificationDraft[]>(
    [],
  );
  const [variants, setVariants] = useState<VariantDraft[]>([initialVariant()]);
  const [defaultVariantId, setDefaultVariantId] = useState(
    () => variants[0]?.id ?? "",
  );

  const normalizedOptions = useMemo(() => {
    return options.map((option) => ({
      ...option,
      slug: slugify(option.name),
      values: option.valuesText
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
    }));
  }, [options]);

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
    if (!authorized) return;

    const controller = new AbortController();

    async function loadFilters() {
      setLoadingOptions(true);
      setError("");

      try {
        const [categoryResponse, brandResponse] = await Promise.all([
          apiFetch("/categories/admin/all", {
            signal: controller.signal,
          }),
          apiFetch("/brands/admin/all", {
            signal: controller.signal,
          }),
        ]);

        if (categoryResponse.status === 401 || brandResponse.status === 401) {
          clearAuthSession();
          router.replace("/login");
          return;
        }

        if (!categoryResponse.ok || !brandResponse.ok) {
          throw new Error("Unable to load categories and brands.");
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
            : "Unable to load product form data.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingOptions(false);
        }
      }
    }

    void loadFilters();

    return () => controller.abort();
  }, [authorized, router]);

  function addOption() {
    setOptions((current) => [
      ...current,
      {
        id: createId(),
        name: "",
        valuesText: "",
      },
    ]);
  }

  function updateOption(
    id: string,
    field: "name" | "valuesText",
    value: string,
  ) {
    setOptions((current) =>
      current.map((option) =>
        option.id === id ? { ...option, [field]: value } : option,
      ),
    );
  }

  function removeOption(id: string) {
    setOptions((current) => current.filter((option) => option.id !== id));
  }

  function addSpecification() {
    setSpecifications((current) => [
      ...current,
      { id: createId(), name: "", value: "" },
    ]);
  }

  function updateSpecification(
    id: string,
    field: "name" | "value",
    value: string,
  ) {
    setSpecifications((current) =>
      current.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
  }

  function addVariant() {
    const variant = initialVariant();

    setVariants((current) => [...current, variant]);
  }

  function updateVariant(
    id: string,
    field:
      | "name"
      | "sku"
      | "regularPrice"
      | "discountPrice"
      | "stockQuantity"
      | "lowStockThreshold",
    value: string,
  ) {
    setVariants((current) =>
      current.map((variant) =>
        variant.id === id ? { ...variant, [field]: value } : variant,
      ),
    );
  }

  function updateVariantSelection(
    variantId: string,
    optionSlug: string,
    value: string,
  ) {
    setVariants((current) =>
      current.map((variant) =>
        variant.id === variantId
          ? {
              ...variant,
              selections: {
                ...variant.selections,
                [optionSlug]: value,
              },
            }
          : variant,
      ),
    );
  }

  function removeVariant(id: string) {
    setVariants((current) => {
      const next = current.filter((variant) => variant.id !== id);

      const nextDefaultVariant = next[0];

      if (defaultVariantId === id && nextDefaultVariant) {
        setDefaultVariantId(nextDefaultVariant.id);
      }

      return next;
    });
  }

  function validateForm(): string | null {
    if (!sku.trim()) return "Product SKU is required.";
    if (!/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(sku.trim())) {
      return "Product SKU must contain only letters, numbers and hyphens.";
    }

    if (!name.trim()) return "Product name is required.";
    if (!categoryId) return "Please select a category.";

    if (variants.length === 0) {
      return "At least one variant is required.";
    }

    if (!variants.some((variant) => variant.id === defaultVariantId)) {
      return "Please select a default variant.";
    }

    const optionSlugs = normalizedOptions.map((option) => option.slug);

    if (optionSlugs.some((slug) => !slug)) {
      return "Every option needs a valid name.";
    }

    if (new Set(optionSlugs).size !== optionSlugs.length) {
      return "Option names must be unique.";
    }

    for (const option of normalizedOptions) {
      if (option.values.length === 0) {
        return `Add at least one value for "${option.name}".`;
      }

      const normalizedValues = option.values.map((value) =>
        value.toLowerCase(),
      );

      if (new Set(normalizedValues).size !== normalizedValues.length) {
        return `Option "${option.name}" contains duplicate values.`;
      }
    }

    for (const variant of variants) {
      if (!variant.name.trim()) {
        return "Every variant needs a name.";
      }

      if (!variant.sku.trim()) {
        return "Every variant needs a SKU.";
      }

      if (!/^\d{1,10}(\.\d{1,2})?$/.test(variant.regularPrice)) {
        return `Enter a valid regular price for "${variant.name}".`;
      }

      if (Number(variant.regularPrice) <= 0) {
        return "Regular price must be greater than zero.";
      }

      if (variant.discountPrice) {
        if (!/^\d{1,10}(\.\d{1,2})?$/.test(variant.discountPrice)) {
          return `Enter a valid discount price for "${variant.name}".`;
        }

        if (
          Number(variant.discountPrice) <= 0 ||
          Number(variant.discountPrice) >= Number(variant.regularPrice)
        ) {
          return `Discount price must be less than regular price for "${variant.name}".`;
        }
      }

      if (!/^\d+$/.test(variant.stockQuantity)) {
        return `Enter a valid stock quantity for "${variant.name}".`;
      }

      if (!/^\d+$/.test(variant.lowStockThreshold)) {
        return `Enter a valid low stock threshold for "${variant.name}".`;
      }

      for (const option of normalizedOptions) {
        const selectedValue = variant.selections[option.slug];

        if (!selectedValue) {
          return `Select ${option.name} for variant "${variant.name}".`;
        }

        if (!option.values.includes(selectedValue)) {
          return `Invalid ${option.name} selection for "${variant.name}".`;
        }
      }
    }

    const variantSkus = variants.map((variant) =>
      variant.sku.trim().toUpperCase(),
    );

    if (new Set(variantSkus).size !== variantSkus.length) {
      return "Variant SKUs must be unique.";
    }

    const specificationNames = specifications
      .map((item) => item.name.trim().toLowerCase())
      .filter(Boolean);

    if (new Set(specificationNames).size !== specificationNames.length) {
      return "Specification names must be unique.";
    }

    return null;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      let productId = createdProductId;

      if (!productId) {
        const validationError = validateForm();

        if (validationError) {
          setError(validationError);
          return;
        }

        const payload: CreateProductPayload = {
          sku: sku.trim(),
          name: name.trim(),
          categoryId,
          status,
          isFeatured,
          options: normalizedOptions.map((option) => ({
            name: option.name.trim(),
            slug: option.slug,
            values: option.values,
          })),
          specifications: specifications
            .filter((item) => item.name.trim() && item.value.trim())
            .map((item) => ({
              name: item.name.trim(),
              value: item.value.trim(),
            })),
          variants: variants.map((variant) => ({
            name: variant.name.trim(),
            sku: variant.sku.trim(),
            regularPrice: variant.regularPrice,
            ...(variant.discountPrice
              ? { discountPrice: variant.discountPrice }
              : {}),
            isDefault: variant.id === defaultVariantId,
            isActive: variant.isActive,
            stockQuantity: Number(variant.stockQuantity),
            lowStockThreshold: Number(variant.lowStockThreshold),
            optionSelections: normalizedOptions.map((option) => {
              const value = variant.selections[option.slug];

              if (!value || !option.values.includes(value)) {
                throw new Error(
                  `Invalid ${option.name} selection for "${variant.name}".`,
                );
              }

              return {
                optionSlug: option.slug,
                value,
              };
            }),
          })),
        };

        if (slug.trim()) {
          payload.slug = slug.trim();
        }

        if (description.trim()) {
          payload.description = description.trim();
        }

        if (brandId) {
          payload.brandId = brandId;
        }

        const response = await apiFetch("/products", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });

        if (response.status === 401) {
          clearAuthSession();
          router.replace("/login");
          return;
        }

        if (!response.ok) {
          throw new Error(
            await getErrorMessage(response, "Unable to create product."),
          );
        }

        const createdProduct: { id: string } = await response.json();

        if (!createdProduct?.id) {
          throw new Error(
            "Product was created, but the API did not return its ID. Check the product list before retrying.",
          );
        }

        productId = createdProduct.id;
        setCreatedProductId(productId);
      }

      if (pendingImages.length === 0) {
        router.push("/admin/products");
        router.refresh();
        return;
      }

      const formData = new FormData();

      pendingImages.forEach((file) => {
        formData.append("images", file);
      });

      const imageResponse = await apiFetch(`/products/${productId}/images`, {
        method: "POST",
        body: formData,
      });

      if (imageResponse.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!imageResponse.ok) {
        throw new Error(
          await getErrorMessage(
            imageResponse,
            "Product created, but image upload failed. Submit again to retry image upload.",
          ),
        );
      }

      setPendingImages([]);
      router.push("/admin/products");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create product.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!authorized) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-muted-foreground">
          Checking administrator access...
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-muted/30 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-4 flex justify-end"><AdminProfileMenu /></div>
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <Link
            href="/admin/products"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Back to products
          </Link>

          <h1 className="mt-4 text-3xl font-semibold tracking-tight">
            Create product
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Add product information, options, specifications and variants.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        {loadingOptions ? (
          <div className="rounded-xl border bg-background p-8 text-sm text-muted-foreground">
            Loading categories and brands...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <section className="space-y-4 rounded-xl border bg-background p-5 sm:p-6">
              <div>
                <h2 className="text-lg font-semibold">Basic information</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Product identity and catalog information.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Product name *
                  <input
                    className={inputClass}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={180}
                    required
                  />
                </label>

                <label className={labelClass}>
                  Product SKU *
                  <input
                    className={inputClass}
                    value={sku}
                    onChange={(event) => setSku(event.target.value)}
                    maxLength={100}
                    placeholder="SAM-S24"
                    required
                  />
                </label>

                <label className={labelClass}>
                  URL slug
                  <input
                    className={inputClass}
                    value={slug}
                    onChange={(event) => setSlug(event.target.value)}
                    maxLength={200}
                    placeholder="Leave empty to generate automatically"
                  />
                </label>

                <label className={labelClass}>
                  Category *
                  <SelectField
                    aria-label="Category"
                    value={categoryId}
                    onValueChange={setCategoryId}
                    required
                    triggerClassName="h-10"
                    items={[
                      { value: null, label: "Select category" },
                      ...categories
                        .filter((category) => category.isActive)
                        .map((category) => ({
                          value: category.id,
                          label: category.name,
                        })),
                    ]}
                  />
                </label>

                <label className={labelClass}>
                  Brand
                  <SelectField
                    aria-label="Brand"
                    value={brandId}
                    onValueChange={setBrandId}
                    triggerClassName="h-10"
                    placeholder="No brand"
                    items={[
                      { value: null, label: "No brand" },
                      ...brands
                        .filter((brand) => brand.isActive)
                        .map((brand) => ({
                          value: brand.id,
                          label: brand.name,
                        })),
                    ]}
                  />
                </label>

                <label className={labelClass}>
                  Status
                  <SelectField
                    aria-label="Product status"
                    value={status}
                    onValueChange={(value) => setStatus(value as ProductStatus)}
                    triggerClassName="h-10"
                    items={[
                      { value: "DRAFT", label: "Draft" },
                      { value: "PUBLISHED", label: "Published" },
                    ]}
                  />
                </label>
              </div>

              <label className={labelClass}>
                Description
                <textarea
                  className={textareaClass}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={4}
                />
              </label>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(event) => setIsFeatured(event.target.checked)}
                  className="size-4"
                />
                Mark as featured product
              </label>
            </section>

            <section className="space-y-4 rounded-xl border bg-background p-5 sm:p-6">
              <div>
                <h2 className="text-lg font-semibold">Product images</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Select up to 10 JPG, PNG or WebP images. Maximum 5 MB per
                  image. Images will upload after the product is created.
                </p>
              </div>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={createdProductId !== null || submitting}
                onChange={(event) => {
                  const selected = Array.from(event.target.files ?? []);
                  event.target.value = "";

                  if (pendingImages.length + selected.length > 10) {
                    setError("A product can have a maximum of 10 images.");
                    return;
                  }

                  const allowedTypes = [
                    "image/jpeg",
                    "image/png",
                    "image/webp",
                  ];

                  for (const file of selected) {
                    if (!allowedTypes.includes(file.type)) {
                      setError(
                        `${file.name}: only JPG, PNG and WebP are allowed.`,
                      );
                      return;
                    }

                    if (file.size > 5 * 1024 * 1024) {
                      setError(`${file.name}: image size cannot exceed 5 MB.`);
                      return;
                    }
                  }

                  setError("");
                  setPendingImages((current) => [...current, ...selected]);
                }}
                className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:bg-background file:px-3 file:py-2"
              />

              {pendingImages.length > 0 && (
                <div className="space-y-2">
                  {pendingImages.map((file, index) => (
                    <div
                      key={`${file.name}-${file.lastModified}-${index}`}
                      className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                    >
                      <span className="truncate">{file.name}</span>

                      <button
                        type="button"
                        disabled={submitting || createdProductId !== null}
                        onClick={() =>
                          setPendingImages((current) =>
                            current.filter(
                              (_, itemIndex) => itemIndex !== index,
                            ),
                          )
                        }
                        className="shrink-0 text-destructive hover:underline disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                {pendingImages.length} of 10 images selected.
              </p>

              {createdProductId && (
                <p className="text-sm text-amber-700">
                  Product created. Complete the image upload using the button
                  below.
                </p>
              )}
            </section>

            <section className="space-y-4 rounded-xl border bg-background p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">Product options</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Example: Storage = 128GB, 256GB.
                  </p>
                </div>

                <Button type="button" variant="outline" onClick={addOption}>
                  <Plus className="mr-2 size-4" />
                  Add option
                </Button>
              </div>

              {options.length === 0 ? (
                <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
                  No options added. You can create simple variants without
                  options.
                </p>
              ) : (
                <div className="space-y-3">
                  {options.map((option) => (
                    <div
                      key={option.id}
                      className="grid gap-3 rounded-lg border p-4 sm:grid-cols-[1fr_1.5fr_auto]"
                    >
                      <label className={labelClass}>
                        Option name
                        <input
                          className={inputClass}
                          value={option.name}
                          onChange={(event) =>
                            updateOption(option.id, "name", event.target.value)
                          }
                          placeholder="Storage"
                        />
                        <span className="mt-1 block text-xs font-normal text-muted-foreground">
                          Slug: {slugify(option.name) || "generated-from-name"}
                        </span>
                      </label>

                      <label className={labelClass}>
                        Values (comma separated)
                        <input
                          className={inputClass}
                          value={option.valuesText}
                          onChange={(event) =>
                            updateOption(
                              option.id,
                              "valuesText",
                              event.target.value,
                            )
                          }
                          placeholder="128GB, 256GB"
                        />
                      </label>

                      <div className="flex items-center justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Remove option"
                          onClick={() => removeOption(option.id)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-4 rounded-xl border bg-background p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">Product variants</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Add at least one variant and select exactly one default.
                  </p>
                </div>

                <Button type="button" variant="outline" onClick={addVariant}>
                  <Plus className="mr-2 size-4" />
                  Add variant
                </Button>
              </div>

              <div className="space-y-4">
                {variants.map((variant, index) => (
                  <div
                    key={variant.id}
                    className="space-y-4 rounded-lg border p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <h3 className="font-semibold">Variant {index + 1}</h3>

                        <label className="flex items-center gap-2 text-xs">
                          <input
                            type="radio"
                            name="defaultVariant"
                            checked={defaultVariantId === variant.id}
                            onChange={() => setDefaultVariantId(variant.id)}
                          />
                          Default variant
                        </label>
                      </div>

                      {variants.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Remove variant"
                          onClick={() => removeVariant(variant.id)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      )}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className={labelClass}>
                        Variant name *
                        <input
                          className={inputClass}
                          value={variant.name}
                          onChange={(event) =>
                            updateVariant(
                              variant.id,
                              "name",
                              event.target.value,
                            )
                          }
                          placeholder="128GB Black"
                          required
                        />
                      </label>

                      <label className={labelClass}>
                        Variant SKU *
                        <input
                          className={inputClass}
                          value={variant.sku}
                          onChange={(event) =>
                            updateVariant(variant.id, "sku", event.target.value)
                          }
                          placeholder="SAM-S24-128-BLK"
                          required
                        />
                      </label>

                      <label className={labelClass}>
                        Regular price (BDT) *
                        <input
                          className={inputClass}
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={variant.regularPrice}
                          onChange={(event) =>
                            updateVariant(
                              variant.id,
                              "regularPrice",
                              event.target.value,
                            )
                          }
                          required
                        />
                      </label>

                      <label className={labelClass}>
                        Discount price (BDT)
                        <input
                          className={inputClass}
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={variant.discountPrice}
                          onChange={(event) =>
                            updateVariant(
                              variant.id,
                              "discountPrice",
                              event.target.value,
                            )
                          }
                        />
                      </label>

                      <label className={labelClass}>
                        Stock quantity *
                        <input
                          className={inputClass}
                          type="number"
                          min="0"
                          step="1"
                          value={variant.stockQuantity}
                          onChange={(event) =>
                            updateVariant(
                              variant.id,
                              "stockQuantity",
                              event.target.value,
                            )
                          }
                          required
                        />
                      </label>

                      <label className={labelClass}>
                        Low stock threshold *
                        <input
                          className={inputClass}
                          type="number"
                          min="0"
                          step="1"
                          value={variant.lowStockThreshold}
                          onChange={(event) =>
                            updateVariant(
                              variant.id,
                              "lowStockThreshold",
                              event.target.value,
                            )
                          }
                          required
                        />
                      </label>
                    </div>

                    {normalizedOptions.length > 0 && (
                      <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
                        {normalizedOptions.map((option) => (
                          <label key={option.id} className={labelClass}>
                            {option.name} *
                            <SelectField
                              aria-label={`${option.name} value`}
                              value={variant.selections[option.slug] ?? ""}
                              onValueChange={(value) =>
                                updateVariantSelection(
                                  variant.id,
                                  option.slug,
                                  value,
                                )
                              }
                              required
                              triggerClassName="h-10"
                              placeholder={`Select ${option.name}`}
                              items={[
                                { value: null, label: `Select ${option.name}` },
                                ...option.values.map((value) => ({
                                  value,
                                  label: value,
                                })),
                              ]}
                            />
                          </label>
                        ))}
                      </div>
                    )}

                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={variant.isActive}
                        onChange={(event) =>
                          setVariants((current) =>
                            current.map((item) =>
                              item.id === variant.id
                                ? {
                                    ...item,
                                    isActive: event.target.checked,
                                  }
                                : item,
                            ),
                          )
                        }
                        className="size-4"
                      />
                      Variant is active
                    </label>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-4 rounded-xl border bg-background p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">
                    Product specifications
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Example: Display = 6.2 inch AMOLED.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={addSpecification}
                >
                  <Plus className="mr-2 size-4" />
                  Add specification
                </Button>
              </div>

              {specifications.map((item) => (
                <div
                  key={item.id}
                  className="grid gap-3 sm:grid-cols-[1fr_1.5fr_auto]"
                >
                  <input
                    className={inputClass}
                    value={item.name}
                    onChange={(event) =>
                      updateSpecification(item.id, "name", event.target.value)
                    }
                    placeholder="Display"
                    aria-label="Specification name"
                  />

                  <input
                    className={inputClass}
                    value={item.value}
                    onChange={(event) =>
                      updateSpecification(item.id, "value", event.target.value)
                    }
                    placeholder="6.2 inch AMOLED"
                    aria-label="Specification value"
                  />

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remove specification"
                    onClick={() =>
                      setSpecifications((current) =>
                        current.filter((spec) => spec.id !== item.id),
                      )
                    }
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </section>

            <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => router.push("/admin/products")}
              >
                Cancel
              </Button>

              <Button type="submit" disabled={submitting}>
                {submitting
                  ? createdProductId
                    ? "Uploading images..."
                    : "Creating product..."
                  : createdProductId
                    ? "Retry image upload"
                    : "Create product"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

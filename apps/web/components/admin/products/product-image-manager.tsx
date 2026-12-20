"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, clearAuthSession } from "../../../lib/api";

type ProductImage = {
  id: string;
  productId: string;
  secureUrl: string;
  publicId: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
};

async function getErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  const data = await response.json().catch(() => null);
  const message = data?.message;

  if (Array.isArray(message)) return message.join(", ");

  return typeof message === "string" ? message : fallback;
}

type Props = {
  productId: string;
};

export function ProductImageManager({ productId }: Props) {
  const router = useRouter();

  const [images, setImages] = useState<ProductImage[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyImageId, setBusyImageId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadImages = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await apiFetch(`/products/${productId}/images`);

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to load product images."),
        );
      }

      const data: ProductImage[] = await response.json();
      setImages(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load product images.",
      );
    } finally {
      setLoading(false);
    }
  }, [productId, router]);

  useEffect(() => {
    void loadImages();
  }, [loadImages]);

  function handleFileSelection(event: React.ChangeEvent<HTMLInputElement>) {
    setError("");
    setMessage("");

    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (images.length + files.length + selected.length > 10) {
      setError("A product can have a maximum of 10 images.");
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    for (const file of selected) {
      if (!allowedTypes.includes(file.type)) {
        setError(`${file.name}: only JPG, PNG and WebP are allowed.`);
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        setError(`${file.name}: image size cannot exceed 5 MB.`);
        return;
      }
    }

    setFiles((current) => [...current, ...selected]);
  }

  async function uploadImages() {
    if (!files.length) return;

    setUploading(true);
    setError("");
    setMessage("");

    try {
      const formData = new FormData();

      files.forEach((file) => {
        formData.append("images", file);
      });

      const response = await apiFetch(`/products/${productId}/images`, {
        method: "POST",
        body: formData,
      });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to upload images."),
        );
      }

      const uploaded: ProductImage[] = await response.json();

      setImages((current) => {
        const merged = [...current, ...uploaded];
        return merged.sort((a, b) => a.sortOrder - b.sortOrder);
      });

      setFiles([]);
      setMessage("Images uploaded successfully.");
      await loadImages();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload images.");
    } finally {
      setUploading(false);
    }
  }

  async function setPrimary(imageId: string) {
    setBusyImageId(imageId);
    setError("");
    setMessage("");

    try {
      const response = await apiFetch(
        `/products/${productId}/images/${imageId}/primary`,
        { method: "PATCH" },
      );

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to set primary image."),
        );
      }

      await loadImages();
      setMessage("Primary image updated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update primary image.",
      );
    } finally {
      setBusyImageId(null);
    }
  }

  async function moveImage(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;

    if (targetIndex < 0 || targetIndex >= images.length) return;

    const reordered = [...images];
    const currentImage = reordered[index];
    const targetImage = reordered[targetIndex];

    if (!currentImage || !targetImage) return;

    reordered[index] = targetImage;
    reordered[targetIndex] = currentImage;

    setBusyImageId(currentImage.id);
    setError("");
    setMessage("");

    try {
      const response = await apiFetch(`/products/${productId}/images/reorder`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          imageIds: reordered.map((image) => image.id),
        }),
      });

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to reorder images."),
        );
      }

      const data: ProductImage[] = await response.json();
      setImages(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to reorder images.",
      );
    } finally {
      setBusyImageId(null);
    }
  }

  async function deleteImage(imageId: string) {
    if (!window.confirm("Delete this product image?")) return;

    setBusyImageId(imageId);
    setError("");
    setMessage("");

    try {
      const response = await apiFetch(
        `/products/${productId}/images/${imageId}`,
        { method: "DELETE" },
      );

      if (response.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Unable to delete image."),
        );
      }

      const result = await response.json();

      await loadImages();

      setMessage(
        result.cloudinaryCleanupPending
          ? "Image removed from the product, but Cloudinary cleanup is pending."
          : "Image deleted successfully.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete image.");
    } finally {
      setBusyImageId(null);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border bg-background p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">Product images</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload up to 10 images. JPG, PNG and WebP are supported, maximum 5 MB
          each.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-green-600/30 bg-green-600/5 p-3 text-sm text-green-700">
          {message}
        </div>
      )}

      <div className="space-y-3">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={uploading || images.length + files.length >= 10}
          onChange={handleFileSelection}
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:bg-background file:px-3 file:py-2"
        />

        {files.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">
              Selected files ({files.length})
            </p>

            <ul className="space-y-1 text-sm text-muted-foreground">
              {files.map((file, index) => (
                <li
                  key={`${file.name}-${file.lastModified}-${index}`}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="truncate">{file.name}</span>
                  <button
                    type="button"
                    className="text-destructive hover:underline"
                    onClick={() =>
                      setFiles((current) =>
                        current.filter((_, i) => i !== index),
                      )
                    }
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>

            <button
              type="button"
              disabled={uploading}
              onClick={uploadImages}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
            >
              {uploading ? "Uploading..." : "Upload selected images"}
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading images...</p>
      ) : images.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          No product images uploaded yet.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((image, index) => (
            <div key={image.id} className="overflow-hidden rounded-lg border">
              <div className="relative aspect-square bg-muted">
                <Image
                  src={image.secureUrl}
                  alt={image.altText || "Product image"}
                  fill
                  unoptimized
                  sizes="(max-width: 640px) 50vw, 25vw"
                  className="object-contain"
                />

                {image.isPrimary && (
                  <span className="absolute left-2 top-2 rounded bg-primary px-2 py-1 text-xs font-medium text-primary-foreground">
                    Primary
                  </span>
                )}
              </div>

              <div className="space-y-2 p-2">
                <p className="truncate text-xs text-muted-foreground">
                  Image {index + 1}
                </p>

                <div className="flex flex-wrap gap-1">
                  {!image.isPrimary && (
                    <button
                      type="button"
                      disabled={busyImageId !== null}
                      onClick={() => setPrimary(image.id)}
                      className="rounded border px-2 py-1 text-xs disabled:opacity-50"
                    >
                      Set primary
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyImageId !== null || index === 0}
                    onClick={() => moveImage(index, -1)}
                    className="rounded border px-2 py-1 text-xs disabled:opacity-50"
                  >
                    Move up
                  </button>

                  <button
                    type="button"
                    disabled={
                      busyImageId !== null || index === images.length - 1
                    }
                    onClick={() => moveImage(index, 1)}
                    className="rounded border px-2 py-1 text-xs disabled:opacity-50"
                  >
                    Move down
                  </button>

                  <button
                    type="button"
                    disabled={busyImageId !== null}
                    onClick={() => deleteImage(image.id)}
                    className="rounded border border-destructive/40 px-2 py-1 text-xs text-destructive disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        {images.length} of 10 images uploaded.
      </p>
    </section>
  );
}

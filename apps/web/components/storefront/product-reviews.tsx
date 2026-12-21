"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserRole } from "@packages/shared";
import { getAuthSessionUser } from "@/lib/api";
import {
  createProductReview,
  deleteProductReview,
  getOwnProductReview,
  getProductReviews,
  updateProductReview,
  type OwnProductReview,
  type ProductReview,
  type ProductReviewsResponse,
  type ReviewPayload,
} from "@/lib/reviews";

type Props = {
  productId: string;
};

const emptyForm: ReviewPayload = {
  rating: 5,
  title: "",
  comment: "",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function getStatusClass(status: OwnProductReview["status"]) {
  switch (status) {
    case "APPROVED":
      return "bg-green-100 text-green-700";
    case "REJECTED":
      return "bg-red-100 text-red-700";
    default:
      return "bg-amber-100 text-amber-700";
  }
}

function getErrorMessage(message: string) {
  try {
    const parsed = JSON.parse(message) as {
      message?: string | string[];
    };

    if (Array.isArray(parsed.message)) {
      return parsed.message.join(", ");
    }

    return parsed.message || message;
  } catch {
    return message;
  }
}

function Stars({
  rating,
  interactive = false,
  onChange,
}: {
  rating: number;
  interactive?: boolean;
  onChange?: (value: number) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={!interactive}
          onClick={() => onChange?.(star)}
          aria-label={`Rate ${star} out of 5`}
          className={`text-xl leading-none ${
            star <= rating ? "text-amber-400" : "text-slate-300"
          } ${interactive ? "cursor-pointer hover:text-amber-400" : "cursor-default"}`}
        >
          {"\u2605"}
        </button>
      ))}
    </div>
  );
}

function ReviewCard({ review }: { review: ProductReview }) {
  return (
    <article className="rounded-xl border border-slate-200 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold text-slate-900">
            {review.reviewerName}
          </h4>
          <p className="mt-1 text-xs text-slate-500">
            {formatDate(review.createdAt)}
          </p>
        </div>

        <Stars rating={review.rating} />
      </div>

      <h5 className="mt-4 font-semibold text-slate-900">{review.title}</h5>

      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
        {review.comment}
      </p>
    </article>
  );
}

export default function ProductReviews({ productId }: Props) {
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [summary, setSummary] = useState({
    averageRating: 0,
    reviewCount: 0,
  });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [ownReview, setOwnReview] = useState<OwnProductReview | null>(null);
  const [isCustomer, setIsCustomer] = useState(false);

  const [form, setForm] = useState<ReviewPayload>(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadPublicReviews = useCallback(async () => {
    const response = await getProductReviews(productId, page, 10);

    if (!response.ok) {
      throw new Error("Unable to load product reviews.");
    }

    const result = (await response.json()) as ProductReviewsResponse;

    setReviews(result.data);
    setSummary(result.summary);
    setTotalPages(Math.max(result.meta.totalPages, 1));
  }, [productId, page]);

  const loadOwnReview = useCallback(async () => {
    const response = await getOwnProductReview(productId);

    if (!response.ok) {
      setOwnReview(null);
      return;
    }

    const result = (await response.json()) as OwnProductReview | null;

    setOwnReview(result);

    if (result) {
      setForm({
        rating: result.rating,
        title: result.title,
        comment: result.comment,
      });
    } else {
      setForm(emptyForm);
    }
  }, [productId]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setError("");

      try {
        const sessionUser = getAuthSessionUser();
        const customer = sessionUser?.role === UserRole.CUSTOMER;

        if (!cancelled) {
          setIsCustomer(customer);
        }

        const publicResponse = await getProductReviews(productId, page, 10);

        if (!publicResponse.ok) {
          throw new Error("Unable to load product reviews.");
        }

        const publicData =
          (await publicResponse.json()) as ProductReviewsResponse;

        if (!cancelled) {
          setReviews(publicData.data);
          setSummary(publicData.summary);
          setTotalPages(Math.max(publicData.meta.totalPages, 1));
        }

        if (customer) {
          const ownResponse = await getOwnProductReview(productId);

          if (ownResponse.ok) {
            const ownData =
              (await ownResponse.json()) as OwnProductReview | null;

            if (!cancelled) {
              setOwnReview(ownData);

              if (ownData) {
                setForm({
                  rating: ownData.rating,
                  title: ownData.title,
                  comment: ownData.comment,
                });
              }
            }
          }
        }
      } catch {
        if (!cancelled) {
          setError("Unable to load reviews. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [productId, page]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (form.title.trim().length < 3) {
      setError("Review title must contain at least 3 characters.");
      return;
    }

    if (form.comment.trim().length < 10) {
      setError("Review comment must contain at least 10 characters.");
      return;
    }

    setIsSaving(true);

    try {
      const payload: ReviewPayload = {
        rating: form.rating,
        title: form.title.trim(),
        comment: form.comment.trim(),
      };

      const response = ownReview
        ? await updateProductReview(ownReview.id, payload)
        : await createProductReview(productId, payload);

      if (!response.ok) {
        const message = await response.text();
        throw new Error(getErrorMessage(message));
      }

      await loadOwnReview();
      await loadPublicReviews();

      setSuccess(
        ownReview
          ? "Your review has been updated and submitted for moderation."
          : "Your review has been submitted for moderation.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to submit your review.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!ownReview) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete your review?",
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setIsDeleting(true);

    try {
      const response = await deleteProductReview(ownReview.id);

      if (!response.ok) {
        const message = await response.text();
        throw new Error(getErrorMessage(message));
      }

      setOwnReview(null);
      setForm(emptyForm);
      await loadPublicReviews();

      setSuccess("Your review has been deleted.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete your review.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <h2 className="text-2xl font-bold text-slate-900">Customer Reviews</h2>
        <p className="mt-2 text-sm text-slate-500">
          Reviews and ratings from our customers.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-4">
          <div className="text-4xl font-bold text-slate-900">
            {summary.averageRating.toFixed(1)}
          </div>

          <div>
            <Stars rating={Math.round(summary.averageRating)} />
            <p className="mt-1 text-sm text-slate-500">
              Based on {summary.reviewCount}{" "}
              {summary.reviewCount === 1 ? "review" : "reviews"}
            </p>
          </div>
        </div>
      </div>

      {isCustomer ? (
        <section className="rounded-xl border border-slate-200 p-5 sm:p-6">
          <h3 className="text-lg font-semibold text-slate-900">
            {ownReview ? "Update Your Review" : "Write a Review"}
          </h3>

          {ownReview && (
            <div className="mt-3">
              <span
                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getStatusClass(
                  ownReview.status,
                )}`}
              >
                {ownReview.status}
              </span>

              <p className="mt-2 text-xs text-slate-500">
                Updating your review will send it for moderation again.
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Your Rating
              </label>

              <Stars
                rating={form.rating}
                interactive
                onChange={(rating) =>
                  setForm((current) => ({ ...current, rating }))
                }
              />
            </div>

            <div>
              <label
                htmlFor="review-title"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Review Title
              </label>

              <input
                id="review-title"
                type="text"
                minLength={3}
                maxLength={150}
                required
                value={form.title}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    title: event.target.value,
                  }))
                }
                placeholder="Summarize your experience"
                className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label
                htmlFor="review-comment"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Your Review
              </label>

              <textarea
                id="review-comment"
                minLength={10}
                maxLength={3000}
                rows={5}
                required
                value={form.comment}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    comment: event.target.value,
                  }))
                }
                placeholder="Share your experience with this product..."
                className="w-full resize-y rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {error && (
              <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}

            {success && (
              <p className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">
                {success}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={isSaving || isDeleting}
                className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSaving
                  ? "Saving..."
                  : ownReview
                    ? "Update Review"
                    : "Submit Review"}
              </button>

              {ownReview && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isSaving || isDeleting}
                  className="rounded-lg border border-red-200 px-5 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isDeleting ? "Deleting..." : "Delete Review"}
                </button>
              )}
            </div>
          </form>
        </section>
      ) : (
        <div className="rounded-xl border border-slate-200 p-5">
          <p className="text-sm text-slate-600">
            Sign in with a customer account to write a review.
          </p>
          <Link
            href="/login"
            className="mt-3 inline-flex font-semibold text-blue-600 hover:text-blue-700"
          >
            Sign in to review
          </Link>
        </div>
      )}

      <section>
        <h3 className="mb-5 text-lg font-semibold text-slate-900">
          All Reviews ({summary.reviewCount})
        </h3>

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-36 animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : reviews.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center">
            <p className="font-medium text-slate-700">
              No approved reviews yet.
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Be the first customer to share your experience.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {reviews.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </div>
        )}

        {!isLoading && totalPages > 1 && (
          <div className="mt-6 flex items-center justify-between">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>

            <span className="text-sm text-slate-500">
              Page {page} of {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

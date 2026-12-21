import { apiFetch } from "./api";

export type ProductReviewStatus = "PENDING" | "APPROVED" | "REJECTED";

export type ProductReview = {
  id: string;
  rating: number;
  title: string;
  comment: string;
  reviewerName: string;
  createdAt: string;
};

export type OwnProductReview = {
  id: string;
  productId: string;
  userId: string;
  rating: number;
  title: string;
  comment: string;
  status: ProductReviewStatus;
  createdAt: string;
  updatedAt: string;
};

export type ProductReviewSummary = {
  averageRating: number;
  reviewCount: number;
};

export type ReviewPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type ProductReviewsResponse = {
  summary: ProductReviewSummary;
  data: ProductReview[];
  meta: ReviewPagination;
};

export type AdminProductReview = ProductReview & {
  productId: string;
  productName: string;
  userId: string;
  status: ProductReviewStatus;
  updatedAt: string;
};

export type AdminProductReviewsResponse = {
  data: AdminProductReview[];
  meta: ReviewPagination;
};

export type ReviewPayload = {
  rating: number;
  title: string;
  comment: string;
};

export type AdminReviewQuery = {
  page?: number;
  limit?: number;
  status?: ProductReviewStatus;
};

export async function getProductReviews(
  productId: string,
  page = 1,
  limit = 10,
): Promise<Response> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  return apiFetch(
    `/products/${productId}/reviews?${params.toString()}`,
    {},
    { auth: false },
  );
}

export async function getOwnProductReview(
  productId: string,
): Promise<Response> {
  return apiFetch(`/products/${productId}/reviews/me`);
}

export async function createProductReview(
  productId: string,
  payload: ReviewPayload,
): Promise<Response> {
  return apiFetch(`/products/${productId}/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updateProductReview(
  reviewId: string,
  payload: Partial<ReviewPayload>,
): Promise<Response> {
  return apiFetch(`/reviews/${reviewId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function deleteProductReview(reviewId: string): Promise<Response> {
  return apiFetch(`/reviews/${reviewId}`, {
    method: "DELETE",
  });
}

export async function getAdminProductReviews(
  query: AdminReviewQuery = {},
): Promise<Response> {
  const params = new URLSearchParams({
    page: String(query.page ?? 1),
    limit: String(query.limit ?? 20),
  });

  if (query.status) {
    params.set("status", query.status);
  }

  return apiFetch(`/reviews/admin?${params.toString()}`);
}

export async function updateAdminReviewStatus(
  reviewId: string,
  status: ProductReviewStatus,
): Promise<Response> {
  return apiFetch(`/reviews/admin/${reviewId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
}

export async function deleteAdminProductReview(
  reviewId: string,
): Promise<Response> {
  return apiFetch(`/reviews/admin/${reviewId}`, {
    method: "DELETE",
  });
}

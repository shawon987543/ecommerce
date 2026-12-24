import { apiFetch, getAuthSessionUser } from "@/lib/api";

export type WishlistVariant = {
  id: string;
  name: string;
  sku: string;
  regularPrice: string;
  discountPrice: string | null;
  availableStockQuantity: number;
};

export type WishlistItem = {
  id: string;
  productId: string;
  name: string;
  slug: string;
  sku: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  imageUrl: string | null;
  variants: WishlistVariant[];
  isAvailable: boolean;
  createdAt: string;
};

export type WishlistResponse = {
  id: string;
  items: WishlistItem[];
};

export const WISHLIST_UPDATED_EVENT = "voltique:wishlist-updated";

export function isCustomerWishlistSession(): boolean {
  return getAuthSessionUser()?.role === "CUSTOMER";
}

function notifyWishlistUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(WISHLIST_UPDATED_EVENT));
  }
}

async function readWishlistResponse(
  response: Response,
): Promise<WishlistResponse> {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message = data?.message;

    throw new Error(
      Array.isArray(message)
        ? message.join(", ")
        : typeof message === "string"
          ? message
          : "Unable to load your wishlist.",
    );
  }

  if (!data || !Array.isArray(data.items)) {
    throw new Error("The server returned an invalid wishlist response.");
  }

  return data as WishlistResponse;
}

export async function getWishlist(): Promise<WishlistItem[]> {
  if (!isCustomerWishlistSession()) {
    throw new Error("Please sign in with a customer account.");
  }

  const response = await apiFetch("/wishlist");
  const data = await readWishlistResponse(response);

  return data.items;
}

export async function addWishlistItem(
  productId: string,
): Promise<WishlistItem[]> {
  if (!isCustomerWishlistSession()) {
    throw new Error("Please sign in with a customer account.");
  }

  const response = await apiFetch("/wishlist/items", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ productId }),
  });

  const data = await readWishlistResponse(response);
  notifyWishlistUpdated();

  return data.items;
}

export async function removeWishlistItem(
  productId: string,
): Promise<WishlistItem[]> {
  if (!isCustomerWishlistSession()) {
    throw new Error("Please sign in with a customer account.");
  }

  const response = await apiFetch(
    `/wishlist/items/${encodeURIComponent(productId)}`,
    { method: "DELETE" },
  );

  const data = await readWishlistResponse(response);
  notifyWishlistUpdated();

  return data.items;
}

import { apiFetch, getAuthSessionUser } from "@/lib/api";

export type CartItem = {
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  variantName: string;
  sku: string;
  unitPrice: string;
  imageUrl: string | null;
  availableStockQuantity: number;
  quantity: number;
};

type ServerCartResponse = {
  id: string;
  items: CartItem[];
  warnings?: string[];
};

const CART_STORAGE_KEY = "voltique:cart";
const CART_WARNINGS_KEY = "voltique:cart-warnings";
export const CART_UPDATED_EVENT = "voltique:cart-updated";
let cartLoad: { account: string; promise: Promise<ServerCartResponse> } | null = null;

export function isCustomerCartSession(): boolean {
  return getAuthSessionUser()?.role === "CUSTOMER";
}

function notifyCartUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CART_UPDATED_EVENT));
  }
}

function accountCartKey(): string | null {
  const user = getAuthSessionUser();
  return user?.role === "CUSTOMER" && user.email
    ? CART_STORAGE_KEY + ":account:" + encodeURIComponent(user.email.toLowerCase())
    : null;
}

function readCart(storage: Storage, key: string): CartItem[] {
  try {
    const stored = storage.getItem(key);
    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item): item is CartItem =>
        item !== null &&
        typeof item === "object" &&
        typeof item.variantId === "string" &&
        typeof item.productId === "string" &&
        typeof item.productName === "string" &&
        typeof item.productSlug === "string" &&
        typeof item.variantName === "string" &&
        typeof item.sku === "string" &&
        typeof item.unitPrice === "string" &&
        (typeof item.imageUrl === "string" || item.imageUrl === null) &&
        Number.isInteger(item.availableStockQuantity) &&
        item.availableStockQuantity >= 0 &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0,
    );
  } catch {
    return [];
  }
}

export function getCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  const key = accountCartKey();
  return key ? readCart(sessionStorage, key) : readCart(localStorage, CART_STORAGE_KEY);
}

export function getCartSyncWarnings(): string[] {
  const account = accountCartKey();
  if (typeof window === "undefined" || !account) return [];
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(CART_WARNINGS_KEY + account) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function dismissCartSyncWarnings(): void {
  const account = accountCartKey();
  if (typeof window !== "undefined" && account) {
    sessionStorage.removeItem(CART_WARNINGS_KEY + account);
  }
}

function saveCart(items: CartItem[]): void {
  if (typeof window === "undefined") return;

  try {
    const key = accountCartKey();
    (key ? sessionStorage : localStorage).setItem(
      key ?? CART_STORAGE_KEY,
      JSON.stringify(items),
    );
    notifyCartUpdated();
  } catch {
    throw new Error("Unable to save cart. Check your browser storage.");
  }
}

export function replaceCart(items: CartItem[]): CartItem[] {
  saveCart(items);
  return items;
}

async function readServerCart(
  response: Response,
): Promise<ServerCartResponse> {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message = data?.message;
    throw new Error(
      Array.isArray(message)
        ? message.join(", ")
        : typeof message === "string"
          ? message
          : "Unable to synchronize your cart.",
    );
  }

  if (!data || !Array.isArray(data.items)) {
    throw new Error("The server returned an invalid cart response.");
  }

  return data as ServerCartResponse;
}

/**
 * Loads the account cart. Guest items are merged first when present.
 * The backend sync operation is idempotent, so retrying is safe.
 */
export async function loadCartForCurrentUser(): Promise<CartItem[]> {
  if (!isCustomerCartSession()) {
    return getCart();
  }

  const data = await loadAccountCart();
  return data.items;
}

async function loadAccountCart(): Promise<ServerCartResponse> {
  const account = accountCartKey();
  if (!account) throw new Error("Please sign in to load your account cart.");
  if (cartLoad?.account === account) return cartLoad.promise;

  const promise = (async () => {
    const guestSnapshot = localStorage.getItem(CART_STORAGE_KEY);
    const guestItems = readCart(localStorage, CART_STORAGE_KEY);
    const response = guestItems.length
      ? await apiFetch("/cart/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: guestItems.map(({ variantId, quantity }) => ({
              variantId, quantity,
            })),
          }),
        })
      : await apiFetch("/cart");

    const data = await readServerCart(response);
    if (accountCartKey() !== account) {
      throw new Error("Your session changed while loading the cart.");
    }
    if (data.warnings?.length) {
      sessionStorage.setItem(CART_WARNINGS_KEY + account, JSON.stringify(data.warnings));
    }
    replaceCart(data.items);
    // Keep guest data if another tab changed it during synchronization.
    if (guestItems.length && localStorage.getItem(CART_STORAGE_KEY) === guestSnapshot) {
      localStorage.removeItem(CART_STORAGE_KEY);
    }
    return data;
  })();

  cartLoad = { account, promise };
  try {
    return await promise;
  } finally {
    if (cartLoad?.promise === promise) cartLoad = null;
  }
}

export async function syncGuestCart(): Promise<string[]> {
  if (!isCustomerCartSession()) return [];
  const data = await loadAccountCart();
  return data.warnings ?? [];
}
export function addToCart(item: CartItem): CartItem[] {
  if (item.availableStockQuantity <= 0) {
    throw new Error("This product is currently out of stock.");
  }

  const cart = getCart();
  const existing = cart.find(
    (cartItem) => cartItem.variantId === item.variantId,
  );

  let updated: CartItem[];

  if (existing) {
    const newQuantity = existing.quantity + item.quantity;

    if (newQuantity > item.availableStockQuantity) {
      throw new Error(
        `Only ${item.availableStockQuantity} units are currently available.`,
      );
    }

    updated = cart.map((cartItem) =>
      cartItem.variantId === item.variantId
        ? { ...item, quantity: newQuantity }
        : cartItem,
    );
  } else {
    if (item.quantity > item.availableStockQuantity) {
      throw new Error("Requested quantity exceeds the displayed stock.");
    }

    updated = [...cart, item];
  }

  saveCart(updated);
  return updated;
}

export async function addCartItem(item: CartItem): Promise<CartItem[]> {
  if (!isCustomerCartSession()) {
    return addToCart(item);
  }

  const response = await apiFetch("/cart/items", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      variantId: item.variantId,
      quantity: item.quantity,
    }),
  });

  const data = await readServerCart(response);
  return replaceCart(data.items);
}

export function updateCartQuantity(
  variantId: string,
  quantity: number,
): CartItem[] {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error("Quantity must be a positive whole number.");
  }

  const cart = getCart();
  const item = cart.find((cartItem) => cartItem.variantId === variantId);

  if (!item) throw new Error("Cart item not found.");

  if (quantity > item.availableStockQuantity) {
    throw new Error(
      `Maximum displayed quantity is ${item.availableStockQuantity}.`,
    );
  }

  const updated = cart.map((cartItem) =>
    cartItem.variantId === variantId ? { ...cartItem, quantity } : cartItem,
  );

  saveCart(updated);
  return updated;
}

export async function updateCartItem(
  variantId: string,
  quantity: number,
): Promise<CartItem[]> {
  if (!isCustomerCartSession()) {
    return updateCartQuantity(variantId, quantity);
  }

  const response = await apiFetch("/cart/items", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ variantId, quantity }),
  });

  const data = await readServerCart(response);
  return replaceCart(data.items);
}

export function removeFromCart(variantId: string): CartItem[] {
  const updated = getCart().filter((item) => item.variantId !== variantId);
  saveCart(updated);
  return updated;
}

export async function removeCartItem(
  variantId: string,
): Promise<CartItem[]> {
  if (!isCustomerCartSession()) {
    return removeFromCart(variantId);
  }

  const response = await apiFetch(
    `/cart/items/${encodeURIComponent(variantId)}`,
    { method: "DELETE" },
  );

  const data = await readServerCart(response);
  return replaceCart(data.items);
}

export function clearCart(): void {
  if (typeof window === "undefined") return;

  try {
    const key = accountCartKey();
    (key ? sessionStorage : localStorage).removeItem(key ?? CART_STORAGE_KEY);
    notifyCartUpdated();
  } catch {
    throw new Error("Unable to clear the cart.");
  }
}

export async function clearCustomerCart(): Promise<void> {
  if (isCustomerCartSession()) {
    const response = await apiFetch("/cart", { method: "DELETE" });

    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new Error(
        typeof data?.message === "string"
          ? data.message
          : "Unable to clear your saved cart.",
      );
    }
  }

  clearCart();
}

export function getCartItemCount(items: CartItem[]): number {
  return items.reduce((total, item) => total + item.quantity, 0);
}

export function getCartSubtotal(items: CartItem[]): number {
  return items.reduce(
    (total, item) => total + Number(item.unitPrice) * item.quantity,
    0,
  );
}

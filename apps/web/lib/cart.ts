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

const CART_STORAGE_KEY = "voltique:cart";
export const CART_UPDATED_EVENT = "voltique:cart-updated";

function notifyCartUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CART_UPDATED_EVENT));
  }
}

export function getCart(): CartItem[] {
  if (typeof window === "undefined") return [];

  try {
    const stored = localStorage.getItem(CART_STORAGE_KEY);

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

function saveCart(items: CartItem[]): void {
  if (typeof window === "undefined") return;

  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    notifyCartUpdated();
  } catch {
    throw new Error("Unable to save cart. Check your browser storage.");
  }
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
        ? {
            ...item,
            quantity: newQuantity,
          }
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

export function updateCartQuantity(
  variantId: string,
  quantity: number,
): CartItem[] {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error("Quantity must be a positive whole number.");
  }

  const cart = getCart();
  const item = cart.find((cartItem) => cartItem.variantId === variantId);

  if (!item) {
    throw new Error("Cart item not found.");
  }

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

export function removeFromCart(variantId: string): CartItem[] {
  const updated = getCart().filter((item) => item.variantId !== variantId);

  saveCart(updated);
  return updated;
}

export function clearCart(): void {
  if (typeof window === "undefined") return;

  try {
    localStorage.removeItem(CART_STORAGE_KEY);
    notifyCartUpdated();
  } catch {
    throw new Error("Unable to clear the cart.");
  }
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

export type ProductQuery = {
  search?: string;
  categoryId?: string;
  brandId?: string;
  isFeatured?: "true" | "false";
  minPrice?: number;
  maxPrice?: number;
  page?: number;
  limit?: number;
  sortBy?: "name" | "createdAt";
  sortOrder?: "ASC" | "DESC";
};

export type ProductImage = {
  id: string;
  secureUrl: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
};

export type ProductVariant = {
  id: string;
  name: string;
  sku: string;
  regularPrice: string;
  discountPrice: string | null;
  isDefault: boolean;
  isActive: boolean;
  availableStockQuantity: number;
  lowStockThreshold: number;
};

export type ProductOptionValue = {
  id: string;
  optionId: string;
  value: string;
};

export type ProductOption = {
  id: string;
  productId: string;
  name: string;
  slug: string;
  values: ProductOptionValue[];
};

export type ProductSpecification = {
  id: string;
  productId: string;
  name: string;
  value: string;
};

export type ProductVariantSelection = {
  variantId: string;
  optionId: string;
  productId: string;
  optionValueId: string;
  option: {
    id: string;
    name: string;
    slug: string;
  };
  optionValue: ProductOptionValue;
};

export type ProductDetailVariant = ProductVariant & {
  productId: string;
  combinationHash: string;
  optionSelections: ProductVariantSelection[];
};

export type ProductDetail = Omit<Product, "variants"> & {
  variants: ProductDetailVariant[];
  options: ProductOption[];
  specifications: ProductSpecification[];
};

export type Brand = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  isActive: boolean;
};

export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  isActive: boolean;
};

export type Product = {
  id: string;
  sku: string;
  name: string;
  slug: string;
  description: string | null;
  categoryId: string;
  category: Category;
  brandId: string | null;
  brand: Brand | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  isFeatured: boolean;
  images: ProductImage[];
  variants: ProductVariant[];
};

export type PaginatedProducts = {
  data: Product[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

function getApiBaseUrl() {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL;

  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  return baseUrl.replace(/\/+$/, "");
}

async function fetchCatalog<T>(path: string): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Catalog API request failed: ${response.status} ${response.statusText}`,
    );
  }

  return (await response.json()) as T;
}

export async function getProducts(
  query: ProductQuery = {},
): Promise<PaginatedProducts> {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }

  const queryString = params.toString();

  return fetchCatalog<PaginatedProducts>(
    `/products${queryString ? `?${queryString}` : ""}`,
  );
}

export async function getProductBySlug(slug: string): Promise<ProductDetail> {
  return fetchCatalog<ProductDetail>(`/products/${encodeURIComponent(slug)}`);
}

export async function getRelatedProducts(
  slug: string,
  limit = 8,
): Promise<Product[]> {
  return fetchCatalog<Product[]>(
    `/products/${encodeURIComponent(slug)}/related?limit=${limit}`,
  );
}

export async function getBrands(): Promise<Brand[]> {
  return fetchCatalog<Brand[]>("/brands");
}

export async function getCategories(): Promise<Category[]> {
  return fetchCatalog<Category[]>("/categories");
}

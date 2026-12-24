import Link from "next/link";
import { ProductCard } from "@/components/storefront/product-card";
import { SelectField } from "@repo/ui/components/select";
import { StoreHeader } from "@/components/storefront/store-header";
import {
  getBrands,
  getCategories,
  getProducts,
  type ProductQuery,
} from "@/lib/catalog";

type SearchParams = {
  search?: string;
  categoryId?: string;
  brandId?: string;
  isFeatured?: string;
  minPrice?: string;
  maxPrice?: string;
  page?: string;
  sortBy?: string;
  sortOrder?: string;
};

type ProductsPageProps = {
  searchParams: Promise<SearchParams>;
};

function validSortBy(value?: string): ProductQuery["sortBy"] {
  return value === "name" ? "name" : "createdAt";
}

function validSortOrder(value?: string): ProductQuery["sortOrder"] {
  return value === "ASC" ? "ASC" : "DESC";
}

function validPrice(value?: string): number | undefined {
  if (!value?.trim()) return undefined;

  const price = Number(value);

  return Number.isFinite(price) && price >= 0 ? price : undefined;
}

function createPageUrl(current: SearchParams, page: number) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(current)) {
    if (value && key !== "page") {
      params.set(key, value);
    }
  }

  params.set("page", String(page));

  return `/products?${params.toString()}`;
}

export default async function ProductsPage({
  searchParams,
}: ProductsPageProps) {
  const params = await searchParams;

  const requestedPage = Number(params.page ?? 1);
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const query: ProductQuery = {
    search: params.search?.trim() || undefined,
    categoryId: params.categoryId || undefined,
    brandId: params.brandId || undefined,
    isFeatured:
      params.isFeatured === "true" || params.isFeatured === "false"
        ? params.isFeatured
        : undefined,
    minPrice: validPrice(params.minPrice),
    maxPrice: validPrice(params.maxPrice),
    page,
    limit: 12,
    sortBy: validSortBy(params.sortBy),
    sortOrder: validSortOrder(params.sortOrder),
  };

  const [productResult, brands, categories] = await Promise.all([
    getProducts(query),
    getBrands(),
    getCategories(),
  ]);

  const { data: products, meta } = productResult;

  return (
    <main className="min-h-screen bg-slate-50">
      <StoreHeader />
      <section className="bg-[#07152e] text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-cyan-400">
            Voltique Store
          </p>

          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
            Explore our products
          </h1>

          <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
            Discover electronics, compare products and find the technology that
            fits your needs.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <form
          action="/products"
          method="GET"
          className="mb-8 rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-sm"
        >
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <label
                htmlFor="search"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Search products
              </label>

              <input
                id="search"
                name="search"
                type="search"
                defaultValue={params.search ?? ""}
                placeholder="Search by product name, SKU..."
                className="h-11 w-full rounded-lg border border-slate-300 px-4 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label
                htmlFor="categoryId"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Category
              </label>

              <SelectField
                id="categoryId"
                name="categoryId"
                aria-label="Category"
                defaultValue={params.categoryId ?? ""}
                triggerClassName="h-11 rounded-lg"
                placeholder="All categories"
                items={[
                  { value: null, label: "All categories" },
                  ...categories.map((category) => ({
                    value: category.id,
                    label: category.name,
                  })),
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="brandId"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Brand
              </label>

              <SelectField
                id="brandId"
                name="brandId"
                aria-label="Brand"
                defaultValue={params.brandId ?? ""}
                triggerClassName="h-11 rounded-lg"
                placeholder="All brands"
                items={[
                  { value: null, label: "All brands" },
                  ...brands.map((brand) => ({
                    value: brand.id,
                    label: brand.name,
                  })),
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="sortBy"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Sort by
              </label>

              <SelectField
                id="sortBy"
                name="sortBy"
                aria-label="Sort by"
                defaultValue={query.sortBy}
                triggerClassName="h-11 rounded-lg"
                items={[
                  { value: "createdAt", label: "Newest" },
                  { value: "name", label: "Product name" },
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="sortOrder"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Sort order
              </label>

              <SelectField
                id="sortOrder"
                name="sortOrder"
                aria-label="Sort order"
                defaultValue={query.sortOrder}
                triggerClassName="h-11 rounded-lg"
                items={[
                  { value: "DESC", label: "Descending" },
                  { value: "ASC", label: "Ascending" },
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="isFeatured"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Product type
              </label>

              <SelectField
                id="isFeatured"
                name="isFeatured"
                aria-label="Product type"
                defaultValue={params.isFeatured ?? ""}
                triggerClassName="h-11 rounded-lg"
                placeholder="All products"
                items={[
                  { value: null, label: "All products" },
                  { value: "true", label: "Featured only" },
                  { value: "false", label: "Non-featured only" },
                ]}
              />
            </div>

            <div>
              <label
                htmlFor="minPrice"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Minimum price
              </label>
              <input
                id="minPrice"
                name="minPrice"
                type="number"
                min="0"
                step="0.01"
                defaultValue={params.minPrice ?? ""}
                placeholder="Min price"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="maxPrice"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Maximum price
              </label>
              <input
                id="maxPrice"
                name="maxPrice"
                type="number"
                min="0"
                step="0.01"
                defaultValue={params.maxPrice ?? ""}
                placeholder="Max price"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-end gap-3">
              <button
                type="submit"
                className="h-11 flex-1 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Apply filters
              </button>

              <Link
                href="/products"
                className="flex h-11 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Reset
              </Link>
            </div>
          </div>
        </form>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">All products</h2>

            <p className="mt-1 text-sm text-slate-500">
              {meta.total} products found
            </p>
          </div>

          <p className="text-sm text-slate-500">
            Page {meta.page} of {Math.max(meta.totalPages, 1)}
          </p>
        </div>

        {products.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-20 text-center">
            <h3 className="text-lg font-semibold text-slate-900">
              No products found
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Try changing your search or filters.
            </p>

            <Link
              href="/products"
              className="mt-5 inline-flex rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
            >
              View all products
            </Link>
          </div>
        )}

        {meta.totalPages > 1 && (
          <nav
            aria-label="Product pagination"
            className="mt-10 flex flex-wrap items-center justify-center gap-3"
          >
            {meta.page > 1 && (
              <Link
                href={createPageUrl(params, meta.page - 1)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-blue-500 hover:text-blue-600"
              >
                Previous
              </Link>
            )}

            <span className="px-3 text-sm text-slate-500">
              {meta.page} / {meta.totalPages}
            </span>

            {meta.page < meta.totalPages && (
              <Link
                href={createPageUrl(params, meta.page + 1)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-blue-500 hover:text-blue-600"
              >
                Next
              </Link>
            )}
          </nav>
        )}
      </section>
    </main>
  );
}

import Link from "next/link";
import { ArrowRight, Smartphone } from "lucide-react";
import { HomeHeroProduct } from "@/components/storefront/home-hero-product";
import { ProductCard } from "@/components/storefront/product-card";
import { StoreFooter } from "@/components/storefront/store-footer";
import { StoreHeader } from "@/components/storefront/store-header";
import {
  getCategories,
  getProducts,
  type Category,
  type Product,
} from "@/lib/catalog";

async function getHomepageData() {
  const [featuredResult, arrivalsResult, categoriesResult] =
    await Promise.allSettled([
      getProducts({
        isFeatured: "true",
        page: 1,
        limit: 8,
        sortBy: "createdAt",
        sortOrder: "DESC",
      }),
      getProducts({
        page: 1,
        limit: 8,
        sortBy: "createdAt",
        sortOrder: "DESC",
      }),
      getCategories(),
    ]);

  return {
    featured:
      featuredResult.status === "fulfilled"
        ? featuredResult.value.data
        : ([] as Product[]),

    arrivals:
      arrivalsResult.status === "fulfilled"
        ? arrivalsResult.value.data
        : ([] as Product[]),

    categories:
      categoriesResult.status === "fulfilled"
        ? categoriesResult.value.filter((category) => category.isActive)
        : ([] as Category[]),

    hasError:
      featuredResult.status === "rejected" ||
      arrivalsResult.status === "rejected" ||
      categoriesResult.status === "rejected",
  };
}

function SectionHeading({
  eyebrow,
  title,
  description,
  href,
}: {
  eyebrow: string;
  title: string;
  description: string;
  href: string;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-600">
          {eyebrow}
        </p>

        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          {title}
        </h2>

        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
          {description}
        </p>
      </div>

      <Link
        href={href}
        className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-blue-600 transition hover:text-blue-800"
      >
        View all <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}

function ProductSection({
  products,
  emptyMessage,
}: {
  products: Product[];
  emptyMessage: string;
}) {
  if (products.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-14 text-center">
        <p className="text-sm text-slate-500">{emptyMessage}</p>
        <Link
          href="/products"
          className="mt-4 inline-block text-sm font-semibold text-blue-600 hover:text-blue-800"
        >
          Explore all products →
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export default async function Home() {
  const { featured, arrivals, categories, hasError } = await getHomepageData();
  const heroProduct = [...featured, ...arrivals].find((product) => product.images.length > 0);
  const heroImage = heroProduct?.images.find((image) => image.isPrimary) ?? heroProduct?.images[0];

  return (
    <>
      <StoreHeader />

      <main>
        {/* Hero */}
        <section className="overflow-hidden bg-[#edf2f9]">
          <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-2 lg:gap-12 lg:px-8 lg:py-16">
            <div>
              <span className="inline-flex rounded-full bg-blue-100 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-blue-800">
                Discover the next level
              </span>

              <h1 className="mt-5 max-w-2xl text-4xl font-bold leading-tight tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">
                Technology that moves
                <span className="text-blue-700"> you forward.</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-7 text-slate-600">
                Explore electronics designed for performance, productivity, and
                everyday life. Find your next favourite device at Voltique.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/products"
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-800"
                >
                  Explore products <ArrowRight size={16} aria-hidden="true" />
                </Link>

                <Link
                  href="/products?isFeatured=true"
                  className="rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50"
                >
                  Featured Collection
                </Link>
              </div>

              <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-slate-600">
                <span>Curated Electronics</span>
                <span>Quality Products</span>
                <span>Modern Technology</span>
              </div>
            </div>

            <div className="relative flex min-h-64 items-center justify-center overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-white to-blue-100 sm:min-h-80 lg:min-h-96">
              {heroProduct && heroImage ? (
                <HomeHeroProduct
                  key={heroImage.secureUrl}
                  slug={heroProduct.slug}
                  name={heroProduct.name}
                  imageUrl={heroImage.secureUrl}
                  altText={heroImage.altText}
                />
              ) : (
                <div className="flex flex-col items-center gap-3 text-blue-700">
                  <Smartphone size={64} strokeWidth={1.3} aria-hidden="true" />
                  <span className="text-sm font-semibold tracking-widest">VOLTIQUE</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Categories */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Browse collections"
            title="Shop by category"
            description="Find the products you need by exploring our product categories."
            href="/products"
          />

          {categories.length > 0 ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {categories.map((category) => (
                <Link
                  key={category.id}
                  href={`/products?categoryId=${encodeURIComponent(category.id)}`}
                  className="group rounded-2xl border border-slate-200 bg-slate-50 p-6 transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-lg"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-xl font-bold text-blue-600 transition group-hover:bg-blue-600 group-hover:text-white">
                    {category.name.charAt(0).toUpperCase()}
                  </div>

                  <h3 className="mt-5 font-semibold text-slate-900 transition group-hover:text-blue-600">
                    {category.name}
                  </h3>

                  <p className="mt-2 text-xs text-slate-500">
                    Explore collection →
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">
              No categories are available right now.
            </p>
          )}
        </section>

        {/* Featured Products */}
        <section className="bg-slate-50 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading
              eyebrow="Handpicked for you"
              title="Featured products"
              description="Explore products selected by the Voltique team."
              href="/products?isFeatured=true"
            />

            <ProductSection
              products={featured}
              emptyMessage="No featured products are available yet."
            />
          </div>
        </section>

        {/* Best-selling Products */}
        <section className="bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading
              eyebrow="Customer favourites"
              title="Best-selling products"
              description="Discover the products customers love most at Voltique."
              href="/products"
            />

            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-14 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-2xl text-blue-600">
                ★
              </div>

              <h3 className="mt-4 text-lg font-semibold text-slate-900">
                Best sellers coming soon
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                Our best-selling products will appear here once customer orders
                and sales data become available.
              </p>

              <Link
                href="/products"
                className="mt-5 inline-block text-sm font-semibold text-blue-600 hover:text-blue-800"
              >
                Explore all products →
              </Link>
            </div>
          </div>
        </section>

        {/* New Arrivals */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow="Just arrived"
            title="New arrivals"
            description="Discover the latest additions to our product collection."
            href="/products?sortBy=createdAt&sortOrder=DESC"
          />

          <ProductSection
            products={arrivals}
            emptyMessage="New products will appear here when they are published."
          />
        </section>

        {/* Bottom CTA */}
        <section className="mx-4 mb-16 overflow-hidden rounded-3xl bg-blue-600 sm:mx-6 lg:mx-auto lg:max-w-7xl">
          <div className="flex flex-col gap-6 px-7 py-12 sm:px-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">
                Find the right technology for you.
              </h2>

              <p className="mt-3 max-w-xl text-sm leading-6 text-blue-100">
                Browse the complete Voltique collection and discover your next
                device.
              </p>
            </div>

            <Link
              href="/products"
              className="w-fit shrink-0 rounded-xl bg-white px-7 py-4 text-sm font-bold text-blue-700 transition hover:bg-blue-50"
            >
              Browse All Products →
            </Link>
          </div>
        </section>

        {hasError && (
          <p className="mx-auto mb-8 max-w-7xl px-4 text-center text-xs text-amber-700">
            Some store content could not be loaded. Please refresh the page.
          </p>
        )}
      </main>

      <StoreFooter />
    </>
  );
}

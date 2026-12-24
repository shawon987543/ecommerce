import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getProductBySlug,
  getRelatedProducts,
  type Product,
} from "@/lib/catalog";
import ProductDetailClient from "@/components/storefront/product-detail-client";
import { StoreHeader } from "@/components/storefront/store-header";

type PageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export default async function ProductDetailPage({ params }: PageProps) {
  const { slug } = await params;

  let product;

  try {
    product = await getProductBySlug(slug);
  } catch (error) {
    if (error instanceof Error && error.message.includes("404")) {
      notFound();
    }

    throw error;
  }

  let relatedProducts: Product[] = [];

  try {
    relatedProducts = await getRelatedProducts(product.slug, 8);
  } catch (error) {
    console.error("Failed to load related products:", error);
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <StoreHeader />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <nav
          aria-label="Breadcrumb"
          className="mb-8 flex flex-wrap items-center gap-2 text-sm text-slate-500"
        >
          <Link href="/" className="hover:text-blue-600">
            Home
          </Link>

          <span>/</span>

          <Link href="/products" className="hover:text-blue-600">
            Products
          </Link>

          <span>/</span>

          <span className="font-medium text-slate-900">{product.name}</span>
        </nav>

        <ProductDetailClient
          product={product}
          relatedProducts={relatedProducts}
        />
      </div>
    </main>
  );
}

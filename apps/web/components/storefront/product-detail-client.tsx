"use client";
import { useMemo, useState } from "react";
import { ProductCard } from "@/components/storefront/product-card";
import type {
  Product,
  ProductDetail,
  ProductDetailVariant,
} from "@/lib/catalog";
import ProductReviews from "@/components/storefront/product-reviews";

type Props = {
  product: ProductDetail;
  relatedProducts: Product[];
};

function formatPrice(price: string) {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(Number(price));
}

function getVariantPrice(variant: ProductDetailVariant) {
  return variant.discountPrice ?? variant.regularPrice;
}

export default function ProductDetailClient({
  product,
  relatedProducts,
}: Props) {
  const images = useMemo(
    () => [...product.images].sort((a, b) => a.sortOrder - b.sortOrder),
    [product.images],
  );

  const initialVariant =
    product.variants.find((variant) => variant.isDefault) ??
    product.variants[0];

  const [selectedImage, setSelectedImage] = useState(0);

  const [selectedValues, setSelectedValues] = useState<Record<string, string>>(
    () => {
      const selections: Record<string, string> = {};

      initialVariant?.optionSelections.forEach((selection) => {
        selections[selection.optionId] = selection.optionValueId;
      });

      return selections;
    },
  );

  const selectedVariant = useMemo(() => {
    return product.variants.find(
      (variant) =>
        variant.isActive &&
        variant.optionSelections.every(
          (selection) =>
            selectedValues[selection.optionId] === selection.optionValueId,
        ),
    );
  }, [product.variants, selectedValues]);

  function handleOptionChange(optionId: string, valueId: string) {
    setSelectedValues((current) => ({
      ...current,
      [optionId]: valueId,
    }));
  }

  const currentImage = images[selectedImage] ?? images[0];

  const regularPrice = selectedVariant?.regularPrice;
  const discountPrice = selectedVariant?.discountPrice;

  const hasDiscount =
    discountPrice !== null &&
    discountPrice !== undefined &&
    Number(discountPrice) < Number(regularPrice);

  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
      {/* Product gallery */}
      <section>
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-6">
          {currentImage ? (
            <div
              role="img"
              aria-label={currentImage.altText ?? product.name}
              className="h-full w-full bg-contain bg-center bg-no-repeat"
              style={{
                backgroundImage: `url("${currentImage.secureUrl}")`,
              }}
            />
          ) : (
            <div className="text-sm text-slate-400">
              No product image available
            </div>
          )}
        </div>

        {images.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-3">
            {images.map((image, index) => (
              <button
                key={image.id}
                type="button"
                onClick={() => setSelectedImage(index)}
                aria-label={`View product image ${index + 1}`}
                aria-pressed={selectedImage === index}
                className={`h-20 w-20 rounded-xl border-2 bg-contain bg-center bg-no-repeat p-2 ${
                  selectedImage === index
                    ? "border-blue-600"
                    : "border-slate-200"
                }`}
                style={{
                  backgroundImage: `url("${image.secureUrl}")`,
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* Product information */}
      <section className="flex flex-col">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          {product.brand && (
            <span className="font-semibold text-blue-600">
              {product.brand.name}
            </span>
          )}

          <span className="text-slate-300">/</span>

          <span className="text-slate-500">{product.category.name}</span>
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
          {product.name}
        </h1>

        <p className="mt-3 text-sm text-slate-500">
          SKU: {selectedVariant?.sku ?? product.sku}
        </p>

        {selectedVariant &&
          (selectedVariant.stockQuantity === 0 ? (
            <p className="mt-2 text-sm font-semibold text-red-600">
              Out of stock
            </p>
          ) : selectedVariant.stockQuantity <=
            selectedVariant.lowStockThreshold ? (
            <p className="mt-2 text-sm font-semibold text-amber-600">
              Low stock — only {selectedVariant.stockQuantity} left
            </p>
          ) : (
            <p className="mt-2 text-sm font-semibold text-green-600">
              In stock
            </p>
          ))}

        {selectedVariant ? (
          <div className="mt-6">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-3xl font-bold text-slate-950">
                {formatPrice(getVariantPrice(selectedVariant))}
              </span>

              {hasDiscount && (
                <>
                  <span className="text-lg text-slate-400 line-through">
                    {formatPrice(regularPrice!)}
                  </span>

                  <span className="rounded-md bg-red-50 px-2 py-1 text-sm font-semibold text-red-600">
                    {Math.round(
                      ((Number(regularPrice) - Number(discountPrice)) /
                        Number(regularPrice)) *
                        100,
                    )}
                    % OFF
                  </span>
                </>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-6 text-sm font-medium text-red-600">
            This variant combination is unavailable.
          </p>
        )}

        {product.description && (
          <div className="mt-6">
            <h2 className="mb-2 text-sm font-semibold text-slate-900">
              Description
            </h2>

            <p className="whitespace-pre-line text-sm leading-7 text-slate-600">
              {product.description}
            </p>
          </div>
        )}

        {/* Variant selectors */}
        {product.options.length > 0 && (
          <div className="mt-8 space-y-6">
            {product.options.map((option) => (
              <div key={option.id}>
                <h2 className="mb-3 text-sm font-semibold text-slate-900">
                  {option.name}
                  {selectedValues[option.id] && (
                    <span className="ml-2 font-normal text-slate-500">
                      {
                        option.values.find(
                          (value) => value.id === selectedValues[option.id],
                        )?.value
                      }
                    </span>
                  )}
                </h2>

                <div className="flex flex-wrap gap-2">
                  {option.values.map((value) => {
                    const isSelected = selectedValues[option.id] === value.id;

                    const candidateSelections = {
                      ...selectedValues,
                      [option.id]: value.id,
                    };

                    const isAvailable = product.variants.some(
                      (variant) =>
                        variant.isActive &&
                        variant.optionSelections.every(
                          (selection) =>
                            candidateSelections[selection.optionId] ===
                            selection.optionValueId,
                        ),
                    );

                    return (
                      <button
                        key={value.id}
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => handleOptionChange(option.id, value.id)}
                        aria-pressed={isSelected}
                        className={`rounded-lg border px-4 py-2.5 text-sm font-medium transition ${
                          isSelected
                            ? "border-blue-600 bg-blue-50 text-blue-700"
                            : "border-slate-300 text-slate-700 hover:border-blue-400"
                        } disabled:cursor-not-allowed disabled:opacity-40`}
                      >
                        {value.value}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Cart action */}
        <div className="mt-8 border-t border-slate-200 pt-6">
          <button
            type="button"
            disabled={!selectedVariant}
            className="w-full rounded-xl bg-blue-600 px-6 py-4 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            title="Cart functionality will be enabled after Cart API integration"
          >
            Add to Cart — Coming Soon
          </button>

          <p className="mt-2 text-center text-xs text-slate-500">
            Cart functionality is not connected yet.
          </p>
        </div>
      </section>

      {/* Specifications */}
      {product.specifications.length > 0 && (
        <section className="lg:col-span-2">
          <h2 className="mb-5 text-2xl font-bold text-slate-950">
            Technical Specifications
          </h2>

          <div className="overflow-hidden rounded-xl border border-slate-200">
            {product.specifications.map((specification, index) => (
              <div
                key={specification.id}
                className={`grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-3 ${
                  index % 2 === 0 ? "bg-slate-50" : "bg-white"
                }`}
              >
                <span className="text-sm font-semibold text-slate-700">
                  {specification.name}
                </span>

                <span className="text-sm text-slate-600 sm:col-span-2">
                  {specification.value}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
      {/* Product Reviews */}
      <section className="lg:col-span-2">
        <ProductReviews productId={product.id} />
      </section>
      {relatedProducts.length > 0 && (
        <section className="lg:col-span-2">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-950">
              Related Products
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              Explore more products from this category.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.map((relatedProduct) => (
              <ProductCard key={relatedProduct.id} product={relatedProduct} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

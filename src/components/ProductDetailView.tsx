import { ArrowLeft, Check, ShoppingBag } from 'lucide-react';
import { formatPrice, type Product } from '../types.ts';
import { ProductGallery } from './ProductGallery.tsx';

interface ProductDetailViewProps {
  product: Product;
  relatedProducts: Product[];
  onBack: () => void;
  onAddToCart: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
}

export function ProductDetailView({
  product,
  relatedProducts,
  onBack,
  onAddToCart,
  onSelectProduct,
}: ProductDetailViewProps) {
  const specEntries = Object.entries(product.specs ?? {});
  const hasVideo = product.mediaAssets.some((m) => m.type === 'VIDEO');

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-10">
      <button
        type="button"
        onClick={onBack}
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-[#5C5F66] transition-colors hover:text-[#141517] dark:text-[#9BA0A8] dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to collection
      </button>

      {/* Main PDP Split: Sticky Gallery Left, Contiguous Purchase Module Right */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start lg:gap-14">
        <div className="lg:col-span-7 lg:sticky lg:top-24">
          <ProductGallery mediaAssets={product.mediaAssets} productTitle={product.title} />
        </div>

        <div className="flex flex-col gap-6 lg:col-span-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
              <span>{product.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
              {hasVideo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Includes HLS film</span>
                </>
              )}
            </div>

            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#141517] sm:text-4xl dark:text-[#F2F3F4]">
              {product.title}
            </h1>
            {product.subtitle && (
              <p className="mt-2 text-base text-[#5C5F66] dark:text-[#9BA0A8]">
                {product.subtitle}
              </p>
            )}

            <div className="mt-5 flex items-baseline justify-between border-b border-[#E2E2E0] pb-5 dark:border-[#26292E]">
              <span className="font-mono text-2xl font-medium tabular-nums text-[#141517] dark:text-[#F2F3F4]">
                {formatPrice(product.priceCents, product.currency)}
              </span>
              <span className="text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
              </span>
            </div>
          </div>

          <p className="text-[15px] leading-relaxed text-[#383A40] dark:text-[#C7CBD1]">
            {product.description}
          </p>

          {product.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
              {product.tags.map((tag, i) => (
                <span key={tag} className="inline-flex items-center gap-2">
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <span>{tag}</span>
                </span>
              ))}
            </div>
          )}

          {/* Primary Action */}
          <div className="flex flex-col gap-3 pt-1">
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => onAddToCart(product)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#141517] px-6 py-3.5 text-sm font-medium text-white transition-colors hover:bg-[#2A2C30] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#F2F3F4] dark:text-[#0D0E10] dark:hover:bg-white"
            >
              <ShoppingBag className="h-4 w-4" />
              {product.stock > 0 ? 'Add to Bag' : 'Currently Unavailable'}
            </button>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" />
                Free shipping over $500
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" />
                30-day studio trial
              </span>
            </div>
          </div>

          {/* Technical Specifications Table */}
          {specEntries.length > 0 && (
            <div className="mt-4 border-t border-[#E2E2E0] pt-6 dark:border-[#26292E]">
              <h2 className="font-display text-sm font-semibold text-[#141517] dark:text-[#F2F3F4]">
                Specifications
              </h2>
              <dl className="mt-4 divide-y divide-[#E2E2E0] dark:divide-[#26292E]">
                {specEntries.map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
                    <dt className="text-[#5C5F66] dark:text-[#9BA0A8]">{label}</dt>
                    <dd className="text-right font-mono text-[13px] text-[#141517] dark:text-[#F2F3F4]">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Related Objects */}
      {relatedProducts.length > 0 && (
        <section className="mt-24 border-t border-[#E2E2E0] pt-14 dark:border-[#26292E]">
          <h2 className="font-display text-xl font-semibold tracking-tight text-[#141517] dark:text-[#F2F3F4]">
            Related objects
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {relatedProducts.slice(0, 3).map((item) => {
              const primary =
                item.mediaAssets.find((m) => m.isPrimary && m.type === 'IMAGE') ??
                item.mediaAssets.find((m) => m.type === 'IMAGE');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectProduct(item)}
                  className="group flex flex-col text-left"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#ECECEB] dark:bg-[#1A1D21]">
                    {primary && (
                      <img
                        src={primary.variants?.tablet ?? primary.originalUrl}
                        alt={primary.altText || item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    )}
                  </div>
                  <div className="mt-3 flex items-baseline justify-between gap-4">
                    <span className="font-display text-sm font-semibold text-[#141517] dark:text-[#F2F3F4]">
                      {item.title}
                    </span>
                    <span className="font-mono text-sm tabular-nums text-[#5C5F66] dark:text-[#9BA0A8]">
                      {formatPrice(item.priceCents, item.currency)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

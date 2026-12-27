import { useState } from 'react';
import { ImageIcon, Plus } from 'lucide-react';
import { formatPrice, type Product } from '../types.ts';
import { VideoPlayer } from './VideoPlayer.tsx';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  priority?: boolean;
}

export function ProductCard({
  product,
  onSelect,
  onAddToCart,
  priority = false,
}: ProductCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [imgError, setImgError] = useState(false);

  const sortedMedia = [...product.mediaAssets].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
  );
  const primaryImage =
    sortedMedia.find((m) => m.isPrimary && m.type === 'IMAGE') ??
    sortedMedia.find((m) => m.type === 'IMAGE');
  const previewVideo = sortedMedia.find((m) => m.type === 'VIDEO');

  const imageSrc =
    primaryImage?.variants?.tablet ??
    primaryImage?.originalUrl ??
    previewVideo?.coverUrl ??
    '';

  return (
    <article
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="group flex h-full flex-col transition-transform duration-200 ease-out hover:-translate-y-0.5"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#ECECEB] shadow-none transition-shadow duration-200 group-hover:shadow-md dark:bg-[#1A1D21]">
        <button
          type="button"
          onClick={() => onSelect(product)}
          aria-label={`View ${product.title}`}
          className="block h-full w-full text-left"
        >
          {imgError || !imageSrc ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#5C5F66] dark:text-[#9BA0A8]">
              <ImageIcon className="h-8 w-8 stroke-[1.5]" />
              <span className="text-xs font-medium">{product.title}</span>
            </div>
          ) : (
            <picture>
              {primaryImage?.variants?.avif && (
                <source srcSet={primaryImage.variants.avif} type="image/avif" />
              )}
              {primaryImage?.variants?.webp && (
                <source
                  srcSet={[
                    primaryImage.variants.mobile && `${primaryImage.variants.mobile} 640w`,
                    primaryImage.variants.tablet && `${primaryImage.variants.tablet} 1024w`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  type="image/webp"
                />
              )}
              <img
                src={imageSrc}
                alt={primaryImage?.altText || product.title}
                loading={priority ? 'eager' : 'lazy'}
                decoding={priority ? 'sync' : 'async'}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            </picture>
          )}

          {/* Smooth muted HLS video loop preview on hover */}
          {isHovered && previewVideo && (
            <div className="pointer-events-none absolute inset-0">
              <VideoPlayer
                hlsUrl={previewVideo.hlsUrl}
                fallbackUrl={previewVideo.originalUrl}
                posterUrl={previewVideo.coverUrl ?? imageSrc}
                title={product.title}
                autoPlayMuted
                loop
                minimal
                className="h-full w-full"
              />
            </div>
          )}
        </button>

        {/* Subtle Quick Add CTA appearing on hover/focus */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAddToCart(product);
          }}
          aria-label={`Add ${product.title} to bag`}
          className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-[#141517]/92 px-3 py-2 text-xs font-medium text-white opacity-0 shadow-sm backdrop-blur-sm transition-opacity duration-200 hover:bg-[#141517] focus-visible:opacity-100 group-hover:opacity-100 dark:bg-white/95 dark:text-[#141517] dark:hover:bg-white"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>

      {/* Unboxed Clean Metadata */}
      <div className="mt-4 flex flex-1 flex-col">
        <div className="flex items-center gap-1.5 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
          <span>{product.category}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{product.sku}</span>
          {previewVideo && (
            <>
              <span aria-hidden="true">·</span>
              <span>Motion</span>
            </>
          )}
        </div>

        <div className="mt-1.5 flex items-baseline justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left font-display text-base font-semibold tracking-tight text-[#141517] hover:underline dark:text-[#F2F3F4]"
          >
            {product.title}
          </button>
          <span className="shrink-0 font-mono text-[15px] font-medium tabular-nums text-[#141517] dark:text-[#F2F3F4]">
            {formatPrice(product.priceCents, product.currency)}
          </span>
        </div>

        <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-[#5C5F66] dark:text-[#9BA0A8]">
          {product.subtitle || product.description}
        </p>
      </div>
    </article>
  );
}

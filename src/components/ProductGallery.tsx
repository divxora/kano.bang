import { useState, type MouseEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, ImageIcon, Play } from 'lucide-react';
import type { MediaAsset } from '../types.ts';
import { VideoPlayer } from './VideoPlayer.tsx';

interface ProductGalleryProps {
  mediaAssets: MediaAsset[];
  productTitle: string;
}

export function ProductGallery({ mediaAssets, productTitle }: ProductGalleryProps) {
  const sorted = [...mediaAssets].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [isZooming, setIsZooming] = useState(false);
  const [brokenIds, setBrokenIds] = useState<Record<number, boolean>>({});

  const safeIndex = activeIndex < sorted.length ? activeIndex : 0;
  const activeMedia = sorted[safeIndex];

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + sorted.length) % sorted.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % sorted.length);
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomOrigin({ x, y });
  };

  if (!activeMedia) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-xl bg-[#ECECEB] text-[#5C5F66] dark:bg-[#1D2024] dark:text-[#9BA0A8]">
        <ImageIcon className="h-8 w-8 stroke-[1.5]" />
        <span className="text-sm">{productTitle}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Main Media Stage */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#ECECEB] dark:bg-[#1A1D21]">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeMedia.id}
            initial={{ opacity: 0.25 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0.25 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="h-full w-full"
          >
            {activeMedia.type === 'VIDEO' ? (
              <VideoPlayer
                hlsUrl={activeMedia.hlsUrl}
                fallbackUrl={activeMedia.originalUrl}
                posterUrl={activeMedia.coverUrl ?? activeMedia.thumbnailUrl}
                title={activeMedia.altText || productTitle}
                className="h-full w-full"
              />
            ) : brokenIds[activeMedia.id] ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#ECECEB] text-[#5C5F66] dark:bg-[#1A1D21] dark:text-[#9BA0A8]">
                <ImageIcon className="h-10 w-10 stroke-[1.5]" />
                <span className="text-sm font-medium">{productTitle}</span>
              </div>
            ) : (
              <div
                onMouseEnter={() => setIsZooming(true)}
                onMouseLeave={() => setIsZooming(false)}
                onMouseMove={handleMouseMove}
                className="relative h-full w-full cursor-zoom-in overflow-hidden"
              >
                <picture>
                  {activeMedia.variants?.avif && (
                    <source srcSet={activeMedia.variants.avif} type="image/avif" />
                  )}
                  {activeMedia.variants?.webp && (
                    <source
                      srcSet={[
                        activeMedia.variants.mobile && `${activeMedia.variants.mobile} 640w`,
                        activeMedia.variants.tablet && `${activeMedia.variants.tablet} 1024w`,
                        activeMedia.variants.desktop && `${activeMedia.variants.desktop} 1600w`,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      sizes="(max-width: 1024px) 100vw, 60vw"
                      type="image/webp"
                    />
                  )}
                  <img
                    src={activeMedia.originalUrl}
                    alt={activeMedia.altText || productTitle}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setBrokenIds((prev) => ({ ...prev, [activeMedia.id]: true }))
                    }
                    style={
                      isZooming
                        ? {
                            transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                            transform: 'scale(1.85)',
                          }
                        : { transform: 'scale(1)' }
                    }
                    className="h-full w-full object-cover transition-transform duration-200 ease-out"
                  />
                </picture>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Carousel Prev/Next Controls */}
        {sorted.length > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous media item"
              className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#141517] shadow-sm transition-transform hover:scale-105 dark:bg-[#15171A]/90 dark:text-white"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next media item"
              className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#141517] shadow-sm transition-transform hover:scale-105 dark:bg-[#15171A]/90 dark:text-white"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* Caption & Format Meta (unboxed typographic line) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
        <span className="truncate">{activeMedia.altText || productTitle}</span>
        <span className="shrink-0 font-mono tabular-nums">
          {safeIndex + 1} / {sorted.length}
          {activeMedia.type === 'VIDEO'
            ? ' · HLS Video'
            : activeMedia.variants?.avif
              ? ' · AVIF / WebP'
              : ' · Hover to zoom'}
        </span>
      </div>

      {/* Thumbnail Strip */}
      {sorted.length > 1 && (
        <div
          className="flex gap-3 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Product media thumbnails"
        >
          {sorted.map((asset, idx) => {
            const isSelected = idx === safeIndex;
            const thumb = asset.thumbnailUrl ?? asset.coverUrl ?? asset.originalUrl;
            return (
              <button
                key={asset.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={`View ${asset.type === 'VIDEO' ? 'video' : 'image'} ${idx + 1}: ${asset.altText || productTitle}`}
                onClick={() => setActiveIndex(idx)}
                className={`relative h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-[#ECECEB] transition-all dark:bg-[#1A1D21] ${
                  isSelected
                    ? 'ring-2 ring-[#141517] ring-offset-2 ring-offset-[#FFFFFF] dark:ring-white dark:ring-offset-[#15171A]'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                <img
                  src={thumb}
                  alt={asset.altText || `${productTitle} thumbnail ${idx + 1}`}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                {asset.type === 'VIDEO' && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                    <Play className="h-5 w-5 fill-current drop-shadow" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

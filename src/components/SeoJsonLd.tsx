import { useEffect } from 'react';
import type { Product } from '../types.ts';

interface SeoJsonLdProps {
  product: Product | null;
}

export function SeoJsonLd({ product }: SeoJsonLdProps) {
  useEffect(() => {
    const scriptId = 'kano-product-jsonld';
    const existing = document.getElementById(scriptId);
    if (existing) existing.remove();

    if (!product) {
      document.title = 'Kano — Media-First Objects & Acoustic Hardware';
      return;
    }

    document.title = `${product.title} — Kano`;

    const origin = window.location.origin;
    const images = product.mediaAssets
      .filter((m) => m.type === 'IMAGE')
      .map((m) => ({
        '@type': 'ImageObject',
        contentUrl: m.originalUrl.startsWith('http') ? m.originalUrl : `${origin}${m.originalUrl}`,
        thumbnailUrl: m.thumbnailUrl
          ? m.thumbnailUrl.startsWith('http')
            ? m.thumbnailUrl
            : `${origin}${m.thumbnailUrl}`
          : undefined,
        description: m.altText || product.title,
      }));

    const videos = product.mediaAssets
      .filter((m) => m.type === 'VIDEO')
      .map((m) => ({
        '@type': 'VideoObject',
        name: `${product.title} Showcase`,
        description: m.altText || product.subtitle || product.description,
        thumbnailUrl: m.coverUrl
          ? m.coverUrl.startsWith('http')
            ? m.coverUrl
            : `${origin}${m.coverUrl}`
          : undefined,
        contentUrl: m.hlsUrl
          ? m.hlsUrl.startsWith('http')
            ? m.hlsUrl
            : `${origin}${m.hlsUrl}`
          : m.originalUrl,
        uploadDate: product.createdAt,
      }));

    const schema = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.title,
      description: product.description,
      sku: product.sku,
      category: product.category,
      brand: {
        '@type': 'Brand',
        name: 'Kano',
      },
      image: images,
      ...(videos.length > 0 ? { subjectOf: videos } : {}),
      offers: {
        '@type': 'Offer',
        price: (product.priceCents / 100).toFixed(2),
        priceCurrency: product.currency || 'USD',
        availability:
          product.stock > 0
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
        url: `${origin}/#${product.slug}`,
      },
    };

    const script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(schema);
    document.head.appendChild(script);

    return () => {
      const node = document.getElementById(scriptId);
      if (node) node.remove();
    };
  }, [product]);

  return null;
}

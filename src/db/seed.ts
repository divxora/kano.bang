import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { mediaAssets, products } from './schema.ts';

interface SeedMedia {
  type: 'IMAGE' | 'VIDEO';
  originalUrl: string;
  hlsUrl?: string;
  coverUrl?: string;
  thumbnailUrl: string;
  variants: Record<string, string>;
  altText: string;
  mimeType: string;
  width: number;
  height: number;
  durationSeconds?: string;
  isPrimary: boolean;
}

interface SeedProduct {
  slug: string;
  sku: string;
  title: string;
  subtitle: string;
  description: string;
  priceCents: number;
  category: string;
  tags: string[];
  stock: number;
  isPublished: boolean;
  isFeatured: boolean;
  specs: Record<string, string>;
  media: SeedMedia[];
}

const SEED_PRODUCTS: SeedProduct[] = [
  {
    slug: 'k-01-planar-headphones',
    sku: 'KN-AUD-001',
    title: 'K-01 Planar Headphones',
    subtitle: 'Open-back bead-blasted aluminum reference headphones',
    description:
      'Engineered with an ultra-thin 1.8-micron planar magnetic diaphragm housed inside CNC-milled 6061 aluminum earcups. Perforated lambskin cushions maintain zero acoustic pressure during extended mastering sessions.',
    priceCents: 68000,
    category: 'Audio',
    tags: ['Planar Magnetic', 'Aluminum', 'Open-Back'],
    stock: 24,
    isPublished: true,
    isFeatured: true,
    specs: {
      Driver: '92 mm planar magnetic',
      Impedance: '32 ohms',
      Frequency: '10 Hz – 48 kHz',
      Weight: '385 g',
      Enclosure: 'Bead-blasted 6061 aluminum',
      Cable: 'Dual 3.5 mm braided copper',
    },
    media: [
      {
        type: 'IMAGE' as const,
        originalUrl: '/media/studio/headphones/desktop.webp',
        thumbnailUrl: '/media/studio/headphones/thumb.webp',
        variants: {
          thumbnail: '/media/studio/headphones/thumb.webp',
          mobile: '/media/studio/headphones/mobile.webp',
          tablet: '/media/studio/headphones/tablet.webp',
          desktop: '/media/studio/headphones/desktop.webp',
          webp: '/media/studio/headphones/desktop.webp',
          avif: '/media/studio/headphones/desktop.avif',
        },
        altText: 'K-01 Planar Headphones in bead-blasted silver aluminum resting on a stone plinth',
        mimeType: 'image/webp',
        width: 1600,
        height: 1200,
        isPrimary: true,
      },
      {
        type: 'VIDEO' as const,
        originalUrl: '/media/studio/headphones/showcase.mp4',
        hlsUrl: '/media/studio/headphones/hls/master.m3u8',
        coverUrl: '/media/studio/headphones/desktop.webp',
        thumbnailUrl: '/media/studio/headphones/thumb.webp',
        variants: {
          thumbnail: '/media/studio/headphones/thumb.webp',
          desktop: '/media/studio/headphones/desktop.webp',
          webp: '/media/studio/headphones/desktop.webp',
          hlsMaster: '/media/studio/headphones/hls/master.m3u8',
        },
        altText: 'K-01 Planar Headphones close-up studio motion reel',
        mimeType: 'application/vnd.apple.mpegurl',
        width: 960,
        height: 720,
        durationSeconds: '6.00',
        isPrimary: false,
      },
      {
        type: 'IMAGE' as const,
        originalUrl: '/media/studio/hero/desktop.webp',
        thumbnailUrl: '/media/studio/hero/thumb.webp',
        variants: {
          thumbnail: '/media/studio/hero/thumb.webp',
          mobile: '/media/studio/hero/mobile.webp',
          tablet: '/media/studio/hero/tablet.webp',
          desktop: '/media/studio/hero/desktop.webp',
          webp: '/media/studio/hero/desktop.webp',
          avif: '/media/studio/hero/desktop.avif',
        },
        altText: 'K-01 Planar Headphones paired with M-04 Studio Monitor on a limestone console',
        mimeType: 'image/webp',
        width: 1600,
        height: 900,
        isPrimary: false,
      },
    ],
  },
  {
    slug: 'm-04-reference-monitor',
    sku: 'KN-AUD-004',
    title: 'M-04 Reference Monitor',
    subtitle: 'Active wireless nearfield speaker with chamfered chassis',
    description:
      'Precision-machined aluminum enclosure engineered to eliminate cabinet resonance. Equipped with dual Class-D amplifiers, room boundary compensation, and lossless Wi-Fi streaming inside an architectural silhouette.',
    priceCents: 92000,
    category: 'Audio',
    tags: ['Wireless', 'Nearfield', 'Lossless'],
    stock: 15,
    isPublished: true,
    isFeatured: true,
    specs: {
      Output: '160 W bi-amplified Class-D',
      Response: '42 Hz – 28 kHz (±2 dB)',
      Connectivity: 'AirPlay 2, Optical, Balanced TRS',
      Finish: 'Raw brushed aluminum',
      Dimensions: '210 × 275 × 190 mm',
      Weight: '5.4 kg',
    },
    media: [
      {
        type: 'IMAGE' as const,
        originalUrl: '/media/studio/speaker/desktop.webp',
        thumbnailUrl: '/media/studio/speaker/thumb.webp',
        variants: {
          thumbnail: '/media/studio/speaker/thumb.webp',
          mobile: '/media/studio/speaker/mobile.webp',
          tablet: '/media/studio/speaker/tablet.webp',
          desktop: '/media/studio/speaker/desktop.webp',
          webp: '/media/studio/speaker/desktop.webp',
          avif: '/media/studio/speaker/desktop.avif',
        },
        altText: 'M-04 Reference Monitor featuring raw brushed aluminum bezel and dark acoustic grille',
        mimeType: 'image/webp',
        width: 1600,
        height: 1200,
        isPrimary: true,
      },
      {
        type: 'VIDEO' as const,
        originalUrl: '/media/studio/speaker/showcase.mp4',
        hlsUrl: '/media/studio/speaker/hls/master.m3u8',
        coverUrl: '/media/studio/speaker/desktop.webp',
        thumbnailUrl: '/media/studio/speaker/thumb.webp',
        variants: {
          thumbnail: '/media/studio/speaker/thumb.webp',
          desktop: '/media/studio/speaker/desktop.webp',
          webp: '/media/studio/speaker/desktop.webp',
          hlsMaster: '/media/studio/speaker/hls/master.m3u8',
        },
        altText: 'M-04 Reference Monitor architectural showcase stream',
        mimeType: 'application/vnd.apple.mpegurl',
        width: 960,
        height: 720,
        durationSeconds: '6.00',
        isPrimary: false,
      },
      {
        type: 'IMAGE' as const,
        originalUrl: '/media/studio/hero/desktop.webp',
        thumbnailUrl: '/media/studio/hero/thumb.webp',
        variants: {
          thumbnail: '/media/studio/hero/thumb.webp',
          mobile: '/media/studio/hero/mobile.webp',
          tablet: '/media/studio/hero/tablet.webp',
          desktop: '/media/studio/hero/desktop.webp',
          webp: '/media/studio/hero/desktop.webp',
          avif: '/media/studio/hero/desktop.avif',
        },
        altText: 'M-04 Reference Monitor installed inside a minimalist daylight gallery',
        mimeType: 'image/webp',
        width: 1600,
        height: 900,
        isPrimary: false,
      },
    ],
  },
  {
    slug: 'l-02-cantilever-lamp',
    sku: 'KN-LGT-002',
    title: 'L-02 Cantilever Lamp',
    subtitle: 'Counterbalanced LED task lamp in graphite anodized aluminum',
    description:
      'Dual-joint precision friction hinges glide effortlessly into position and hold without locking screws. High-CRI 97+ warm-dim optics cast a glare-free pool across drafting boards, desks, and reading tables.',
    priceCents: 44000,
    category: 'Lighting',
    tags: ['CRI 97+', 'Task Light', 'Anodized'],
    stock: 32,
    isPublished: true,
    isFeatured: true,
    specs: {
      ColorTemp: '2700 K – 4000 K tunable',
      CRI: '97+ Ra',
      Brightness: '850 lumens stepless',
      Reach: '740 mm articulated span',
      Material: 'Anodized graphite & stainless steel',
      Power: '14 W USB-C PD braided lead',
    },
    media: [
      {
        type: 'IMAGE' as const,
        originalUrl: '/media/studio/lamp/desktop.webp',
        thumbnailUrl: '/media/studio/lamp/thumb.webp',
        variants: {
          thumbnail: '/media/studio/lamp/thumb.webp',
          mobile: '/media/studio/lamp/mobile.webp',
          tablet: '/media/studio/lamp/tablet.webp',
          desktop: '/media/studio/lamp/desktop.webp',
          webp: '/media/studio/lamp/desktop.webp',
          avif: '/media/studio/lamp/desktop.avif',
        },
        altText: 'L-02 Cantilever Lamp in matte graphite casting warm task lighting on travertine',
        mimeType: 'image/webp',
        width: 1600,
        height: 1200,
        isPrimary: true,
      },
      {
        type: 'VIDEO' as const,
        originalUrl: '/media/studio/lamp/showcase.mp4',
        hlsUrl: '/media/studio/lamp/hls/master.m3u8',
        coverUrl: '/media/studio/lamp/desktop.webp',
        thumbnailUrl: '/media/studio/lamp/thumb.webp',
        variants: {
          thumbnail: '/media/studio/lamp/thumb.webp',
          desktop: '/media/studio/lamp/desktop.webp',
          webp: '/media/studio/lamp/desktop.webp',
          hlsMaster: '/media/studio/lamp/hls/master.m3u8',
        },
        altText: 'L-02 Cantilever Lamp articulated beam showcase reel',
        mimeType: 'application/vnd.apple.mpegurl',
        width: 960,
        height: 720,
        durationSeconds: '6.00',
        isPrimary: false,
      },
    ],
  },
  {
    slug: 't-65-machined-keyboard',
    sku: 'KN-DSK-065',
    title: 'T-65 Machined Keyboard',
    subtitle: 'Gasket-mounted 65% mechanical keyboard in solid silver aluminum',
    description:
      'Milled from a solid billet of 6063 aluminum with a crisp 6.5-degree typing angle and concealed brass acoustic weight. Hot-swappable sockets and factory-lubed tactile switches deliver muted precision on every keystroke.',
    priceCents: 31500,
    category: 'Deskware',
    tags: ['65% Layout', 'Hot-Swap', 'CNC Billet'],
    stock: 41,
    isPublished: true,
    isFeatured: false,
    specs: {
      Layout: '65% ANSI (67 keys)',
      Mount: 'Silicone gasket isolation',
      Keycaps: 'Dye-sub thick PBT matte slate',
      Switches: 'Lubed tactile 55g',
      Interface: 'USB-C & Bluetooth 5.3',
      Weight: '1.68 kg',
    },
    media: [
      {
        type: 'IMAGE' as const,
        originalUrl: '/media/studio/keyboard/desktop.webp',
        thumbnailUrl: '/media/studio/keyboard/thumb.webp',
        variants: {
          thumbnail: '/media/studio/keyboard/thumb.webp',
          mobile: '/media/studio/keyboard/mobile.webp',
          tablet: '/media/studio/keyboard/tablet.webp',
          desktop: '/media/studio/keyboard/desktop.webp',
          webp: '/media/studio/keyboard/desktop.webp',
          avif: '/media/studio/keyboard/desktop.avif',
        },
        altText: 'T-65 Machined Keyboard in natural silver aluminum with slate keycaps and amber escape key',
        mimeType: 'image/webp',
        width: 1600,
        height: 1200,
        isPrimary: true,
      },
      {
        type: 'VIDEO' as const,
        originalUrl: '/media/studio/keyboard/showcase.mp4',
        hlsUrl: '/media/studio/keyboard/hls/master.m3u8',
        coverUrl: '/media/studio/keyboard/desktop.webp',
        thumbnailUrl: '/media/studio/keyboard/thumb.webp',
        variants: {
          thumbnail: '/media/studio/keyboard/thumb.webp',
          desktop: '/media/studio/keyboard/desktop.webp',
          webp: '/media/studio/keyboard/desktop.webp',
          hlsMaster: '/media/studio/keyboard/hls/master.m3u8',
        },
        altText: 'T-65 Machined Keyboard chamfered profile video reel',
        mimeType: 'application/vnd.apple.mpegurl',
        width: 960,
        height: 720,
        durationSeconds: '6.00',
        isPrimary: false,
      },
    ],
  },
  {
    slug: 'c-09-pourover-set',
    sku: 'KN-LVG-009',
    title: 'C-09 Pour-Over Set',
    subtitle: 'Matte obsidian gooseneck kettle & double-wall ceramic carafe',
    description:
      'Calibrated PID temperature control keeps water steady to within half a degree Celsius while a counterbalanced walnut handle delivers steady laminar flow. Paired with a matching thermal stoneware carafe.',
    priceCents: 24500,
    category: 'Living',
    tags: ['PID Control', 'Walnut', 'Stoneware'],
    stock: 29,
    isPublished: true,
    isFeatured: false,
    specs: {
      Capacity: '900 ml kettle / 600 ml carafe',
      Control: '40 °C – 100 °C PID dial',
      Body: '304 stainless, matte obsidian coat',
      Handle: 'Solid turned American walnut',
      HoldMode: '60 min precision hold',
      Power: '1200 W rapid boil',
    },
    media: [
      {
        type: 'IMAGE' as const,
        originalUrl: '/media/studio/kettle/desktop.webp',
        thumbnailUrl: '/media/studio/kettle/thumb.webp',
        variants: {
          thumbnail: '/media/studio/kettle/thumb.webp',
          mobile: '/media/studio/kettle/mobile.webp',
          tablet: '/media/studio/kettle/tablet.webp',
          desktop: '/media/studio/kettle/desktop.webp',
          webp: '/media/studio/kettle/desktop.webp',
          avif: '/media/studio/kettle/desktop.avif',
        },
        altText: 'C-09 Pour-Over Set matte black gooseneck kettle and ceramic carafe on limestone',
        mimeType: 'image/webp',
        width: 1600,
        height: 1200,
        isPrimary: true,
      },
      {
        type: 'VIDEO' as const,
        originalUrl: '/media/studio/kettle/showcase.mp4',
        hlsUrl: '/media/studio/kettle/hls/master.m3u8',
        coverUrl: '/media/studio/kettle/desktop.webp',
        thumbnailUrl: '/media/studio/kettle/thumb.webp',
        variants: {
          thumbnail: '/media/studio/kettle/thumb.webp',
          desktop: '/media/studio/kettle/desktop.webp',
          webp: '/media/studio/kettle/desktop.webp',
          hlsMaster: '/media/studio/kettle/hls/master.m3u8',
        },
        altText: 'C-09 Pour-Over Set surface finish showcase stream',
        mimeType: 'application/vnd.apple.mpegurl',
        width: 960,
        height: 720,
        durationSeconds: '6.00',
        isPrimary: false,
      },
    ],
  },
];

export async function ensureSeedCatalog() {
  for (const item of SEED_PRODUCTS) {
    const existing = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, item.slug))
      .limit(1);

    if (existing.length > 0) continue;

    const [created] = await db
      .insert(products)
      .values({
        slug: item.slug,
        sku: item.sku,
        title: item.title,
        subtitle: item.subtitle,
        description: item.description,
        priceCents: item.priceCents,
        category: item.category,
        tags: item.tags,
        stock: item.stock,
        isPublished: item.isPublished,
        isFeatured: item.isFeatured,
        specs: item.specs,
        merchantId: null,
      })
      .returning();

    await db.insert(mediaAssets).values(
      item.media.map((m, idx) => ({
        productId: created.id,
        type: m.type,
        status: 'READY' as const,
        originalUrl: m.originalUrl,
        hlsUrl: m.type === 'VIDEO' ? m.hlsUrl : null,
        coverUrl: m.type === 'VIDEO' ? m.coverUrl : null,
        thumbnailUrl: m.thumbnailUrl,
        variants: m.variants,
        altText: m.altText,
        mimeType: m.mimeType,
        width: m.width,
        height: m.height,
        durationSeconds: m.type === 'VIDEO' ? m.durationSeconds : null,
        sortOrder: idx,
        isPrimary: m.isPrimary,
      })),
    );
  }
}

import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import multer from 'multer';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import { mediaAssets, products } from './src/db/schema.ts';
import {
  clearAddressForUser,
  createMediaAssetRecord,
  createOrderFromItems,
  createProductRecord,
  deleteProductRecord,
  getCartForUser,
  getProductByIdOrSlug,
  getSavedAddressForUser,
  listOrders,
  listProducts,
  reorderMediaAssets,
  saveAddressForUser,
  setCartItemQuantity,
  updateProductRecord,
  upsertCartItem,
  upsertUserFromAuth,
} from './src/db/queries.ts';
import { ensureSeedCatalog } from './src/db/seed.ts';
import {
  ensureDir,
  MEDIA_ROOT,
  processUploadedImage,
  processUploadedVideo,
  resolveSafeMediaPath,
  UPLOADS_ROOT,
} from './src/lib/media-processor.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';

const PORT = 3000;
const app = express();
const isProd = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Security headers suitable for iFrame preview environment
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Serve processed images (WebP/AVIF) and adaptive HLS streams (.m3u8 / .ts)
app.use(
  '/media',
  express.static(MEDIA_ROOT, {
    maxAge: isProd ? '30d' : '1h',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.m3u8')) {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        res.setHeader('Cache-Control', 'public, max-age=300');
      } else if (filePath.endsWith('.ts')) {
        res.setHeader('Content-Type', 'video/MP2T');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      } else if (filePath.endsWith('.avif')) {
        res.setHeader('Content-Type', 'image/avif');
      } else if (filePath.endsWith('.webp')) {
        res.setHeader('Content-Type', 'image/webp');
      }
    },
  }),
);

// Multer setup with strict MIME validation and size limit
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v']);

const upload = multer({
  storage: multer.diskStorage({
    destination: async (_req, _file, cb) => {
      const tmpDir = path.join(os.tmpdir(), 'kano-media-uploads');
      try {
        await ensureDir(tmpDir);
        cb(null, tmpDir);
      } catch (err) {
        cb(err as Error, tmpDir);
      }
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  limits: {
    fileSize: 80 * 1024 * 1024, // 80 MB max
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_TYPES.has(file.mimetype) || ALLOWED_VIDEO_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file format. Upload JPG, PNG, WebP, MP4, MOV, or WebM.'));
    }
  },
});

const productCreateSchema = z.object({
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(200).optional().default(''),
  description: z.string().trim().min(4).max(3000),
  priceCents: z.number().int().min(100).max(50000000),
  sku: z.string().trim().min(2).max(48),
  category: z.string().trim().min(2).max(48),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).optional().default([]),
  stock: z.number().int().min(0).max(100000).optional().default(0),
  isPublished: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
  specs: z.record(z.string(), z.string()).optional().default({}),
});

const productUpdateSchema = productCreateSchema.partial();

const orderCreateSchema = z.object({
  customerEmail: z.string().trim().email(),
  customerName: z.string().trim().min(2).max(120),
  shippingAddress: z.string().trim().min(4).max(240),
  shippingCity: z.string().trim().min(2).max(100),
  shippingPostal: z.string().trim().min(2).max(30),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1)
    .max(50),
});

let seedDone = false;
async function ensureSeededOnce() {
  if (seedDone) return;
  try {
    await ensureSeedCatalog();
    seedDone = true;
  } catch (err) {
    console.error('Lazy catalog seed check failed:', err);
  }
}

async function getAuthorizedDbUser(req: AuthRequest) {
  const user = req.user!;
  return await upsertUserFromAuth({
    uid: user.uid,
    email: user.email ?? '',
    displayName: user.name ?? null,
    photoUrl: user.picture ?? null,
  });
}

async function canManageProduct(dbUser: { id: number; role: string }, productId: number) {
  if (dbUser.role === 'ADMIN') return true;
  const rows = await db
    .select({ merchantId: products.merchantId })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);
  if (rows.length === 0) return false;
  return rows[0].merchantId === dbUser.id;
}

// ---------------------------------------------------------------------------
// Public Storefront Endpoints
// ---------------------------------------------------------------------------
app.get('/api/products', async (req, res) => {
  try {
    await ensureSeededOnce();
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : undefined;
    const featuredOnly = req.query.featured === 'true';

    const list = await listProducts({ category, search, featuredOnly, sort });
    res.json({ products: list });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load products.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/products/:idOrSlug', async (req, res) => {
  try {
    await ensureSeededOnce();
    const product = await getProductByIdOrSlug(String(req.params.idOrSlug));
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load product.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/orders', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = orderCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all shipping and item fields.' });
      return;
    }

    let userId: number | null = null;
    if (req.user) {
      const dbUser = await getAuthorizedDbUser(req);
      userId = dbUser.id;
    }

    const order = await createOrderFromItems({
      userId,
      ...parsed.data,
    });
    res.status(201).json({ order });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create order.';
    res.status(500).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// Reverse Geocoding Proxy (Google Maps Geocoding API)
// Keeps API key server-side and avoids browser CORS restrictions.
// ---------------------------------------------------------------------------
const reverseGeocodeSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
});

interface GeocodeComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

function pickComponent(components: GeocodeComponent[], ...types: string[]): GeocodeComponent | null {
  for (const t of types) {
    const match = components.find((c) => c.types.includes(t));
    if (match) return match;
  }
  return null;
}

app.post('/api/geocode/reverse', async (req, res) => {
  const parsed = reverseGeocodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
    return;
  }

  const apiKey = (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_DEMO_KEY ||
    ''
  ).trim();

  if (!apiKey) {
    res.status(503).json({
      code: 'KEY_MISSING',
      error:
        'Geocoding key is not configured yet. Set VITE_GOOGLE_MAPS_DEMO_KEY in Settings → Secrets, or enter your shipping address manually below.',
    });
    return;
  }

  try {
    const { latitude, longitude } = parsed.data;
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('latlng', `${latitude},${longitude}`);
    url.searchParams.set('language', 'en');
    url.searchParams.set('key', apiKey);

    const apiRes = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (apiRes.status === 429) {
      res.status(429).json({
        code: 'OVER_QUERY_LIMIT',
        error: 'Geocoding demo quota reached. Please enter your shipping address manually below.',
      });
      return;
    }

    const payload = (await apiRes.json()) as {
      status?: string;
      error_message?: string;
      results?: Array<{
        formatted_address?: string;
        place_id?: string;
        address_components?: GeocodeComponent[];
      }>;
    };

    if (payload.status === 'OVER_QUERY_LIMIT') {
      res.status(429).json({
        code: 'OVER_QUERY_LIMIT',
        error: 'Geocoding quota limit exceeded (OVER_QUERY_LIMIT). Enter your shipping address manually below.',
      });
      return;
    }

    if (payload.status === 'REQUEST_DENIED') {
      res.status(502).json({
        code: 'REQUEST_DENIED',
        error: 'Geocoding request was denied for this API key (REQUEST_DENIED). Please enter your address manually below.',
      });
      return;
    }

    if (payload.status === 'ZERO_RESULTS' || !payload.results || payload.results.length === 0) {
      res.status(404).json({
        code: 'ZERO_RESULTS',
        error: 'No street address found for those coordinates. Please enter your address manually.',
      });
      return;
    }

    if (payload.status && payload.status !== 'OK') {
      res.status(502).json({
        code: payload.status,
        error: 'Unable to resolve coordinates right now. Please enter your shipping address manually.',
      });
      return;
    }

    const best = payload.results[0];
    const comps = best.address_components ?? [];

    const streetNumber = pickComponent(comps, 'street_number')?.long_name ?? '';
    const route = pickComponent(comps, 'route')?.long_name ?? '';
    const sublocality =
      pickComponent(comps, 'sublocality_level_1', 'sublocality', 'neighborhood')?.long_name ?? '';
    const cityComp = pickComponent(
      comps,
      'locality',
      'postal_town',
      'administrative_area_level_2',
    );
    const stateComp = pickComponent(comps, 'administrative_area_level_1');
    const postalComp = pickComponent(comps, 'postal_code');
    const countryComp = pickComponent(comps, 'country');

    const streetParts = [streetNumber, route].filter(Boolean).join(' ');
    const street =
      streetParts || sublocality || best.formatted_address?.split(',')[0]?.trim() || '';

    res.json({
      address: {
        street,
        city: cityComp?.long_name ?? '',
        state: stateComp?.short_name ?? stateComp?.long_name ?? '',
        postalCode: postalComp?.long_name ?? '',
        country: countryComp?.long_name ?? '',
        formattedAddress: best.formatted_address ?? '',
        placeId: best.place_id ?? null,
        source: 'geolocation',
        latitude,
        longitude,
      },
    });
  } catch (err) {
    console.error('Reverse geocoding proxy error:', err);
    res.status(502).json({
      code: 'UPSTREAM_ERROR',
      error: 'Unable to reach Google Geocoding service. Please enter your shipping address manually.',
    });
  }
});

// ---------------------------------------------------------------------------
// Authenticated User & Cart Endpoints
// ---------------------------------------------------------------------------
app.get('/api/address', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getAuthorizedDbUser(req);
    const address = await getSavedAddressForUser(dbUser.id);
    res.json({ address });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load saved address.';
    res.status(500).json({ error: message });
  }
});

const savedAddressSchema = z.object({
  street: z.string().trim().min(2).max(240),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().max(100).optional().default(''),
  postalCode: z.string().trim().min(2).max(30),
  formattedAddress: z.string().trim().max(360).optional(),
  latitude: z.number().finite().min(-90).max(90).nullable().optional(),
  longitude: z.number().finite().min(-180).max(180).nullable().optional(),
});

app.put('/api/address', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = savedAddressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid street address, city, and PIN/ZIP code.' });
      return;
    }
    const dbUser = await getAuthorizedDbUser(req);
    const formatted =
      parsed.data.formattedAddress && parsed.data.formattedAddress.length > 0
        ? parsed.data.formattedAddress
        : [parsed.data.street, parsed.data.city, parsed.data.state, parsed.data.postalCode]
            .filter(Boolean)
            .join(', ');

    const address = await saveAddressForUser(dbUser.id, {
      ...parsed.data,
      formattedAddress: formatted,
    });
    res.json({ address });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save shipping address.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/address', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getAuthorizedDbUser(req);
    await clearAddressForUser(dbUser.id);
    res.json({ cleared: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to clear saved address.';
    res.status(500).json({ error: message });
  }
});
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getAuthorizedDbUser(req);
    res.json({ user: dbUser });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load account.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getAuthorizedDbUser(req);
    const items = await getCartForUser(dbUser.id);
    res.json({ items });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load bag.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/cart/items', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(20).optional().default(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cart item payload.' });
      return;
    }
    const dbUser = await getAuthorizedDbUser(req);
    const items = await upsertCartItem(dbUser.id, parsed.data.productId, parsed.data.quantity);
    res.json({ items });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to add item.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/cart/items/:productId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.productId);
    const parsed = z.object({ quantity: z.number().int().min(0).max(20) }).safeParse(req.body);
    if (!Number.isInteger(productId) || productId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid quantity update.' });
      return;
    }
    const dbUser = await getAuthorizedDbUser(req);
    const items = await setCartItemQuantity(dbUser.id, productId, parsed.data.quantity);
    res.json({ items });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update bag.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/orders/mine', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getAuthorizedDbUser(req);
    const rows = await listOrders(dbUser.id);
    res.json({ orders: rows });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load orders.';
    res.status(500).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// Authenticated Merchant Dashboard & Media Pipeline Endpoints
// ---------------------------------------------------------------------------
app.get('/api/merchant/products', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnce();
    const dbUser = await getAuthorizedDbUser(req);
    const list = await listProducts({
      includeUnpublished: true,
      merchantId: dbUser.role === 'ADMIN' ? undefined : dbUser.id,
      sort: 'newest',
    });
    res.json({ products: list, role: dbUser.role });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load merchant catalog.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/merchant/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getAuthorizedDbUser(req);
    const rows = await listOrders(dbUser.role === 'ADMIN' ? undefined : dbUser.id);
    res.json({ orders: rows });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load orders.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/products', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = productCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide valid product fields.' });
      return;
    }
    const dbUser = await getAuthorizedDbUser(req);
    const created = await createProductRecord({
      ...parsed.data,
      merchantId: dbUser.id,
    });
    res.status(201).json({ product: created });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create product.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const parsed = productUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product update payload.' });
      return;
    }
    const dbUser = await getAuthorizedDbUser(req);
    const allowed = await canManageProduct(dbUser, productId);
    if (!allowed) {
      res.status(403).json({ error: 'You do not have permission to edit this product.' });
      return;
    }
    const updated = await updateProductRecord(productId, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to update product.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const dbUser = await getAuthorizedDbUser(req);
    const allowed = await canManageProduct(dbUser, productId);
    if (!allowed) {
      res.status(403).json({ error: 'You do not have permission to delete this product.' });
      return;
    }
    const { deleted, assets } = await deleteProductRecord(productId);
    if (!deleted) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    for (const asset of assets) {
      const safePath = resolveSafeMediaPath(asset.originalUrl);
      if (safePath) {
        const assetFolder = path.dirname(safePath);
        if (assetFolder.startsWith(UPLOADS_ROOT + path.sep)) {
          await fs.rm(assetFolder, { recursive: true, force: true }).catch(() => {});
        }
      }
    }

    res.json({ deletedId: productId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to delete product.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/media/upload', requireAuth, (req: AuthRequest, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || 'Invalid media upload.' });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No media file attached.' });
      return;
    }

    try {
      const productId = Number(req.body.productId);
      const altText =
        typeof req.body.altText === 'string' && req.body.altText.trim().length > 0
          ? req.body.altText.trim().slice(0, 200)
          : path.parse(file.originalname).name.slice(0, 120);

      if (!Number.isInteger(productId) || productId <= 0) {
        res.status(400).json({ error: 'Valid productId is required.' });
        return;
      }

      const dbUser = await getAuthorizedDbUser(req);
      const allowed = await canManageProduct(dbUser, productId);
      if (!allowed) {
        res.status(403).json({ error: 'You do not have permission to upload to this product.' });
        return;
      }

      if (ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
        const buffer = await fs.readFile(file.path);
        const processed = await processUploadedImage(buffer, file.mimetype);
        const asset = await createMediaAssetRecord({
          productId,
          type: 'IMAGE',
          status: 'READY',
          originalUrl: processed.originalUrl,
          thumbnailUrl: processed.thumbnailUrl,
          variants: processed.variants,
          altText,
          mimeType: processed.mimeType,
          fileSizeBytes: processed.fileSizeBytes,
          width: processed.width,
          height: processed.height,
        });
        res.status(201).json({ asset });
      } else if (ALLOWED_VIDEO_TYPES.has(file.mimetype)) {
        const ext = path.extname(file.originalname) || '.mp4';
        const processed = await processUploadedVideo(file.path, ext, file.size);
        const asset = await createMediaAssetRecord({
          productId,
          type: 'VIDEO',
          status: 'READY',
          originalUrl: processed.originalUrl,
          hlsUrl: processed.hlsUrl,
          coverUrl: processed.coverUrl,
          thumbnailUrl: processed.thumbnailUrl,
          variants: processed.variants,
          altText,
          mimeType: processed.mimeType,
          fileSizeBytes: processed.fileSizeBytes,
          width: processed.width,
          height: processed.height,
          durationSeconds: processed.durationSeconds,
        });
        res.status(201).json({ asset });
      } else {
        res.status(400).json({ error: 'Unsupported media file type.' });
      }
    } catch (err) {
      console.error('Media processing error:', err);
      const message = err instanceof Error ? err.message : 'Media processing failed.';
      res.status(500).json({ error: message });
    } finally {
      await fs.unlink(file.path).catch(() => {});
    }
  });
});

app.patch('/api/media/reorder', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z
      .object({
        productId: z.number().int().positive(),
        orderedIds: z.array(z.number().int().positive()).min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reorder payload.' });
      return;
    }
    const dbUser = await getAuthorizedDbUser(req);
    const allowed = await canManageProduct(dbUser, parsed.data.productId);
    if (!allowed) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }
    const assets = await reorderMediaAssets(parsed.data.productId, parsed.data.orderedIds);
    res.json({ mediaAssets: assets });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to reorder media.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/media/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const assetId = Number(req.params.id);
    const parsed = z
      .object({
        altText: z.string().trim().max(240).optional(),
        isPrimary: z.boolean().optional(),
        coverUrl: z.string().trim().max(400).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(assetId) || assetId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid media update payload.' });
      return;
    }

    if (
      parsed.data.coverUrl &&
      !parsed.data.coverUrl.startsWith('/media/') &&
      !parsed.data.coverUrl.startsWith('/src/assets/')
    ) {
      res.status(400).json({ error: 'Cover image URL must reference a valid platform asset.' });
      return;
    }

    const existingRows = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.id, assetId))
      .limit(1);
    if (existingRows.length === 0) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }

    const dbUser = await getAuthorizedDbUser(req);
    const allowed = await canManageProduct(dbUser, existingRows[0].productId);
    if (!allowed) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }

    if (parsed.data.isPrimary) {
      await db
        .update(mediaAssets)
        .set({ isPrimary: false })
        .where(eq(mediaAssets.productId, existingRows[0].productId));
    }

    const [updated] = await db
      .update(mediaAssets)
      .set({
        altText: parsed.data.altText ?? existingRows[0].altText,
        isPrimary: parsed.data.isPrimary ?? existingRows[0].isPrimary,
        coverUrl: parsed.data.coverUrl ?? existingRows[0].coverUrl,
      })
      .where(eq(mediaAssets.id, assetId))
      .returning();

    res.json({ asset: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to update media asset.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/media/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const assetId = Number(req.params.id);
    if (!Number.isInteger(assetId) || assetId <= 0) {
      res.status(400).json({ error: 'Invalid media asset ID.' });
      return;
    }
    const existingRows = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.id, assetId))
      .limit(1);
    if (existingRows.length === 0) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    const asset = existingRows[0];
    const dbUser = await getAuthorizedDbUser(req);
    const allowed = await canManageProduct(dbUser, asset.productId);
    if (!allowed) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }

    await db.delete(mediaAssets).where(eq(mediaAssets.id, assetId));

    const safePath = resolveSafeMediaPath(asset.originalUrl);
    if (safePath) {
      const folder = path.dirname(safePath);
      if (folder.startsWith(UPLOADS_ROOT + path.sep)) {
        await fs.rm(folder, { recursive: true, force: true }).catch(() => {});
      }
    }

    res.json({ deletedId: assetId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to delete media asset.';
    res.status(500).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// Vite Dev Middleware / Static Production Assets
// ---------------------------------------------------------------------------
async function startServer() {
  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    const disableHmrWsPlugin = {
      name: 'disable-hmr-client-ws',
      enforce: 'post' as const,
      transform(code: string, id: string) {
        if (id.includes('vite/dist/client/client.mjs') || id.endsWith('/@vite/client')) {
          const next = code
            .replace(
              'await wsTransport.connect(handlers);',
              'return; /* HMR WebSocket disabled in middleware mode */'
            )
            .replace(
              'await wsTransport.disconnect();',
              '/* HMR WebSocket disabled */'
            )
            .replace(
              'wsTransport.send(data);',
              '/* HMR WebSocket disabled */'
            );
          if (next !== code) {
            return { code: next, map: null };
          }
        }
        return null;
      },
    };
    const vite = await createViteServer({
      plugins: [disableHmrWsPlugin],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kano Media-First Storefront listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

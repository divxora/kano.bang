import { and, asc, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { db } from './index.ts';
import {
  cartItems,
  mediaAssets,
  orderItems,
  orders,
  products,
  users,
  type MediaVariantSet,
} from './schema.ts';

const INITIAL_ADMIN_EMAIL = 'kyadav3096@gmail.com';

export async function upsertUserFromAuth(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  photoUrl?: string | null;
}) {
  try {
    const normalizedEmail = params.email.trim().toLowerCase();
    const defaultRole = normalizedEmail === INITIAL_ADMIN_EMAIL ? 'ADMIN' : 'MERCHANT';

    const existing = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (existing.length > 0) {
      const updated = await db
        .update(users)
        .set({
          email: params.email,
          displayName: params.displayName ?? existing[0].displayName,
          photoUrl: params.photoUrl ?? existing[0].photoUrl,
          role: normalizedEmail === INITIAL_ADMIN_EMAIL ? 'ADMIN' : existing[0].role,
          updatedAt: new Date(),
        })
        .where(eq(users.uid, params.uid))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        displayName: params.displayName ?? null,
        photoUrl: params.photoUrl ?? null,
        role: defaultRole,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: params.email,
          displayName: params.displayName ?? null,
          photoUrl: params.photoUrl ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to synchronize user account.', { cause: error });
  }
}

export async function listProducts(filters?: {
  category?: string;
  search?: string;
  featuredOnly?: boolean;
  includeUnpublished?: boolean;
  merchantId?: number;
  sort?: string;
}) {
  try {
    const conditions = [];
    if (!filters?.includeUnpublished) {
      conditions.push(eq(products.isPublished, true));
    }
    if (filters?.category && filters.category !== 'All') {
      conditions.push(eq(products.category, filters.category));
    }
    if (filters?.featuredOnly) {
      conditions.push(eq(products.isFeatured, true));
    }
    if (filters?.merchantId) {
      conditions.push(eq(products.merchantId, filters.merchantId));
    }
    if (filters?.search && filters.search.trim().length > 0) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(products.title, q),
          ilike(products.subtitle, q),
          ilike(products.category, q),
          ilike(products.sku, q),
        ),
      );
    }

    const orderByClause =
      filters?.sort === 'price_asc'
        ? asc(products.priceCents)
        : filters?.sort === 'price_desc'
          ? desc(products.priceCents)
          : filters?.sort === 'newest'
            ? desc(products.createdAt)
            : desc(products.isFeatured);

    const productRows = await db
      .select()
      .from(products)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(orderByClause, desc(products.id));

    if (productRows.length === 0) return [];

    const ids = productRows.map((p) => p.id);
    const assetRows = await db
      .select()
      .from(mediaAssets)
      .where(inArray(mediaAssets.productId, ids))
      .orderBy(asc(mediaAssets.sortOrder), asc(mediaAssets.id));

    const mediaByProduct = new Map<number, typeof assetRows>();
    for (const asset of assetRows) {
      const existing = mediaByProduct.get(asset.productId) ?? [];
      existing.push(asset);
      mediaByProduct.set(asset.productId, existing);
    }

    return productRows.map((p) => ({
      ...p,
      mediaAssets: mediaByProduct.get(p.id) ?? [],
    }));
  } catch (error) {
    console.error('Failed to list products:', error);
    throw new Error('Unable to load products.', { cause: error });
  }
}

export async function getProductByIdOrSlug(idOrSlug: string) {
  try {
    const isNumeric = /^\d+$/.test(idOrSlug);
    const rows = await db
      .select()
      .from(products)
      .where(isNumeric ? eq(products.id, Number(idOrSlug)) : eq(products.slug, idOrSlug))
      .limit(1);

    if (rows.length === 0) return null;
    const product = rows[0];
    const assets = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.productId, product.id))
      .orderBy(asc(mediaAssets.sortOrder), asc(mediaAssets.id));

    return {
      ...product,
      mediaAssets: assets,
    };
  } catch (error) {
    console.error('Failed to fetch product detail:', error);
    throw new Error('Unable to load product details.', { cause: error });
  }
}

export async function createProductRecord(input: {
  title: string;
  subtitle: string;
  description: string;
  priceCents: number;
  sku: string;
  category: string;
  tags: string[];
  stock: number;
  isPublished: boolean;
  isFeatured: boolean;
  specs: Record<string, string>;
  merchantId: number;
}) {
  try {
    const baseSlug = input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 48);
    const slug = `${baseSlug || 'product'}-${Date.now().toString(36).slice(-4)}`;

    const inserted = await db
      .insert(products)
      .values({
        slug,
        sku: input.sku,
        title: input.title,
        subtitle: input.subtitle,
        description: input.description,
        priceCents: input.priceCents,
        category: input.category,
        tags: input.tags,
        stock: input.stock,
        isPublished: input.isPublished,
        isFeatured: input.isFeatured,
        specs: input.specs,
        merchantId: input.merchantId,
      })
      .returning();

    return { ...inserted[0], mediaAssets: [] };
  } catch (error) {
    console.error('Failed to create product:', error);
    throw new Error('Unable to create product. Please check that the SKU is unique.', {
      cause: error,
    });
  }
}

export async function updateProductRecord(
  productId: number,
  input: Partial<{
    title: string;
    subtitle: string;
    description: string;
    priceCents: number;
    sku: string;
    category: string;
    tags: string[];
    stock: number;
    isPublished: boolean;
    isFeatured: boolean;
    specs: Record<string, string>;
  }>,
) {
  try {
    const updated = await db
      .update(products)
      .set({
        ...input,
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId))
      .returning();
    if (updated.length === 0) return null;

    const assets = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.productId, productId))
      .orderBy(asc(mediaAssets.sortOrder), asc(mediaAssets.id));

    return { ...updated[0], mediaAssets: assets };
  } catch (error) {
    console.error('Failed to update product:', error);
    throw new Error('Unable to update product details.', { cause: error });
  }
}

export async function deleteProductRecord(productId: number) {
  try {
    const assets = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.productId, productId));
    const deleted = await db.delete(products).where(eq(products.id, productId)).returning();
    return { deleted: deleted[0] ?? null, assets };
  } catch (error) {
    console.error('Failed to delete product:', error);
    throw new Error('Unable to delete product.', { cause: error });
  }
}

export async function createMediaAssetRecord(input: {
  productId: number;
  type: 'IMAGE' | 'VIDEO';
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
  originalUrl: string;
  hlsUrl?: string | null;
  coverUrl?: string | null;
  thumbnailUrl?: string | null;
  variants: MediaVariantSet;
  altText: string;
  mimeType: string;
  fileSizeBytes?: number | null;
  width?: number | null;
  height?: number | null;
  durationSeconds?: string | null;
  isPrimary?: boolean;
}) {
  try {
    const existing = await db
      .select({ id: mediaAssets.id, sortOrder: mediaAssets.sortOrder })
      .from(mediaAssets)
      .where(eq(mediaAssets.productId, input.productId))
      .orderBy(desc(mediaAssets.sortOrder))
      .limit(1);

    const nextOrder = existing.length > 0 ? existing[0].sortOrder + 1 : 0;
    const shouldBePrimary = input.isPrimary ?? existing.length === 0;

    if (shouldBePrimary) {
      await db
        .update(mediaAssets)
        .set({ isPrimary: false })
        .where(eq(mediaAssets.productId, input.productId));
    }

    const inserted = await db
      .insert(mediaAssets)
      .values({
        productId: input.productId,
        type: input.type,
        status: input.status,
        originalUrl: input.originalUrl,
        hlsUrl: input.hlsUrl ?? null,
        coverUrl: input.coverUrl ?? null,
        thumbnailUrl: input.thumbnailUrl ?? null,
        variants: input.variants,
        altText: input.altText,
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes ?? null,
        width: input.width ?? null,
        height: input.height ?? null,
        durationSeconds: input.durationSeconds ?? null,
        sortOrder: nextOrder,
        isPrimary: shouldBePrimary,
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Failed to save media asset:', error);
    throw new Error('Unable to save uploaded media metadata.', { cause: error });
  }
}

export async function reorderMediaAssets(productId: number, orderedIds: number[]) {
  try {
    await db.transaction(async (tx) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await tx
          .update(mediaAssets)
          .set({ sortOrder: i })
          .where(and(eq(mediaAssets.id, orderedIds[i]), eq(mediaAssets.productId, productId)));
      }
    });

    return await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.productId, productId))
      .orderBy(asc(mediaAssets.sortOrder), asc(mediaAssets.id));
  } catch (error) {
    console.error('Failed to reorder media assets:', error);
    throw new Error('Unable to reorder media assets.', { cause: error });
  }
}

export async function getCartForUser(userId: number) {
  try {
    const rows = await db
      .select({
        cartItem: cartItems,
        product: products,
      })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .where(eq(cartItems.userId, userId))
      .orderBy(asc(cartItems.createdAt));

    if (rows.length === 0) return [];
    const productIds = rows.map((r) => r.product.id);
    const assets = await db
      .select()
      .from(mediaAssets)
      .where(inArray(mediaAssets.productId, productIds))
      .orderBy(asc(mediaAssets.sortOrder), asc(mediaAssets.id));

    const mediaByProduct = new Map<number, typeof assets>();
    for (const asset of assets) {
      const list = mediaByProduct.get(asset.productId) ?? [];
      list.push(asset);
      mediaByProduct.set(asset.productId, list);
    }

    return rows.map((r) => ({
      id: r.cartItem.id,
      productId: r.cartItem.productId,
      quantity: r.cartItem.quantity,
      product: {
        ...r.product,
        mediaAssets: mediaByProduct.get(r.product.id) ?? [],
      },
    }));
  } catch (error) {
    console.error('Failed to fetch cart:', error);
    throw new Error('Unable to load shopping bag.', { cause: error });
  }
}

export async function upsertCartItem(userId: number, productId: number, quantityDelta: number) {
  try {
    const existing = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.userId, userId), eq(cartItems.productId, productId)))
      .limit(1);

    if (existing.length > 0) {
      const nextQty = Math.min(20, existing[0].quantity + quantityDelta);
      if (nextQty <= 0) {
        await db.delete(cartItems).where(eq(cartItems.id, existing[0].id));
      } else {
        await db
          .update(cartItems)
          .set({ quantity: nextQty, updatedAt: new Date() })
          .where(eq(cartItems.id, existing[0].id));
      }
    } else if (quantityDelta > 0) {
      await db.insert(cartItems).values({
        userId,
        productId,
        quantity: Math.min(20, quantityDelta),
      });
    }

    return await getCartForUser(userId);
  } catch (error) {
    console.error('Failed to update cart item:', error);
    throw new Error('Unable to update shopping bag.', { cause: error });
  }
}

export async function setCartItemQuantity(userId: number, productId: number, quantity: number) {
  try {
    if (quantity <= 0) {
      await db
        .delete(cartItems)
        .where(and(eq(cartItems.userId, userId), eq(cartItems.productId, productId)));
    } else {
      await db
        .insert(cartItems)
        .values({ userId, productId, quantity: Math.min(20, quantity) })
        .onConflictDoUpdate({
          target: [cartItems.userId, cartItems.productId],
          set: { quantity: Math.min(20, quantity), updatedAt: new Date() },
        });
    }
    return await getCartForUser(userId);
  } catch (error) {
    console.error('Failed to set cart quantity:', error);
    throw new Error('Unable to update item quantity.', { cause: error });
  }
}

export async function createOrderFromItems(input: {
  userId: number | null;
  customerEmail: string;
  customerName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostal: string;
  items: Array<{ productId: number; quantity: number }>;
}) {
  try {
    return await db.transaction(async (tx) => {
      const ids = input.items.map((i) => i.productId);
      const dbProducts = await tx.select().from(products).where(inArray(products.id, ids));
      const productMap = new Map(dbProducts.map((p) => [p.id, p]));

      const assets = await tx
        .select()
        .from(mediaAssets)
        .where(inArray(mediaAssets.productId, ids))
        .orderBy(asc(mediaAssets.sortOrder), asc(mediaAssets.id));
      const thumbMap = new Map<number, string>();
      for (const a of assets) {
        if (!thumbMap.has(a.productId)) {
          thumbMap.set(a.productId, a.thumbnailUrl ?? a.coverUrl ?? a.originalUrl);
        }
      }

      let subtotalCents = 0;
      const verifiedLines: Array<{
        productId: number;
        productTitle: string;
        productSku: string;
        unitPriceCents: number;
        quantity: number;
        imageUrl: string | null;
      }> = [];

      for (const reqItem of input.items) {
        const prod = productMap.get(reqItem.productId);
        if (!prod) continue;
        const qty = Math.max(1, Math.min(20, Math.floor(reqItem.quantity)));
        subtotalCents += prod.priceCents * qty;
        verifiedLines.push({
          productId: prod.id,
          productTitle: prod.title,
          productSku: prod.sku,
          unitPriceCents: prod.priceCents,
          quantity: qty,
          imageUrl: thumbMap.get(prod.id) ?? null,
        });
      }

      if (verifiedLines.length === 0) {
        throw new Error('Order must contain at least one valid product.');
      }

      const shippingCents = subtotalCents >= 50000 ? 0 : 1800;
      const totalCents = subtotalCents + shippingCents;
      const orderNumber = `KN-${Date.now().toString(36).toUpperCase().slice(-6)}`;

      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId: input.userId,
          customerEmail: input.customerEmail,
          customerName: input.customerName,
          shippingAddress: input.shippingAddress,
          shippingCity: input.shippingCity,
          shippingPostal: input.shippingPostal,
          status: 'PAID',
          subtotalCents,
          shippingCents,
          totalCents,
        })
        .returning();

      const insertedItems = await tx
        .insert(orderItems)
        .values(
          verifiedLines.map((line) => ({
            orderId: order.id,
            ...line,
          })),
        )
        .returning();

      if (input.userId) {
        await tx.delete(cartItems).where(eq(cartItems.userId, input.userId));
      }

      return {
        ...order,
        items: insertedItems,
      };
    });
  } catch (error) {
    console.error('Failed to create order:', error);
    throw new Error('Unable to complete order right now.', { cause: error });
  }
}

export async function listOrders(userId?: number) {
  try {
    const orderRows = await db
      .select()
      .from(orders)
      .where(userId ? eq(orders.userId, userId) : undefined)
      .orderBy(desc(orders.createdAt));

    if (orderRows.length === 0) return [];
    const orderIds = orderRows.map((o) => o.id);
    const itemsRows = await db
      .select()
      .from(orderItems)
      .where(inArray(orderItems.orderId, orderIds));

    const itemsByOrder = new Map<number, typeof itemsRows>();
    for (const item of itemsRows) {
      const list = itemsByOrder.get(item.orderId) ?? [];
      list.push(item);
      itemsByOrder.set(item.orderId, list);
    }

    return orderRows.map((o) => ({
      ...o,
      items: itemsByOrder.get(o.id) ?? [],
    }));
  } catch (error) {
    console.error('Failed to list orders:', error);
    throw new Error('Unable to load orders.', { cause: error });
  }
}

const MAX_COORD_CACHE_MS = 30 * 24 * 60 * 60 * 1000;

export async function getSavedAddressForUser(userId: number) {
  try {
    const rows = await db
      .select({
        street: users.shippingStreet,
        city: users.shippingCity,
        state: users.shippingState,
        postalCode: users.shippingPostal,
        formattedAddress: users.shippingFormatted,
        lat: users.shippingLat,
        lng: users.shippingLng,
        updatedAt: users.shippingUpdatedAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (rows.length === 0) return null;
    const row = rows[0];
    if (!row.street && !row.city && !row.postalCode && !row.formattedAddress) {
      return null;
    }

    const isFreshCoords =
      row.updatedAt !== null && Date.now() - row.updatedAt.getTime() < MAX_COORD_CACHE_MS;

    return {
      street: row.street ?? '',
      city: row.city ?? '',
      state: row.state ?? '',
      postalCode: row.postalCode ?? '',
      formattedAddress:
        row.formattedAddress ??
        [row.street, row.city, row.state, row.postalCode].filter(Boolean).join(', '),
      source: isFreshCoords && row.lat !== null && row.lng !== null ? 'geolocation' : 'manual',
      latitude: isFreshCoords && row.lat !== null ? Number(row.lat) : null,
      longitude: isFreshCoords && row.lng !== null ? Number(row.lng) : null,
      updatedAt: row.updatedAt?.toISOString(),
    };
  } catch (error) {
    console.error('Failed to load saved address:', error);
    throw new Error('Unable to load saved address.', { cause: error });
  }
}

export async function saveAddressForUser(
  userId: number,
  input: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    formattedAddress: string;
    latitude?: number | null;
    longitude?: number | null;
  },
) {
  try {
    const now = new Date();
    const [updated] = await db
      .update(users)
      .set({
        shippingStreet: input.street,
        shippingCity: input.city,
        shippingState: input.state,
        shippingPostal: input.postalCode,
        shippingFormatted: input.formattedAddress,
        shippingLat:
          typeof input.latitude === 'number' && Number.isFinite(input.latitude)
            ? input.latitude.toFixed(7)
            : null,
        shippingLng:
          typeof input.longitude === 'number' && Number.isFinite(input.longitude)
            ? input.longitude.toFixed(7)
            : null,
        shippingUpdatedAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, userId))
      .returning();

    if (!updated) return null;
    return {
      street: updated.shippingStreet ?? '',
      city: updated.shippingCity ?? '',
      state: updated.shippingState ?? '',
      postalCode: updated.shippingPostal ?? '',
      formattedAddress: updated.shippingFormatted ?? '',
      source:
        updated.shippingLat !== null && updated.shippingLng !== null ? 'geolocation' : 'manual',
      latitude: updated.shippingLat !== null ? Number(updated.shippingLat) : null,
      longitude: updated.shippingLng !== null ? Number(updated.shippingLng) : null,
      updatedAt: updated.shippingUpdatedAt?.toISOString(),
    };
  } catch (error) {
    console.error('Failed to save address:', error);
    throw new Error('Unable to save shipping address.', { cause: error });
  }
}

export async function clearAddressForUser(userId: number) {
  try {
    await db
      .update(users)
      .set({
        shippingStreet: null,
        shippingCity: null,
        shippingState: null,
        shippingPostal: null,
        shippingFormatted: null,
        shippingLat: null,
        shippingLng: null,
        shippingUpdatedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  } catch (error) {
    console.error('Failed to clear saved address:', error);
    throw new Error('Unable to clear saved address.', { cause: error });
  }
}


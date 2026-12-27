import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', ['CUSTOMER', 'MERCHANT', 'ADMIN']);
export const mediaTypeEnum = pgEnum('media_type', ['IMAGE', 'VIDEO']);
export const mediaStatusEnum = pgEnum('media_status', ['PENDING', 'PROCESSING', 'READY', 'FAILED']);
export const orderStatusEnum = pgEnum('order_status', ['PENDING', 'PAID', 'FULFILLED', 'CANCELLED']);

export interface MediaVariantSet {
  thumbnail?: string;
  mobile?: string;
  tablet?: string;
  desktop?: string;
  webp?: string;
  avif?: string;
  hlsMaster?: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  role: userRoleEnum('role').notNull().default('CUSTOMER'),
  shippingStreet: text('shipping_street'),
  shippingCity: text('shipping_city'),
  shippingState: text('shipping_state'),
  shippingPostal: text('shipping_postal'),
  shippingFormatted: text('shipping_formatted'),
  shippingLat: numeric('shipping_lat', { precision: 10, scale: 7 }),
  shippingLng: numeric('shipping_lng', { precision: 10, scale: 7 }),
  shippingUpdatedAt: timestamp('shipping_updated_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    sku: text('sku').notNull().unique(),
    title: text('title').notNull(),
    subtitle: text('subtitle').notNull().default(''),
    description: text('description').notNull(),
    priceCents: integer('price_cents').notNull(),
    currency: text('currency').notNull().default('USD'),
    category: text('category').notNull(),
    tags: text('tags').array().notNull().default([]),
    stock: integer('stock').notNull().default(0),
    isPublished: boolean('is_published').notNull().default(true),
    isFeatured: boolean('is_featured').notNull().default(false),
    specs: jsonb('specs').$type<Record<string, string>>().notNull().default({}),
    merchantId: integer('merchant_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('products_category_idx').on(table.category),
    index('products_published_idx').on(table.isPublished),
  ],
);

export const mediaAssets = pgTable(
  'media_assets',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    type: mediaTypeEnum('type').notNull(),
    status: mediaStatusEnum('status').notNull().default('READY'),
    originalUrl: text('original_url').notNull(),
    hlsUrl: text('hls_url'),
    coverUrl: text('cover_url'),
    thumbnailUrl: text('thumbnail_url'),
    variants: jsonb('variants').$type<MediaVariantSet>().notNull().default({}),
    altText: text('alt_text').notNull().default(''),
    mimeType: text('mime_type').notNull().default('image/jpeg'),
    fileSizeBytes: integer('file_size_bytes'),
    width: integer('width'),
    height: integer('height'),
    durationSeconds: numeric('duration_seconds', { precision: 10, scale: 2 }),
    sortOrder: integer('sort_order').notNull().default(0),
    isPrimary: boolean('is_primary').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('media_assets_product_idx').on(table.productId),
    index('media_assets_order_idx').on(table.productId, table.sortOrder),
  ],
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    quantity: integer('quantity').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('cart_items_user_product_uidx').on(table.userId, table.productId),
  ],
);

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    customerEmail: text('customer_email').notNull(),
    customerName: text('customer_name').notNull(),
    shippingAddress: text('shipping_address').notNull(),
    shippingCity: text('shipping_city').notNull(),
    shippingPostal: text('shipping_postal').notNull(),
    status: orderStatusEnum('status').notNull().default('PAID'),
    subtotalCents: integer('subtotal_cents').notNull(),
    shippingCents: integer('shipping_cents').notNull().default(0),
    totalCents: integer('total_cents').notNull(),
    currency: text('currency').notNull().default('USD'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('orders_user_idx').on(table.userId)],
);

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  productTitle: text('product_title').notNull(),
  productSku: text('product_sku').notNull(),
  unitPriceCents: integer('unit_price_cents').notNull(),
  quantity: integer('quantity').notNull(),
  imageUrl: text('image_url'),
});

export const usersRelations = relations(users, ({ many }) => ({
  products: many(products),
  cartItems: many(cartItems),
  orders: many(orders),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  merchant: one(users, {
    fields: [products.merchantId],
    references: [users.id],
  }),
  mediaAssets: many(mediaAssets),
  cartItems: many(cartItems),
}));

export const mediaAssetsRelations = relations(mediaAssets, ({ one }) => ({
  product: one(products, {
    fields: [mediaAssets.productId],
    references: [products.id],
  }),
}));

export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  user: one(users, {
    fields: [cartItems.userId],
    references: [users.id],
  }),
  product: one(products, {
    fields: [cartItems.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
}));

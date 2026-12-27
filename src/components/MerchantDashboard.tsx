import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Film,
  LogOut,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import {
  formatPrice,
  type MediaAsset,
  type OrderSummary,
  type Product,
  type UserProfile,
} from '../types.ts';
import { MediaUploader } from './MediaUploader.tsx';

interface MerchantDashboardProps {
  user: UserProfile | null;
  onAuthChange: () => Promise<void>;
  onCatalogUpdated: () => Promise<void>;
  onToast: (message: string) => void;
}

const CATEGORIES = ['Audio', 'Lighting', 'Deskware', 'Living', 'Objects'];

export function MerchantDashboard({
  user,
  onAuthChange,
  onCatalogUpdated,
  onToast,
}: MerchantDashboardProps) {
  const [tab, setTab] = useState<'catalog' | 'orders'>('catalog');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  // Edit / Create Form fields
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [priceDollars, setPriceDollars] = useState('295');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('Audio');
  const [tagsText, setTagsText] = useState('');
  const [stock, setStock] = useState('10');
  const [isPublished, setIsPublished] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);

  const selectedProduct = products.find((p) => p.id === selectedId) ?? null;

  const hydrateForm = (prod: Product | null) => {
    if (!prod) {
      setTitle('');
      setSubtitle('');
      setDescription('');
      setPriceDollars('295');
      setSku(`KN-${Math.random().toString(36).slice(2, 6).toUpperCase()}`);
      setCategory('Audio');
      setTagsText('');
      setStock('10');
      setIsPublished(true);
      setIsFeatured(false);
      return;
    }
    setTitle(prod.title);
    setSubtitle(prod.subtitle);
    setDescription(prod.description);
    setPriceDollars(String(prod.priceCents / 100));
    setSku(prod.sku);
    setCategory(prod.category);
    setTagsText(prod.tags.join(', '));
    setStock(String(prod.stock));
    setIsPublished(prod.isPublished);
    setIsFeatured(prod.isFeatured);
  };

  const loadMerchantData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [prodRes, ordRes] = await Promise.all([
        authFetch('/api/merchant/products'),
        authFetch('/api/merchant/orders'),
      ]);
      const prodData = await prodRes.json();
      const ordData = await ordRes.json();
      if (!prodRes.ok) throw new Error(prodData.error || 'Failed to load catalog.');
      if (!ordRes.ok) throw new Error(ordData.error || 'Failed to load orders.');

      const list = prodData.products as Product[];
      setProducts(list);
      setOrders(ordData.orders as OrderSummary[]);
      if (list.length > 0 && !selectedId && !isCreating) {
        setSelectedId(list[0].id);
        hydrateForm(list[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace.');
    } finally {
      setLoading(false);
    }
  }, [user, selectedId, isCreating]);

  useEffect(() => {
    void loadMerchantData();
  }, [user]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await signInWithGoogle();
      await onAuthChange();
      onToast('Signed in to merchant studio');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setProducts([]);
    setOrders([]);
    setSelectedId(null);
    await onAuthChange();
  };

  const handleSelectProduct = (prod: Product) => {
    setIsCreating(false);
    setSelectedId(prod.id);
    hydrateForm(prod);
  };

  const handleStartCreate = () => {
    setIsCreating(true);
    setSelectedId(null);
    hydrateForm(null);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const parsedPrice = Math.round(Number(priceDollars) * 100);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 100) {
      setError('Enter a valid price of at least $1.00.');
      setSaving(false);
      return;
    }

    const payload = {
      title: title.trim(),
      subtitle: subtitle.trim(),
      description: description.trim(),
      priceCents: parsedPrice,
      sku: sku.trim(),
      category,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10),
      stock: Math.max(0, Math.floor(Number(stock) || 0)),
      isPublished,
      isFeatured,
    };

    try {
      const res = isCreating
        ? await authFetch('/api/products', {
            method: 'POST',
            body: JSON.stringify(payload),
          })
        : await authFetch(`/api/products/${selectedId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save product.');

      const saved = data.product as Product;
      setProducts((prev) =>
        isCreating
          ? [saved, ...prev]
          : prev.map((p) => (p.id === saved.id ? saved : p)),
      );
      setIsCreating(false);
      setSelectedId(saved.id);
      hydrateForm(saved);
      await onCatalogUpdated();
      onToast(isCreating ? 'Product created' : 'Product changes saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (prodId: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/products/${prodId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete product.');
      const nextList = products.filter((p) => p.id !== prodId);
      setProducts(nextList);
      if (nextList.length > 0) {
        setSelectedId(nextList[0].id);
        hydrateForm(nextList[0]);
      } else {
        setSelectedId(null);
        hydrateForm(null);
      }
      await onCatalogUpdated();
      onToast('Product deleted');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete product.');
    }
  };

  const handleAssetUploaded = (asset: MediaAsset) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === asset.productId
          ? {
              ...p,
              mediaAssets: [...p.mediaAssets, asset],
            }
          : p,
      ),
    );
    void onCatalogUpdated();
    onToast(asset.type === 'VIDEO' ? 'Video transcoded to HLS' : 'Image optimized to WebP/AVIF');
  };

  const handleMoveMedia = async (assetIndex: number, direction: -1 | 1) => {
    if (!selectedProduct) return;
    const sorted = [...selectedProduct.mediaAssets].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
    );
    const targetIndex = assetIndex + direction;
    if (targetIndex < 0 || targetIndex >= sorted.length) return;

    const reordered = [...sorted];
    const [moved] = reordered.splice(assetIndex, 1);
    reordered.splice(targetIndex, 0, moved);

    try {
      const res = await authFetch('/api/media/reorder', {
        method: 'PATCH',
        body: JSON.stringify({
          productId: selectedProduct.id,
          orderedIds: reordered.map((m) => m.id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reorder failed.');
      setProducts((prev) =>
        prev.map((p) =>
          p.id === selectedProduct.id ? { ...p, mediaAssets: data.mediaAssets } : p,
        ),
      );
      await onCatalogUpdated();
      onToast('Media order updated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reorder media.');
    }
  };

  const handleUpdateMedia = async (
    assetId: number,
    patch: { altText?: string; isPrimary?: boolean; coverUrl?: string },
  ) => {
    try {
      const res = await authFetch(`/api/media/${assetId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Media update failed.');
      const updatedAsset = data.asset as MediaAsset;
      setProducts((prev) =>
        prev.map((p) =>
          p.id === updatedAsset.productId
            ? {
                ...p,
                mediaAssets: p.mediaAssets.map((m) => {
                  if (m.id === updatedAsset.id) return updatedAsset;
                  return patch.isPrimary ? { ...m, isPrimary: false } : m;
                }),
              }
            : p,
        ),
      );
      await onCatalogUpdated();
      onToast(patch.isPrimary ? 'Primary cover updated' : 'Media details updated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update media.');
    }
  };

  const handleDeleteMedia = async (asset: MediaAsset) => {
    try {
      const res = await authFetch(`/api/media/${asset.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      setProducts((prev) =>
        prev.map((p) =>
          p.id === asset.productId
            ? { ...p, mediaAssets: p.mediaAssets.filter((m) => m.id !== asset.id) }
            : p,
        ),
      );
      await onCatalogUpdated();
      onToast('Media removed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete media.');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[#141517] dark:text-[#F2F3F4]">
          Merchant Studio
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#5C5F66] dark:text-[#9BA0A8]">
          Sign in with Google to upload product photography and videos, transcode adaptive HLS streams, reorder gallery assets, and manage orders.
        </p>
        {error && (
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        )}
        <button
          type="button"
          disabled={signingIn}
          onClick={handleSignIn}
          className="mt-8 inline-flex items-center justify-center rounded-lg bg-[#141517] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#2A2C30] disabled:opacity-60 dark:bg-white dark:text-[#0D0E10]"
        >
          {signingIn ? 'Signing in...' : 'Sign in with Google'}
        </button>
      </div>
    );
  }

  const productImages = selectedProduct
    ? selectedProduct.mediaAssets.filter((m) => m.type === 'IMAGE')
    : [];

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-10">
      {/* Workspace Toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#E2E2E0] pb-6 dark:border-[#26292E]">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#141517] dark:text-[#F2F3F4]">
            Merchant Studio
          </h1>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
            <span>{user.email}</span>
            <span aria-hidden="true">·</span>
            <span>{user.role === 'ADMIN' ? 'Administrator' : 'Merchant'}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#ECECEB] p-1 dark:bg-[#1D2024]">
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                tab === 'catalog'
                  ? 'bg-white text-[#141517] shadow-sm dark:bg-[#2B3038] dark:text-white'
                  : 'text-[#5C5F66] hover:text-[#141517] dark:text-[#9BA0A8] dark:hover:text-white'
              }`}
            >
              Catalog ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                tab === 'orders'
                  ? 'bg-white text-[#141517] shadow-sm dark:bg-[#2B3038] dark:text-white'
                  : 'text-[#5C5F66] hover:text-[#141517] dark:text-[#9BA0A8] dark:hover:text-white'
              }`}
            >
              Orders ({orders.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E2E0] px-3.5 py-2 text-xs font-medium text-[#5C5F66] hover:text-[#141517] dark:border-[#2C3037] dark:text-[#9BA0A8] dark:hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {tab === 'orders' ? (
        <div className="mt-8">
          {orders.length === 0 ? (
            <div className="rounded-xl border border-[#E2E2E0] px-6 py-16 text-center text-sm text-[#5C5F66] dark:border-[#26292E] dark:text-[#9BA0A8]">
              No customer orders have been placed yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E2E0] text-xs font-medium text-[#5C5F66] dark:border-[#26292E] dark:text-[#9BA0A8]">
                  <tr>
                    <th className="py-3 pr-4">Order</th>
                    <th className="py-3 pr-4">Customer</th>
                    <th className="py-3 pr-4">Items</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E2E0] dark:divide-[#26292E]">
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td className="py-4 pr-4 font-mono text-xs tabular-nums text-[#141517] dark:text-white">
                        {order.orderNumber}
                      </td>
                      <td className="py-4 pr-4">
                        <div className="font-medium text-[#141517] dark:text-white">
                          {order.customerName}
                        </div>
                        <div className="text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
                          {order.customerEmail}
                        </div>
                      </td>
                      <td className="py-4 pr-4 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
                        {order.items.map((i) => `${i.productTitle} × ${i.quantity}`).join(', ')}
                      </td>
                      <td className="py-4 pr-4 text-xs text-[#141517] dark:text-[#F2F3F4]">
                        {order.status}
                      </td>
                      <td className="py-4 text-right font-mono tabular-nums text-[#141517] dark:text-white">
                        {formatPrice(order.totalCents, order.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Product List Sidebar */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#141517] dark:text-[#F2F3F4]">
                Products
              </h2>
              <button
                type="button"
                onClick={handleStartCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#141517] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2A2C30] dark:bg-white dark:text-[#0D0E10]"
              >
                <Plus className="h-3.5 w-3.5" />
                New product
              </button>
            </div>

            {loading ? (
              <p className="py-8 text-sm text-[#5C5F66] dark:text-[#9BA0A8]">Loading catalog...</p>
            ) : products.length === 0 && !isCreating ? (
              <div className="rounded-xl border border-[#E2E2E0] p-6 text-sm text-[#5C5F66] dark:border-[#26292E] dark:text-[#9BA0A8]">
                No products assigned to your account yet. Click New product to upload your first object.
              </div>
            ) : (
              <ul className="divide-y divide-[#E2E2E0] border-t border-b border-[#E2E2E0] dark:divide-[#26292E] dark:border-[#26292E]">
                {products.map((prod) => {
                  const isActive = !isCreating && prod.id === selectedId;
                  const thumb =
                    prod.mediaAssets[0]?.thumbnailUrl ?? prod.mediaAssets[0]?.originalUrl;
                  return (
                    <li key={prod.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectProduct(prod)}
                        className={`flex w-full items-center gap-3.5 px-2 py-3.5 text-left transition-colors ${
                          isActive
                            ? 'bg-[#ECECEB]/70 dark:bg-[#1D2024]'
                            : 'hover:bg-[#F6F6F5] dark:hover:bg-[#181B20]'
                        }`}
                      >
                        <div className="h-12 w-16 shrink-0 overflow-hidden rounded-md bg-[#ECECEB] dark:bg-[#24282E]">
                          {thumb && (
                            <img
                              src={thumb}
                              alt={prod.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-display text-sm font-semibold text-[#141517] dark:text-[#F2F3F4]">
                            {prod.title}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
                            <span className="font-mono tabular-nums">
                              {formatPrice(prod.priceCents, prod.currency)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{prod.mediaAssets.length} media</span>
                            {!prod.isPublished && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Draft</span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          {/* Product Editor & Media Pipeline */}
          <div className="space-y-10 lg:col-span-8">
            {isCreating || selectedProduct ? (
              <>
                <form onSubmit={handleSaveProduct} className="space-y-5">
                  <div className="flex items-center justify-between border-b border-[#E2E2E0] pb-4 dark:border-[#26292E]">
                    <h2 className="font-display text-lg font-semibold text-[#141517] dark:text-[#F2F3F4]">
                      {isCreating ? 'Create new product' : 'Product details'}
                    </h2>
                    {!isCreating && selectedProduct && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(selectedProduct.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete product
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                        Product title
                      </label>
                      <input
                        required
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full rounded-lg border border-[#E2E2E0] bg-white px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:bg-[#15171A] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                        SKU
                      </label>
                      <input
                        required
                        type="text"
                        value={sku}
                        onChange={(e) => setSku(e.target.value)}
                        className="w-full rounded-lg border border-[#E2E2E0] bg-white px-3.5 py-2.5 font-mono text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:bg-[#15171A] dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                      Short subtitle
                    </label>
                    <input
                      type="text"
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E2E0] bg-white px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:bg-[#15171A] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                      Description
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E2E0] bg-white px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:bg-[#15171A] dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                        Price (USD)
                      </label>
                      <input
                        required
                        type="number"
                        min="1"
                        step="0.01"
                        value={priceDollars}
                        onChange={(e) => setPriceDollars(e.target.value)}
                        className="w-full rounded-lg border border-[#E2E2E0] bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:bg-[#15171A] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                        Category
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full rounded-lg border border-[#E2E2E0] bg-white px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:bg-[#15171A] dark:text-white"
                      >
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                        Inventory stock
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={stock}
                        onChange={(e) => setStock(e.target.value)}
                        className="w-full rounded-lg border border-[#E2E2E0] bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:bg-[#15171A] dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                      Tags (comma separated)
                    </label>
                    <input
                      type="text"
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      placeholder="Aluminum, Wireless, Reference"
                      className="w-full rounded-lg border border-[#E2E2E0] bg-white px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:bg-[#15171A] dark:text-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <div className="flex items-center gap-6 text-sm text-[#141517] dark:text-[#F2F3F4]">
                      <label className="inline-flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isPublished}
                          onChange={(e) => setIsPublished(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#141517]"
                        />
                        Published
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isFeatured}
                          onChange={(e) => setIsFeatured(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#141517]"
                        />
                        Featured
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-[#141517] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2A2C30] disabled:opacity-60 dark:bg-white dark:text-[#0D0E10]"
                    >
                      {saving
                        ? 'Saving...'
                        : isCreating
                          ? 'Create product'
                          : 'Save changes'}
                    </button>
                  </div>
                </form>

                {/* Media Pipeline Section */}
                {!isCreating && selectedProduct && (
                  <section className="space-y-6 border-t border-[#E2E2E0] pt-8 dark:border-[#26292E]">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#141517] dark:text-[#F2F3F4]">
                        Media assets
                      </h3>
                      <p className="mt-1 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
                        Reorder images and videos, assign a cover frame for HLS streams, and update alt text for SEO.
                      </p>
                    </div>

                    <MediaUploader
                      productId={selectedProduct.id}
                      onAssetUploaded={handleAssetUploaded}
                    />

                    {selectedProduct.mediaAssets.length > 0 && (
                      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                        {[...selectedProduct.mediaAssets]
                          .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
                          .map((asset, idx, arr) => {
                            const thumb =
                              asset.coverUrl ?? asset.thumbnailUrl ?? asset.originalUrl;
                            return (
                              <div
                                key={asset.id}
                                className="flex flex-col overflow-hidden rounded-xl border border-[#E2E2E0] bg-white dark:border-[#26292E] dark:bg-[#15171A]"
                              >
                                <div className="relative aspect-[4/3] bg-[#ECECEB] dark:bg-[#1D2024]">
                                  <img
                                    src={thumb}
                                    alt={asset.altText || selectedProduct.title}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                  {asset.type === 'VIDEO' && (
                                    <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded bg-black/75 px-2 py-1 font-mono text-[11px] text-white">
                                      <Film className="h-3 w-3" />
                                      HLS
                                    </span>
                                  )}
                                  {asset.isPrimary && (
                                    <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded bg-[#141517]/85 px-2 py-1 text-[11px] font-medium text-white">
                                      <Star className="h-3 w-3 fill-current" />
                                      Primary
                                    </span>
                                  )}
                                </div>

                                <div className="space-y-3 p-3.5">
                                  <input
                                    type="text"
                                    defaultValue={asset.altText}
                                    aria-label="Media alt text"
                                    placeholder="Alt text for accessibility & SEO"
                                    onBlur={(e) => {
                                      if (e.target.value !== asset.altText) {
                                        void handleUpdateMedia(asset.id, {
                                          altText: e.target.value,
                                        });
                                      }
                                    }}
                                    className="w-full rounded-md border border-[#E2E2E0] bg-transparent px-2.5 py-1.5 text-xs text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:text-white"
                                  />

                                  {asset.type === 'VIDEO' && productImages.length > 0 && (
                                    <div>
                                      <label className="mb-1 block text-[11px] text-[#5C5F66] dark:text-[#9BA0A8]">
                                        Video cover image
                                      </label>
                                      <select
                                        value={asset.coverUrl ?? ''}
                                        onChange={(e) =>
                                          void handleUpdateMedia(asset.id, {
                                            coverUrl: e.target.value,
                                          })
                                        }
                                        className="w-full rounded-md border border-[#E2E2E0] bg-white px-2.5 py-1.5 text-xs text-[#141517] dark:border-[#2C3037] dark:bg-[#15171A] dark:text-white"
                                      >
                                        {asset.coverUrl && (
                                          <option value={asset.coverUrl}>
                                            Current cover
                                          </option>
                                        )}
                                        {productImages.map((img, iIdx) => (
                                          <option
                                            key={img.id}
                                            value={img.variants?.desktop ?? img.originalUrl}
                                          >
                                            Image #{iIdx + 1}: {img.altText.slice(0, 32) || 'Studio shot'}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  )}

                                  <div className="flex items-center justify-between pt-1 text-xs">
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        aria-label="Move earlier"
                                        onClick={() => handleMoveMedia(idx, -1)}
                                        className="rounded p-1.5 text-[#5C5F66] hover:bg-[#ECECEB] disabled:opacity-30 dark:text-[#9BA0A8] dark:hover:bg-[#24282E]"
                                      >
                                        <ArrowLeft className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === arr.length - 1}
                                        aria-label="Move later"
                                        onClick={() => handleMoveMedia(idx, 1)}
                                        className="rounded p-1.5 text-[#5C5F66] hover:bg-[#ECECEB] disabled:opacity-30 dark:text-[#9BA0A8] dark:hover:bg-[#24282E]"
                                      >
                                        <ArrowRight className="h-3.5 w-3.5" />
                                      </button>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      {!asset.isPrimary && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleUpdateMedia(asset.id, {
                                              isPrimary: true,
                                            })
                                          }
                                          className="font-medium text-[#141517] hover:underline dark:text-[#F2F3F4]"
                                        >
                                          Set primary
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        aria-label="Delete media asset"
                                        onClick={() => void handleDeleteMedia(asset)}
                                        className="rounded p-1.5 text-[#5C5F66] hover:text-red-600 dark:text-[#9BA0A8] dark:hover:text-red-400"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </section>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-[#E2E2E0] p-12 text-center text-sm text-[#5C5F66] dark:border-[#26292E] dark:text-[#9BA0A8]">
                Select a product on the left to manage its media assets, or create a new product.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

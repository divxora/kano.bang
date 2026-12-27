import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Loader2, LocateFixed, Minus, Plus, Trash2, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatPrice,
  type CartItem,
  type OrderSummary,
  type SavedAddress,
  type UserProfile,
} from '../types.ts';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  user: UserProfile | null;
  savedAddress: SavedAddress | null;
  locationLoading: boolean;
  locationError: string | null;
  onRequestLocation: () => Promise<SavedAddress | null>;
  onClearLocation: () => Promise<void>;
  onClose: () => void;
  onUpdateQty: (productId: number, nextQty: number) => void;
  onOrderComplete: (order: OrderSummary) => void;
}

export function CartDrawer({
  isOpen,
  items,
  user,
  savedAddress,
  locationLoading,
  locationError,
  onRequestLocation,
  onClearLocation,
  onClose,
  onUpdateQty,
  onOrderComplete,
}: CartDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderSummary | null>(null);

  const [customerName, setCustomerName] = useState(user?.displayName ?? '');
  const [customerEmail, setCustomerEmail] = useState(user?.email ?? '');
  const [shippingAddress, setShippingAddress] = useState(savedAddress?.street ?? '');
  const [shippingCity, setShippingCity] = useState(savedAddress?.city ?? '');
  const [shippingPostal, setShippingPostal] = useState(savedAddress?.postalCode ?? '');

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.displayName || '');
      setCustomerEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    if (savedAddress) {
      setShippingAddress(savedAddress.street);
      setShippingCity(savedAddress.city);
      setShippingPostal(savedAddress.postalCode);
    }
  }, [savedAddress]);

  const subtotalCents = items.reduce(
    (sum, item) => sum + item.product.priceCents * item.quantity,
    0,
  );
  const shippingCents = subtotalCents === 0 || subtotalCents >= 50000 ? 0 : 1800;
  const totalCents = subtotalCents + shippingCents;

  const handleClose = () => {
    onClose();
    if (step === 'confirmed') {
      setTimeout(() => {
        setStep('bag');
        setConfirmedOrder(null);
      }, 250);
    }
  };

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        customerName,
        customerEmail,
        shippingAddress,
        shippingCity,
        shippingPostal,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      };

      const res = user
        ? await authFetch('/api/orders', {
            method: 'POST',
            body: JSON.stringify(payload),
          })
        : await fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Checkout failed.');
      }
      setConfirmedOrder(data.order as OrderSummary);
      setStep('confirmed');
      onOrderComplete(data.order as OrderSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping bag">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-[#15171A]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#E2E2E0] px-6 py-5 dark:border-[#26292E]">
              <h2 className="font-display text-lg font-semibold text-[#141517] dark:text-[#F2F3F4]">
                {step === 'bag' && `Bag (${items.reduce((s, i) => s + i.quantity, 0)})`}
                {step === 'checkout' && 'Shipping details'}
                {step === 'confirmed' && 'Order confirmed'}
              </h2>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close shopping bag"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#5C5F66] hover:bg-[#ECECEB] hover:text-[#141517] dark:text-[#9BA0A8] dark:hover:bg-[#24282E] dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-6">
              {step === 'confirmed' && confirmedOrder ? (
                <div className="space-y-6 py-4">
                  <div className="flex items-center gap-3 text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-6 w-6" />
                    <div>
                      <p className="font-display text-base font-semibold text-[#141517] dark:text-[#F2F3F4]">
                        Order {confirmedOrder.orderNumber} Confirmed
                      </p>
                      <p className="text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
                        Preparing shipment for {confirmedOrder.customerEmail}
                      </p>
                    </div>
                  </div>
                  <div className="divide-y divide-[#E2E2E0] border-t border-b border-[#E2E2E0] dark:divide-[#26292E] dark:border-[#26292E]">
                    {confirmedOrder.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between py-3 text-sm">
                        <span className="text-[#141517] dark:text-[#F2F3F4]">
                          {item.productTitle} × {item.quantity}
                        </span>
                        <span className="font-mono tabular-nums text-[#5C5F66] dark:text-[#9BA0A8]">
                          {formatPrice(item.unitPriceCents * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span>Total paid</span>
                    <span className="font-mono tabular-nums">
                      {formatPrice(confirmedOrder.totalCents)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="w-full rounded-lg bg-[#141517] px-5 py-3 text-sm font-medium text-white hover:bg-[#2A2C30] dark:bg-white dark:text-[#0D0E10]"
                  >
                    Continue browsing
                  </button>
                </div>
              ) : step === 'checkout' ? (
                <form id="checkout-form" onSubmit={handleCheckout} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E2E0] bg-[#FAF9F8] p-3 dark:border-[#26292E] dark:bg-[#1A1D21]">
                    <button
                      type="button"
                      disabled={locationLoading}
                      onClick={() => void onRequestLocation()}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141517] hover:underline disabled:opacity-60 dark:text-[#F2F3F4]"
                    >
                      {locationLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <LocateFixed className="h-3.5 w-3.5" />
                      )}
                      {locationLoading ? 'Locating…' : 'Use current location'}
                    </button>
                    {savedAddress && (
                      <button
                        type="button"
                        onClick={() => {
                          void onClearLocation();
                          setShippingAddress('');
                          setShippingCity('');
                          setShippingPostal('');
                        }}
                        className="text-xs text-[#5C5F66] hover:text-red-600 dark:text-[#9BA0A8] dark:hover:text-red-400"
                      >
                        Clear saved location
                      </button>
                    )}
                  </div>
                  {(error || locationError) && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                      {error || locationError}
                    </div>
                  )}
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                      Full name
                    </label>
                    <input
                      required
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E2E0] bg-transparent px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                      Email address
                    </label>
                    <input
                      required
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E2E0] bg-transparent px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                      Street address
                    </label>
                    <input
                      required
                      type="text"
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E2E0] bg-transparent px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                        City
                      </label>
                      <input
                        required
                        type="text"
                        value={shippingCity}
                        onChange={(e) => setShippingCity(e.target.value)}
                        className="w-full rounded-lg border border-[#E2E2E0] bg-transparent px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                        Postal code
                      </label>
                      <input
                        required
                        type="text"
                        value={shippingPostal}
                        onChange={(e) => setShippingPostal(e.target.value)}
                        className="w-full rounded-lg border border-[#E2E2E0] bg-transparent px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:text-white"
                      />
                    </div>
                  </div>
                </form>
              ) : items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <p className="text-sm font-medium text-[#141517] dark:text-[#F2F3F4]">
                    Your bag is empty
                  </p>
                  <p className="mt-1 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
                    Select any object from the collection to add it here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#E2E2E0] dark:divide-[#26292E]">
                  {items.map((item) => {
                    const thumb =
                      item.product.mediaAssets[0]?.thumbnailUrl ??
                      item.product.mediaAssets[0]?.originalUrl;
                    return (
                      <li key={item.productId} className="flex gap-4 py-4 first:pt-0">
                        <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-[#ECECEB] dark:bg-[#1D2024]">
                          {thumb && (
                            <img
                              src={thumb}
                              alt={item.product.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="truncate font-display text-sm font-semibold text-[#141517] dark:text-[#F2F3F4]">
                                {item.product.title}
                              </h3>
                              <p className="text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
                                {item.product.sku}
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-sm tabular-nums text-[#141517] dark:text-[#F2F3F4]">
                              {formatPrice(item.product.priceCents * item.quantity)}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between">
                            <div className="inline-flex items-center rounded-md border border-[#E2E2E0] dark:border-[#2C3037]">
                              <button
                                type="button"
                                aria-label={`Decrease quantity of ${item.product.title}`}
                                onClick={() => onUpdateQty(item.productId, item.quantity - 1)}
                                className="flex h-8 w-8 items-center justify-center hover:bg-[#ECECEB] dark:hover:bg-[#24282E]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-7 text-center font-mono text-xs tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase quantity of ${item.product.title}`}
                                onClick={() => onUpdateQty(item.productId, item.quantity + 1)}
                                className="flex h-8 w-8 items-center justify-center hover:bg-[#ECECEB] dark:hover:bg-[#24282E]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              aria-label={`Remove ${item.product.title}`}
                              onClick={() => onUpdateQty(item.productId, 0)}
                              className="p-1.5 text-[#5C5F66] hover:text-red-600 dark:text-[#9BA0A8] dark:hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Footer */}
            {step !== 'confirmed' && items.length > 0 && (
              <div className="border-t border-[#E2E2E0] px-6 py-5 dark:border-[#26292E]">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#5C5F66] dark:text-[#9BA0A8]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatPrice(subtotalCents)}</span>
                  </div>
                  <div className="flex justify-between text-[#5C5F66] dark:text-[#9BA0A8]">
                    <span>Shipping</span>
                    <span className="font-mono tabular-nums">
                      {shippingCents === 0 ? 'Complimentary' : formatPrice(shippingCents)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 font-semibold text-[#141517] dark:text-[#F2F3F4]">
                    <span>Total</span>
                    <span className="font-mono tabular-nums">{formatPrice(totalCents)}</span>
                  </div>
                </div>

                {step === 'bag' ? (
                  <button
                    type="button"
                    onClick={() => setStep('checkout')}
                    className="mt-4 w-full rounded-lg bg-[#141517] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#2A2C30] dark:bg-white dark:text-[#0D0E10]"
                  >
                    Proceed to checkout
                  </button>
                ) : (
                  <div className="mt-4 flex gap-3">
                    <button
                      type="button"
                      onClick={() => setStep('bag')}
                      className="rounded-lg border border-[#E2E2E0] px-4 py-3 text-sm font-medium text-[#141517] hover:bg-[#F6F6F5] dark:border-[#2C3037] dark:text-white dark:hover:bg-[#24282E]"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      form="checkout-form"
                      disabled={submitting}
                      className="flex-1 rounded-lg bg-[#141517] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#2A2C30] disabled:opacity-60 dark:bg-white dark:text-[#0D0E10]"
                    >
                      {submitting ? 'Confirming...' : `Place order · ${formatPrice(totalCents)}`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

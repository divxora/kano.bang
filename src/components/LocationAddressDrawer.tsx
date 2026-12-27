import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Loader2, LocateFixed, MapPin, Trash2, X } from 'lucide-react';
import type { LocationPermissionStatus } from '../hooks/useLocationAddress.ts';
import type { GeoCoords, SavedAddress } from '../types.ts';

interface LocationAddressDrawerProps {
  isOpen: boolean;
  address: SavedAddress | null;
  coords: GeoCoords | null;
  status: LocationPermissionStatus;
  isLoading: boolean;
  error: string | null;
  isSignedIn: boolean;
  onClose: () => void;
  onRequestLocation: () => Promise<SavedAddress | null>;
  onSaveManualAddress: (input: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
  }) => Promise<SavedAddress>;
  onClearLocation: () => Promise<void>;
}

const STATUS_LABELS: Record<LocationPermissionStatus, string> = {
  prompt: 'Location access not requested yet',
  granted: 'Location access granted',
  denied: 'Location permission declined',
  unavailable: 'Location service unavailable',
};

export function LocationAddressDrawer({
  isOpen,
  address,
  coords,
  status,
  isLoading,
  error,
  isSignedIn,
  onClose,
  onRequestLocation,
  onSaveManualAddress,
  onClearLocation,
}: LocationAddressDrawerProps) {
  const [street, setStreet] = useState(address?.street ?? '');
  const [city, setCity] = useState(address?.city ?? '');
  const [stateRegion, setStateRegion] = useState(address?.state ?? '');
  const [postalCode, setPostalCode] = useState(address?.postalCode ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStreet(address?.street ?? '');
      setCity(address?.city ?? '');
      setStateRegion(address?.state ?? '');
      setPostalCode(address?.postalCode ?? '');
    }
  }, [isOpen, address]);

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!street.trim() || !city.trim() || !postalCode.trim()) return;
    setSaving(true);
    try {
      await onSaveManualAddress({
        street,
        city,
        state: stateRegion,
        postalCode,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleUseLocation = async () => {
    const resolved = await onRequestLocation();
    if (resolved) {
      setStreet(resolved.street);
      setCity(resolved.city);
      setStateRegion(resolved.state);
      setPostalCode(resolved.postalCode);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Delivery location and address"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-[#15171A]"
          >
            <div className="flex items-center justify-between border-b border-[#E2E2E0] px-6 py-5 dark:border-[#26292E]">
              <div className="flex items-center gap-2.5">
                <MapPin className="h-5 w-5 text-[#141517] dark:text-[#F2F3F4]" />
                <div>
                  <h2 className="font-display text-base font-semibold text-[#141517] dark:text-[#F2F3F4]">
                    Delivery address
                  </h2>
                  <p className="text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
                    {STATUS_LABELS[status]}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close delivery address drawer"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#5C5F66] hover:bg-[#ECECEB] hover:text-[#141517] dark:text-[#9BA0A8] dark:hover:bg-[#24282E] dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
              {/* Explicit Consent Location Action */}
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={isLoading || status === 'unavailable'}
                  onClick={() => void handleUseLocation()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#141517] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#2A2C30] disabled:cursor-not-allowed disabled:opacity-55 dark:bg-[#F2F3F4] dark:text-[#0D0E10] dark:hover:bg-white"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Locating &amp; looking up address…
                    </>
                  ) : (
                    <>
                      <LocateFixed className="h-4 w-4" />
                      Use current location
                    </>
                  )}
                </button>
                <p className="text-xs leading-relaxed text-[#5C5F66] dark:text-[#9BA0A8]">
                  We only request your coordinates when you click this button. Location data is used solely to fill your delivery address.
                </p>
              </div>

              {/* Error / Denial / Quota Fallback Banner */}
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Saved Address Preview */}
              {address && (
                <div className="space-y-2.5 rounded-xl border border-[#E2E2E0] bg-[#FAF9F8] p-4 dark:border-[#26292E] dark:bg-[#1A1D21]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {address.source === 'geolocation' ? 'Resolved from GPS' : 'Saved manually'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onClearLocation()}
                      className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Clear saved location
                    </button>
                  </div>
                  <p className="text-sm font-medium text-[#141517] dark:text-[#F2F3F4]">
                    {address.formattedAddress}
                  </p>
                  {coords && address.source === 'geolocation' && (
                    <p className="font-mono text-[11px] tabular-nums text-[#5C5F66] dark:text-[#9BA0A8]">
                      {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
                      {coords.accuracy > 0 ? ` · ±${Math.round(coords.accuracy)} m` : ''}
                    </p>
                  )}
                </div>
              )}

              {/* Manual Address & PIN/ZIP Fallback Form */}
              <form
                onSubmit={handleManualSubmit}
                className="space-y-4 border-t border-[#E2E2E0] pt-6 dark:border-[#26292E]"
              >
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#141517] dark:text-[#F2F3F4]">
                    Enter address manually
                  </h3>
                  <p className="mt-1 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
                    {isSignedIn
                      ? 'Saved to your account and synced to checkout.'
                      : 'Saved in this browser for checkout.'}
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                    Street address
                  </label>
                  <input
                    required
                    type="text"
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    placeholder="221B Baker Street"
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
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Bengaluru"
                      className="w-full rounded-lg border border-[#E2E2E0] bg-transparent px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                      State / Region
                    </label>
                    <input
                      type="text"
                      value={stateRegion}
                      onChange={(e) => setStateRegion(e.target.value)}
                      placeholder="KA"
                      className="w-full rounded-lg border border-[#E2E2E0] bg-transparent px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                    PIN / Postal code
                  </label>
                  <input
                    required
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="560001"
                    className="w-full rounded-lg border border-[#E2E2E0] bg-transparent px-3.5 py-2.5 font-mono text-sm text-[#141517] focus:border-[#1d4ed8] focus:outline-none dark:border-[#2C3037] dark:text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-lg border border-[#141517] bg-transparent px-4 py-2.5 text-sm font-medium text-[#141517] transition-colors hover:bg-[#141517] hover:text-white disabled:opacity-60 dark:border-[#F2F3F4] dark:text-[#F2F3F4] dark:hover:bg-[#F2F3F4] dark:hover:text-[#0D0E10]"
                >
                  {saving ? 'Saving…' : 'Save delivery address'}
                </button>
              </form>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

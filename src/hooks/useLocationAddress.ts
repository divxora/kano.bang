import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import type { GeoCoords, SavedAddress, UserProfile } from '../types.ts';

export const SAVED_ADDRESS_STORAGE_KEY = 'kano_saved_address';

export const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0,
};

export type LocationPermissionStatus = 'prompt' | 'granted' | 'denied' | 'unavailable';

function readStoredAddress(): SavedAddress | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SAVED_ADDRESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedAddress;
    if (!parsed || (!parsed.street && !parsed.city && !parsed.postalCode)) return null;

    // Enforce 30-day coordinate cache expiration per Google Maps terms
    if (
      parsed.source === 'geolocation' &&
      parsed.updatedAt &&
      Date.now() - new Date(parsed.updatedAt).getTime() > 30 * 24 * 60 * 60 * 1000
    ) {
      return {
        ...parsed,
        latitude: null,
        longitude: null,
        source: 'manual',
      };
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredAddress(addr: SavedAddress | null) {
  try {
    if (!addr) {
      window.localStorage.removeItem(SAVED_ADDRESS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SAVED_ADDRESS_STORAGE_KEY, JSON.stringify(addr));
    }
  } catch {
    // Ignore storage access errors
  }
}

interface UseLocationAddressOptions {
  user?: UserProfile | null;
}

export function useLocationAddress({ user = null }: UseLocationAddressOptions = {}) {
  const [address, setAddress] = useState<SavedAddress | null>(() => readStoredAddress());
  const [coords, setCoords] = useState<GeoCoords | null>(() => {
    const saved = readStoredAddress();
    if (saved && typeof saved.latitude === 'number' && typeof saved.longitude === 'number') {
      return {
        latitude: saved.latitude,
        longitude: saved.longitude,
        accuracy: 0,
      };
    }
    return null;
  });
  const [status, setStatus] = useState<LocationPermissionStatus>(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return 'unavailable';
    }
    return 'prompt';
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  // Check browser permission status WITHOUT triggering any geolocation request or prompt
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('unavailable');
      return;
    }

    if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      let permRef: PermissionStatus | null = null;
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((perm) => {
          permRef = perm;
          if (perm.state === 'granted') setStatus('granted');
          else if (perm.state === 'denied') setStatus('denied');
          else setStatus('prompt');

          perm.onchange = () => {
            if (perm.state === 'granted') setStatus('granted');
            else if (perm.state === 'denied') setStatus('denied');
            else setStatus('prompt');
          };
        })
        .catch(() => {
          // Permissions API unavailable; keep default 'prompt'
        });

      return () => {
        if (permRef) permRef.onchange = null;
      };
    }
  }, []);

  // Load saved shipping address from PostgreSQL when signed in
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    authFetch('/api/address')
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { address: SavedAddress | null };
        return data.address;
      })
      .then((remote) => {
        if (cancelled || !remote) return;
        setAddress(remote);
        writeStoredAddress(remote);
        if (typeof remote.latitude === 'number' && typeof remote.longitude === 'number') {
          setCoords({
            latitude: remote.latitude,
            longitude: remote.longitude,
            accuracy: 0,
          });
        }
      })
      .catch(() => {
        // Keep local saved address if backend fetch fails
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const persistAddress = useCallback(
    async (nextAddress: SavedAddress) => {
      const stamped: SavedAddress = {
        ...nextAddress,
        updatedAt: new Date().toISOString(),
      };
      setAddress(stamped);
      writeStoredAddress(stamped);

      if (user) {
        try {
          const res = await authFetch('/api/address', {
            method: 'PUT',
            body: JSON.stringify({
              street: stamped.street,
              city: stamped.city,
              state: stamped.state,
              postalCode: stamped.postalCode,
              formattedAddress: stamped.formattedAddress,
              latitude: stamped.latitude ?? null,
              longitude: stamped.longitude ?? null,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { address: SavedAddress };
            setAddress(data.address);
            writeStoredAddress(data.address);
          }
        } catch {
          // Local copy remains saved even if network fails
        }
      }
      return stamped;
    },
    [user],
  );

  // Explicitly invoked ONLY by user interaction ("Use current location")
  const requestLocation = useCallback(async (): Promise<SavedAddress | null> => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('unavailable');
      setError('Geolocation is not supported in this browser. Enter your shipping address manually below.');
      setErrorCode('UNSUPPORTED');
      return null;
    }

    setIsLoading(true);
    setError(null);
    setErrorCode(null);

    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, GEOLOCATION_OPTIONS);
      });

      const nextCoords: GeoCoords = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
      };
      setCoords(nextCoords);
      setStatus('granted');

      // GitHub Pages is static hosting and cannot run this project's Express
      // /api/geocode/reverse endpoint. Try the API when a backend is configured,
      // but keep the GPS result even when reverse geocoding is unavailable.
      let resolvedAddress: SavedAddress | null = null;
      try {
        const apiBase = import.meta.env.BASE_URL;
        const res = await fetch(`${apiBase}api/geocode/reverse`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            latitude: nextCoords.latitude,
            longitude: nextCoords.longitude,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { address?: SavedAddress };
          resolvedAddress = data.address ?? null;
        }
      } catch {
        // Static hosting has no same-origin API; coordinates are still usable.
      }

      const saved = await persistAddress({
        ...(resolvedAddress ?? {
          street: 'GPS coordinates captured',
          city: 'Current location',
          state: '',
          postalCode: '',
          formattedAddress: `GPS: ${nextCoords.latitude.toFixed(5)}, ${nextCoords.longitude.toFixed(5)}`,
        }),
        source: 'geolocation',
        latitude: nextCoords.latitude,
        longitude: nextCoords.longitude,
      });
      if (!resolvedAddress) {
        setErrorCode('REVERSE_GEOCODING_UNAVAILABLE');
        setError('GPS location captured. Automatic street-address lookup needs the separate backend; you can still enter your delivery address manually.');
      }
      return saved;
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err) {
        const geoErr = err as GeolocationPositionError;
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setStatus('denied');
          setErrorCode('PERMISSION_DENIED');
          setError(
            'Location permission was declined. You can enter your shipping address and PIN/ZIP code manually below.',
          );
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setStatus('unavailable');
          setErrorCode('TIMEOUT');
          setError(
            'Location lookup timed out after 10 seconds. Try again or enter your address manually below.',
          );
        } else {
          setStatus('unavailable');
          setErrorCode('POSITION_UNAVAILABLE');
          setError(
            'Current position is unavailable right now. Please enter your shipping address manually below.',
          );
        }
      } else {
        setErrorCode('NETWORK_ERROR');
        setError(
          'Unable to reach the geocoding service. Please enter your shipping address manually below.',
        );
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [persistAddress]);

  const saveManualAddress = useCallback(
    async (input: { street: string; city: string; state: string; postalCode: string }) => {
      const formattedAddress = [input.street, input.city, input.state, input.postalCode]
        .map((s) => s.trim())
        .filter(Boolean)
        .join(', ');

      setError(null);
      setErrorCode(null);

      return await persistAddress({
        street: input.street.trim(),
        city: input.city.trim(),
        state: input.state.trim(),
        postalCode: input.postalCode.trim(),
        formattedAddress,
        source: 'manual',
        latitude: null,
        longitude: null,
      });
    },
    [persistAddress],
  );

  const clearLocation = useCallback(async () => {
    setAddress(null);
    setCoords(null);
    setError(null);
    setErrorCode(null);
    writeStoredAddress(null);

    if (user) {
      try {
        await authFetch('/api/address', { method: 'DELETE' });
      } catch {
        // Ignore network failure during local clear
      }
    }
  }, [user]);

  return {
    address,
    coords,
    status,
    isLoading,
    error,
    errorCode,
    requestLocation,
    saveManualAddress,
    clearLocation,
  };
}

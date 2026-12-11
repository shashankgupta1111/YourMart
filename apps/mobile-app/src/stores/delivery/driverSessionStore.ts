import { create } from 'zustand';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import { registerAccountCleanupHook } from '../sessionRegistryStore';

export interface DriverLocationSnapshot {
  latitude: number;
  longitude: number;
  heading?: number;
  updatedAt: string;
}

export interface DriverPartnerSyncPayload {
  isOnline?: boolean;
  currentLat?: number | string | null;
  currentLng?: number | string | null;
  lastLocationAt?: string | null;
}

export interface DriverSessionState {
  isOnline: boolean;
  activeDeliveryId: string | null;
  lastLocation: DriverLocationSnapshot | null;
  setOnline: (isOnline: boolean) => void;
  setActiveDeliveryId: (deliveryId: string | null) => void;
  setLastLocation: (location: DriverLocationSnapshot | null) => void;
  syncFromPartner: (partner: DriverPartnerSyncPayload) => void;
  reset: () => void;
}

const INITIAL_DRIVER_SESSION_STATE = {
  isOnline: false,
  activeDeliveryId: null as string | null,
  lastLocation: null as DriverLocationSnapshot | null,
};

function toFiniteNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export const useDriverSessionStore = create<DriverSessionState>((set) => ({
  ...INITIAL_DRIVER_SESSION_STATE,

  setOnline: (isOnline: boolean) => {
    set({ isOnline });
  },

  setActiveDeliveryId: (activeDeliveryId: string | null) => {
    set({ activeDeliveryId });
  },

  setLastLocation: (lastLocation: DriverLocationSnapshot | null) => {
    set({ lastLocation });
  },

  syncFromPartner: (partner: DriverPartnerSyncPayload) => {
    set((state) => {
      const lat = toFiniteNumber(partner.currentLat);
      const lng = toFiniteNumber(partner.currentLng);
      const nextLocation: DriverLocationSnapshot | null =
        lat !== null && lng !== null
          ? {
              latitude: lat,
              longitude: lng,
              updatedAt: partner.lastLocationAt ?? new Date().toISOString(),
            }
          : state.lastLocation;

      return {
        isOnline:
          typeof partner.isOnline === 'boolean' ? partner.isOnline : state.isOnline,
        lastLocation: nextLocation,
      };
    });
  },

  reset: () => {
    set({ ...INITIAL_DRIVER_SESSION_STATE });
  },
}));

export function handleDeliveryAccountCleanup(accountType: MobileAccountType): void {
  if (accountType === UserRole.DELIVERY_PARTNER) {
    useDriverSessionStore.getState().reset();
  }
}

// Automatically clear driver session state whenever the DELIVERY_PARTNER slot logs out.
registerAccountCleanupHook(handleDeliveryAccountCleanup);

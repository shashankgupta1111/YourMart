import { create } from 'zustand';
import { OrderStatus, UserRole } from '@yourmart/shared-types';
import { registerAccountCleanupHook } from '../sessionRegistryStore';

export type OrderStatusFilter = 'ALL' | OrderStatus;

export interface VendorWorkspaceState {
  activeShopId: string | null;
  selectedOrderStatusFilter: OrderStatusFilter;
  lowStockThreshold: number;
  setActiveShopId: (shopId: string | null) => void;
  ensureActiveShop: (availableShopIds: readonly string[]) => string | null;
  setSelectedOrderStatusFilter: (filter: OrderStatusFilter) => void;
  setLowStockThreshold: (threshold: number) => void;
  reset: () => void;
}

const INITIAL_STATE = {
  activeShopId: null as string | null,
  selectedOrderStatusFilter: 'ALL' as OrderStatusFilter,
  lowStockThreshold: 5,
};

export const useVendorWorkspaceStore = create<VendorWorkspaceState>((set, get) => ({
  ...INITIAL_STATE,

  setActiveShopId: (shopId) => {
    set({ activeShopId: shopId });
  },

  ensureActiveShop: (availableShopIds) => {
    const current = get().activeShopId;
    if (current && availableShopIds.includes(current)) {
      return current;
    }

    const fallback = availableShopIds[0] ?? null;
    if (fallback !== current) {
      set({ activeShopId: fallback });
    }
    return fallback;
  },

  setSelectedOrderStatusFilter: (filter) => {
    set({ selectedOrderStatusFilter: filter });
  },

  setLowStockThreshold: (threshold) => {
    const normalized = Number.isFinite(threshold) ? Math.max(0, Math.floor(threshold)) : 5;
    set({ lowStockThreshold: normalized });
  },

  reset: () => {
    set({ ...INITIAL_STATE });
  },
}));

// Automatically reset vendor workspace state whenever the VENDOR session logs out.
registerAccountCleanupHook((accountType) => {
  if (accountType === UserRole.VENDOR) {
    useVendorWorkspaceStore.getState().reset();
  }
});
